"""
Imports the OpenNGC catalog (NGC, IC and Messier objects) into the `objects`
and `catalog_entries` tables.

  * Downloads NGC.csv and addendum.csv if missing (they are semicolon-separated).
  * Idempotent: objects are upserted by slug, catalog names are inserted with
    ON CONFLICT DO NOTHING. Run it as often as you like.
  * Every row is validated in Python first; bad rows are skipped and counted,
    not allowed to break the whole import.
  * All SQL goes through SQLAlchemy (parameterized). No string-built SQL.

Run:  make data-catalog
"""

import argparse
import asyncio
import csv
import math
import re
from dataclasses import dataclass, field
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.config import get_settings
from app.db.session import create_engine, create_session_factory
from app.models import AstroObject, CatalogEntry
from scripts._common import DATA_DIR, download_file, log, setup_script_logging

BASE_URL = "https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/"
FILES = ("NGC.csv", "addendum.csv")
CATALOG_DIR = DATA_DIR / "catalogs"
MAX_BYTES = 20 * 1024 * 1024
BATCH = 500

# OpenNGC "Type" code -> our object_type. Anything else becomes "other".
TYPE_MAP = {
    "*": "star",
    "**": "star",
    "*Ass": "deep_sky",
    "OCl": "deep_sky",
    "GCl": "deep_sky",
    "Cl+N": "deep_sky",
    "G": "deep_sky",
    "GPair": "deep_sky",
    "GTrpl": "deep_sky",
    "GGroup": "deep_sky",
    "PN": "deep_sky",
    "HII": "deep_sky",
    "DrkN": "deep_sky",
    "EmN": "deep_sky",
    "RfN": "deep_sky",
    "Neb": "deep_sky",
    "SNR": "deep_sky",
}
SKIP_TYPES = {"Dup", "NonEx"}  # duplicates and "does not exist" entries

_NAME_RE = re.compile(r"^([A-Za-z]+)(\d+)([A-Za-z]?)$")
_NUM_RE = re.compile(r"^(\d+)([A-Za-z]?)")


@dataclass
class ParsedObject:
    slug: str
    name: str
    object_type: str
    ra_deg: float
    dec_deg: float
    magnitude: float | None
    size_major_arcmin: float | None
    size_minor_arcmin: float | None
    constellation: str | None
    attributes: dict
    entries: list[tuple[str, str]] = field(default_factory=list)


# ---------- parsing helpers (pure functions, unit-tested) ----------
def parse_ra(text: str) -> float | None:
    """'05:35:17.30' (hours) -> degrees."""
    try:
        h, m, s = (float(p) for p in text.strip().split(":"))
    except ValueError:
        return None
    if not (0 <= h < 24 and 0 <= m < 60 and 0 <= s < 60):
        return None
    return 15.0 * (h + m / 60.0 + s / 3600.0)


def parse_dec(text: str) -> float | None:
    """'-05:23:28.0' -> degrees. Handles '-00:30:00' (sign must not be lost)."""
    text = text.strip()
    if not text:
        return None
    sign = -1.0 if text.startswith("-") else 1.0
    try:
        d, m, s = (float(p) for p in text.lstrip("+-").split(":"))
    except ValueError:
        return None
    if not (0 <= d <= 90 and 0 <= m < 60 and 0 <= s < 60):
        return None
    return sign * (d + m / 60.0 + s / 3600.0)


def _float(text: str | None) -> float | None:
    try:
        value = float((text or "").strip())
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def _norm_number(text: str | None) -> str | None:
    """'042' -> '42', '1976A' -> '1976A', '' -> None."""
    match = _NUM_RE.match((text or "").strip())
    if not match:
        return None
    return str(int(match.group(1))) + match.group(2).upper()


def convert_row(row: dict[str, str]) -> ParsedObject | None:
    """One CSV row -> ParsedObject, or None if it should be skipped."""
    raw_type = (row.get("Type") or "").strip()
    if raw_type in SKIP_TYPES:
        return None

    match = _NAME_RE.match((row.get("Name") or "").strip())
    if not match:
        return None
    catalog = match.group(1).upper()
    number = str(int(match.group(2)))
    suffix = match.group(3).upper()
    primary = (catalog, number + suffix)

    ra = parse_ra(row.get("RA") or "")
    dec = parse_dec(row.get("Dec") or "")
    if ra is None or dec is None:
        return None

    messier = _norm_number(row.get("M"))
    common = [c.strip() for c in (row.get("Common names") or "").split(",") if c.strip()]

    # Messier objects get the friendly slug "m42"; the rest "ngc1976" / "ic434".
    slug = f"m{messier.lower()}" if messier else f"{catalog.lower()}{number}{suffix.lower()}"
    if common:
        name = common[0]
    elif messier:
        name = f"M {messier}"
    else:
        name = f"{catalog} {number}{suffix}"

    magnitude = _float(row.get("V-Mag"))
    if magnitude is None:
        magnitude = _float(row.get("B-Mag"))
    if magnitude is not None and not -30 <= magnitude <= 40:
        magnitude = None

    def size(key: str) -> float | None:
        value = _float(row.get(key))
        return value if value is not None and value >= 0 else None

    constellation = (row.get("Const") or "").strip()[:3] or None

    # Every name this object is known by (deduplicated, order kept).
    entries: list[tuple[str, str]] = [primary]
    if messier:
        entries.append(("M", messier))
    for cat, key in (("NGC", "NGC"), ("IC", "IC")):
        other = _norm_number(row.get(key))
        if other:
            entries.append((cat, other))
    entries = list(dict.fromkeys(entries))

    attributes: dict = {"openngc_type": raw_type}
    if common:
        attributes["common_names"] = common[:5]

    return ParsedObject(
        slug=slug[:80],
        name=name[:120],
        object_type=TYPE_MAP.get(raw_type, "other"),
        ra_deg=ra,
        dec_deg=dec,
        magnitude=magnitude,
        size_major_arcmin=size("MajAx"),
        size_minor_arcmin=size("MinAx"),
        constellation=constellation,
        attributes=attributes,
        entries=entries,
    )


