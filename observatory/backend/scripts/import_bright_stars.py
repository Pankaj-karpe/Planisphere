"""
Imports named bright stars (Sirius, Vega, Polaris...) from the HYG database.

MANUAL STEP FIRST (I can't guarantee a stable direct URL):
  1. Open https://github.com/astronexus/HYG-Database  (folder hyg/CURRENT)
  2. Download the main CSV, save it as  backend/data/catalogs/hyg.csv
  3. Check its license on that page and record it in docs/data-sources.md

Only stars with a proper name and magnitude <= --max-mag (default 3.5) are
imported, which gives a few hundred stars. Idempotent like the OpenNGC import.

Run:  make data-stars
"""

import argparse
import asyncio
import csv
import math
import re
import unicodedata

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.config import get_settings
from app.db.session import create_engine, create_session_factory
from app.models import AstroObject, CatalogEntry
from scripts._common import DATA_DIR, log, setup_script_logging

SOURCE_FILE = DATA_DIR / "catalogs" / "hyg.csv"


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")


def _float(text: str | None) -> float | None:
    try:
        value = float((text or "").strip())
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def read_stars(max_mag: float) -> list[dict]:
    stars: dict[str, dict] = {}
    with open(SOURCE_FILE, newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            proper = (row.get("proper") or "").strip()
            if not proper or proper == "Sol":
                continue
            mag = _float(row.get("mag"))
            ra_hours = _float(row.get("ra"))  # HYG stores RA in HOURS
            dec = _float(row.get("dec"))
            if mag is None or ra_hours is None or dec is None or mag > max_mag:
                continue
            ra = ra_hours * 15.0
            if not (0 <= ra < 360 and -90 <= dec <= 90 and -30 <= mag <= 40):
                continue

            slug = slugify(proper)
            hip = (row.get("hip") or "").strip()
            if not slug:
                continue
            if slug in stars:
                slug = f"{slug}-{hip}" if hip else ""
                if not slug or slug in stars:
                    continue

            attributes: dict = {}
            if spect := (row.get("spect") or "").strip():
                attributes["spectral_type"] = spect[:16]
            dist = _float(row.get("dist"))
            if dist is not None and 0 < dist < 100_000:  # 100000 means "unknown" in HYG
                attributes["distance_parsecs"] = dist
            if bayer := (row.get("bayer") or "").strip():
                attributes["bayer"] = bayer[:16]

            stars[slug] = {
                "slug": slug[:80],
                "name": proper[:120],
                "object_type": "star",
                "ra_deg": ra,
                "dec_deg": dec,
                "magnitude": mag,
                "constellation": ((row.get("con") or "").strip()[:3] or None),
                "source": "HYG",
                "attributes": attributes,
                "_hip": hip,
            }
    return list(stars.values())


async def store(stars: list[dict]) -> None:
    engine = create_engine(get_settings())
    factory = create_session_factory(engine)
    try:
        async with factory() as session:
            for start in range(0, len(stars), 300):
                batch = stars[start : start + 300]
                rows = [{k: v for k, v in s.items() if k != "_hip"} for s in batch]
                stmt = insert(AstroObject).values(rows)
                stmt = stmt.on_conflict_do_update(
                    index_elements=[AstroObject.slug],
                    set_={
                        col: stmt.excluded[col]
                        for col in (
                            "name",
                            "ra_deg",
                            "dec_deg",
                            "magnitude",
                            "constellation",
                            "source",
                            "attributes",
                        )
                    }
                    | {"updated_at": func.now()},
                )
                await session.execute(stmt)

                ids = dict(
                    (
                        await session.execute(
                            select(AstroObject.slug, AstroObject.id).where(
                                AstroObject.slug.in_([s["slug"] for s in batch])
                            )
                        )
                    ).all()
                )
                entries = [
                    {"object_id": ids[s["slug"]], "catalog": "HIP", "designation": s["_hip"]}
                    for s in batch
                    if s["_hip"].isdigit()
                ]
                if entries:
                    await session.execute(
                        insert(CatalogEntry)
                        .values(entries)
                        .on_conflict_do_nothing(index_elements=["catalog", "designation"])
                    )
            await session.commit()
    finally:
        await engine.dispose()


def main() -> None:
    setup_script_logging()
    parser = argparse.ArgumentParser()
    parser.add_argument("--max-mag", type=float, default=3.5)
    args = parser.parse_args()

    if not SOURCE_FILE.exists():
        raise SystemExit(f"Missing {SOURCE_FILE}. See the instructions at the top of this script.")
    stars = read_stars(args.max_mag)
    if len(stars) < 50:
        raise SystemExit("Far fewer named stars than expected. Is hyg.csv the right file?")
    log.info("Importing %d named stars (magnitude <= %s) ...", len(stars), args.max_mag)
    asyncio.run(store(stars))
    log.info("Done.")


if __name__ == "__main__":
    main()
