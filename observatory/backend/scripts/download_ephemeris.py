"""
Downloads de421.bsp, the NASA/JPL planetary ephemeris Skyfield uses to compute
where the planets and Moon are. (~17 MB, covers roughly 1900-2050.)

Run:  make data-ephemeris          (add FORCE=1 style: -m scripts.download_ephemeris --force)
"""

import argparse

from scripts._common import DATA_DIR, download_file, log, setup_script_logging

URL = "https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/a_old_versions/de421.bsp"
DEST = DATA_DIR / "ephemeris" / "de421.bsp"
MAX_BYTES = 40 * 1024 * 1024  # 40 mb
# After your first successful run, paste the printed SHA-256 here to pin the file.
EXPECTED_SHA256: str | None = "08b20db2ae22488650641c5a9033e5bfda4b1c4b440cfeaf20f621cfa18ecdb3"


"""Magic: Programs inspect them to identify file types without relying only on the filename extension.
 Reads the first 7 bytes into magic
 Confirms it is really a DAF-wrapped SPK kernel rather than an HTML error page, 403/rate-limit response, or random corrupted bytes.
 Rejects files smaller than 5 MB"""


def validate_spk(path) -> None:
    # A real SPK kernel starts with the magic bytes 'DAF/SPK'.
    with open(path, "rb") as handle:
        magic = handle.read(7)
    if magic != b"DAF/SPK":
        raise ValueError("Downloaded file is not a valid SPK ephemeris kernel.")
    if path.stat().st_size < 5 * 1024 * 1024:
        raise ValueError("Ephemeris file is suspiciously small.")


"""When run from the CLI (python -m scripts.download_ephemeris), main() sets up 
logging, parses the optional --force flag, and skips downloading if de421.bsp 
already exists at DEST (unless --force is passed). Otherwise, it calls download_file() 
to stream the NASA/JPL ephemeris kernel into a temporary file, enforce the size and 
optional SHA-256 checks, run validate_spk() to verify the DAF/SPK header and minimum 
file size, and atomically move it into place—then logs the saved size and prints the 
SHA-256 hash so you can pin it in EXPECTED_SHA256."""


def main() -> None:
    setup_script_logging()
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="download again even if present")
    args = parser.parse_args()

    if DEST.exists() and not args.force:
        log.info("Already present: %s (use --force to re-download)", DEST)
        return

    log.info("Downloading %s ...", URL)
    sha = download_file(
        URL, DEST, max_bytes=MAX_BYTES, expected_sha256=EXPECTED_SHA256, validate=validate_spk
    )
    log.info("Saved %s (%.1f MB)", DEST, DEST.stat().st_size / 1e6)
    log.info("SHA-256: %s   <- paste into EXPECTED_SHA256 to pin it", sha)


if __name__ == "__main__":
    main()
