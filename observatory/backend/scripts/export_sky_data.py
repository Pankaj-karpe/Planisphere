"""Exports naked-eye stars from hyg.csv to a small JSON file for the 3D sky.

Run:  docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile app \
        run --rm backend -m scripts.export_sky_data
Then copy backend/data/exports/bright_stars.json to frontend/public/data/.
"""

import argparse
import csv
import json
import math

from scripts._common import DATA_DIR, log, setup_script_logging

SOURCE = DATA_DIR / "catalogs" / "hyg.csv"
OUT = DATA_DIR / "exports" / "bright_stars.json"


def _num(text: str | None) -> float | None:
    try:
        value = float((text or "").strip())
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def main() -> None:
    setup_script_logging()
    parser = argparse.ArgumentParser()
    parser.add_argument("--max-mag", type=float, default=5.5)
    args = parser.parse_args()
    if not SOURCE.exists():
        raise SystemExit(f"Missing {SOURCE}")

    rows: list[list] = []
    with open(SOURCE, newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            proper = (row.get("proper") or "").strip()
            if proper == "Sol":
                continue
            mag = _num(row.get("mag"))
            ra_hours = _num(row.get("ra"))  # HYG stores RA in hours
            dec = _num(row.get("dec"))
            if mag is None or ra_hours is None or dec is None or mag > args.max_mag:
                continue
            ra = ra_hours * 15.0
            if not (0 <= ra < 360 and -90 <= dec <= 90):
                continue
            hip_text = (row.get("hip") or "").strip()
            ci = _num(row.get("ci"))
            ci = 0.6 if ci is None else max(-0.4, min(2.5, ci))
            rows.append(
                [
                    int(hip_text) if hip_text.isdigit() else None,
                    round(ra, 4),
                    round(dec, 4),
                    round(mag, 2),
                    round(ci, 2),
                    proper[:60] or None,
                ]
            )

    rows.sort(key=lambda r: r[3])
    if len(rows) < 500:
        raise SystemExit("Far fewer stars than expected. Is hyg.csv the right file?")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"stars": rows}, separators=(",", ":")), encoding="utf-8")
    log.info("Wrote %d stars to %s", len(rows), OUT)


if __name__ == "__main__":
    main()
