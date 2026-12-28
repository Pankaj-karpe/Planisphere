"""
Validates the world light-pollution raster and writes a small manifest.
(The actual lookup + Bortle mapping is built in Section 5.)

MANUAL STEP FIRST:
  1. Get the "New World Atlas of Artificial Night Sky Brightness" GeoTIFF
     (Falchi et al., 2016; GFZ Data Services, DOI 10.5880/GFZ.1.4.2016.001).
  2. Check its license, then put the file at
       backend/data/light_pollution/world_atlas.tif
  3. Record the source and license in docs/data-sources.md

This script confirms the file is a readable GeoTIFF with a lat/lon grid, tests
one sample point, and stores its SHA-256 so later changes are detectable.

Run:  make data-lightpollution
"""

import hashlib
import json
import math

import rasterio

from scripts._common import DATA_DIR, log, setup_script_logging

RASTER = DATA_DIR / "light_pollution" / "world_atlas.tif"
MANIFEST = DATA_DIR / "light_pollution" / "manifest.json"
TEST_POINT = (18.52, 73.86)  # Pune (lat, lon): inside any world raster


def sha256_of(path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    setup_script_logging()
    if not RASTER.exists():
        raise SystemExit(f"Missing {RASTER}. See the instructions at the top of this script.")

    with rasterio.open(RASTER) as src:
        crs = src.crs.to_string() if src.crs else None
        if crs not in ("EPSG:4326", "OGC:CRS84"):
            raise SystemExit(
                f"Expected a lat/lon (EPSG:4326) raster, got {crs}. Reproject it first."
            )
        lat, lon = TEST_POINT
        value = next(src.sample([(lon, lat)]))[0]  # NOTE: rasterio wants (x=lon, y=lat)
        if not math.isfinite(float(value)):
            raise SystemExit("Test point returned no data; the raster may be damaged.")
        manifest = {
            "file": RASTER.name,
            "sha256": sha256_of(RASTER),
            "crs": crs,
            "width": src.width,
            "height": src.height,
            "bounds": list(src.bounds),
            "nodata": src.nodata,
            "test_point": {"lat": lat, "lon": lon, "value": float(value)},
        }

    MANIFEST.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    log.info(
        "Raster OK: %dx%d, test value at Pune = %s", manifest["width"], manifest["height"], value
    )
    log.info("Wrote %s", MANIFEST)


if __name__ == "__main__":
    main()
