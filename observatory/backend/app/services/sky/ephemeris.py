"""
Loads NASA's planet-position file once and reuses it. The path is fixed in
code, so no user input can ever choose which file gets opened.
"""

from functools import lru_cache
from pathlib import Path

from skyfield.api import load, load_file, wgs84

EPHEMERIS_PATH = Path(__file__).resolve().parents[3] / "data" / "ephemeris" / "de421.bsp"


@lru_cache(maxsize=1)
def get_ephemeris():
    if not EPHEMERIS_PATH.is_file():
        raise FileNotFoundError("Ephemeris missing. Run: make data-ephemeris")
    return load_file(str(EPHEMERIS_PATH))


@lru_cache(maxsize=1)
def get_timescale():
    return load.timescale()  # uses built-in data, no download


def make_observer(lat: float, lon: float):
    """A person standing at this spot on Earth."""
    return get_ephemeris()["earth"] + wgs84.latlon(lat, lon)