def read_catalog(paths: list[Path]) -> tuple[dict[str, ParsedObject], int]:
    """Parse all files. Returns ({slug: object}, skipped_count). First slug wins."""
    objects: dict[str, ParsedObject] = {}
    skipped = 0
    for path in paths:
        with open(path, newline="", encoding="utf-8-sig") as handle:
            for row in csv.DictReader(handle, delimiter=";"):
                parsed = convert_row(row)
                if parsed is None:
                    skipped += 1
                elif parsed.slug in objects:
                    # Same object seen again (e.g. NGC row + addendum row): merge names.
                    known = objects[parsed.slug]
                    known.entries = list(dict.fromkeys(known.entries + parsed.entries))
                else:
                    objects[parsed.slug] = parsed
    return objects, skipped


# ---------- database ----------
_UPDATE_COLUMNS = (
    "name",
    "object_type",
    "ra_deg",
    "dec_deg",
    "magnitude",
    "size_major_arcmin",
    "size_minor_arcmin",
    "constellation",
    "source",
    "attributes",
)


async def store(objects: dict[str, ParsedObject]) -> None:
    engine = create_engine(get_settings())
    factory = create_session_factory(engine)
    items = list(objects.values())
    names_added = 0
    try:
        async with factory() as session:
            for start in range(0, len(items), BATCH):
                batch = items[start : start + BATCH]
                rows = [
                    {
                        "slug": o.slug,
                        "name": o.name,
                        "object_type": o.object_type,
                        "ra_deg": o.ra_deg,
                        "dec_deg": o.dec_deg,
                        "magnitude": o.magnitude,
                        "size_major_arcmin": o.size_major_arcmin,
                        "size_minor_arcmin": o.size_minor_arcmin,
                        "constellation": o.constellation,
                        "source": "OpenNGC",
                        "attributes": o.attributes,
                    }
                    for o in batch
                ]
                stmt = insert(AstroObject).values(rows)
                stmt = stmt.on_conflict_do_update(
                    index_elements=[AstroObject.slug],
                    set_={col: stmt.excluded[col] for col in _UPDATE_COLUMNS}
                    | {"updated_at": func.now()},
                )
                await session.execute(stmt)

                ids = dict(
                    (
                        await session.execute(
                            select(AstroObject.slug, AstroObject.id).where(
                                AstroObject.slug.in_([o.slug for o in batch])
                            )
                        )
                    ).all()
                )
                entry_rows = [
                    {"object_id": ids[o.slug], "catalog": cat, "designation": des}
                    for o in batch
                    for cat, des in o.entries
                ]
                if entry_rows:
                    result = await session.execute(
                        insert(CatalogEntry)
                        .values(entry_rows)
                        .on_conflict_do_nothing(index_elements=["catalog", "designation"])
                        .returning(CatalogEntry.id)
                    )
                    names_added += len(result.all())
            await session.commit()
    finally:
        await engine.dispose()
    log.info("Upserted %d objects, added %d new catalog names.", len(items), names_added)


def main() -> None:
    setup_script_logging()
    parser = argparse.ArgumentParser()
    parser.add_argument("--force-download", action="store_true")
    args = parser.parse_args()

    paths: list[Path] = []
    for filename in FILES:
        dest = CATALOG_DIR / filename
        if args.force_download or not dest.exists():
            log.info("Downloading %s ...", filename)
            sha = download_file(BASE_URL + filename, dest, max_bytes=MAX_BYTES)
            log.info("  SHA-256: %s", sha)
        paths.append(dest)

    objects, skipped = read_catalog(paths)
    log.info(
        "Parsed %d objects (%d rows skipped: duplicates, non-existent, no coords).",
        len(objects),
        skipped,
    )
    if len(objects) < 5000:  # the real catalog has ~14,000. Guards against a bad download.
        raise SystemExit("Far fewer objects than expected; refusing to import.")
    asyncio.run(store(objects))


if __name__ == "__main__":
    main()
