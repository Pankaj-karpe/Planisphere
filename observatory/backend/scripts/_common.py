"""
Shared helpers for the data scripts.

The download helper is deliberately paranoid, because it pulls files from the
internet into your project:
  * https only, and only from an allowlist of hosts
  * redirects are NOT followed (a trusted host can't bounce us elsewhere)
  * hard size cap while streaming (a hostile server can't fill your disk)
  * the file is written to a temp name, validated, and only then renamed into
    place, so a half-downloaded or bad file never looks like a good one
  * the SHA-256 is printed. After your first good download, paste it into the
    script's EXPECTED_SHA256 to pin the file. Later changes then fail loudly.
"""

import hashlib
import logging
import os
import tempfile
from collections.abc import Callable
from pathlib import Path
from urllib.parse import urlsplit

import httpx

# scripts/ lives at <backend>/scripts, so data is at <backend>/data
BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"

ALLOWED_HOSTS = frozenset({"raw.githubusercontent.com", "naif.jpl.nasa.gov"})

log = logging.getLogger("scripts")


def setup_script_logging() -> None:
    logging.basicConfig(level=logging.INFO, format="%(message)s")


"""A seed script pulls the space catalogs and reference data your app needs 
(stars, galaxies, ephemeris files, etc.) from approved HTTPS sources by streaming 
chunks into a temporary .part file first, checking the size limit, SHA-256 hash, 
and custom validation rules while it's still in that temp file, and only swapping 
it into dest once everything is verified so the app never sees a broken or half-written file."""


def download_file(
    url: str,
    dest: Path,
    *,
    max_bytes: int,
    expected_sha256: str | None = None,
    validate: Callable[[Path], None] | None = None,
) -> str:
    # Download `url` to `dest` safely. Returns the file's SHA-256 hex digest.
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in ALLOWED_HOSTS:
        raise ValueError(f"Refusing to download from {parts.hostname!r}")

    dest.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    size = 0
    fd, tmp_name = tempfile.mkstemp(dir=dest.parent, suffix=".part")
    tmp = Path(tmp_name)
    try:
        with (
            os.fdopen(fd, "wb") as out,
            httpx.stream(
                "GET", url, follow_redirects=False, timeout=httpx.Timeout(30.0, read=60.0)
            ) as response,
        ):
            response.raise_for_status()
            for chunk in response.iter_bytes(chunk_size=65_536):
                size += len(chunk)
                if size > max_bytes:
                    raise ValueError(f"Download exceeded the {max_bytes}-byte limit.")
                digest.update(chunk)
                out.write(chunk)

        sha = digest.hexdigest()
        if expected_sha256 and sha != expected_sha256.lower():
            raise ValueError(f"SHA-256 mismatch: expected {expected_sha256}, got {sha}.")
        if validate:
            validate(tmp)
        os.replace(tmp, dest)  # atomic: dest is either the old file or the new good one
        return sha
    finally:
        tmp.unlink(missing_ok=True)  # clean up on any failure
