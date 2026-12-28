"""Sun, Moon and planets."""

import math

from skyfield import almanac
from skyfield.magnitudelib import planetary_magnitude

from app.services.sky.ephemeris import get_ephemeris

# slug: (name inside the NASA file, display name, equipment needed)
PLANETS = {
    "mercury": ("mercury", "Mercury", "naked_eye"),
    "venus": ("venus", "Venus", "naked_eye"),
    "mars": ("mars", "Mars", "naked_eye"),
    "jupiter": ("jupiter barycenter", "Jupiter", "naked_eye"),
    "saturn": ("saturn barycenter", "Saturn", "naked_eye"),
    "uranus": ("uranus barycenter", "Uranus", "binoculars"),
    "neptune": ("neptune barycenter", "Neptune", "telescope"),
}


def look(at_observer, body):
    """Where `body` appears in the sky: (apparent position, altitude, azimuth)."""
    apparent = at_observer.observe(body).apparent()
    alt, az, _ = apparent.altaz()
    return apparent, alt.degrees, az.degrees


def magnitude_of(observer, key: str, moment) -> float | None:
    value = float(planetary_magnitude(observer.at(moment).observe(get_ephemeris()[key])))
    # Skyfield returns NaN for some geometries; NaN would break the JSON.
    return round(value, 1) if math.isfinite(value) else None


def moon_phase_name(moment) -> str:
    angle = almanac.moon_phase(get_ephemeris(), moment).degrees  # 0 = new, 180 = full
    names = (
        "New Moon",
        "Waxing Crescent",
        "First Quarter",
        "Waxing Gibbous",
        "Full Moon",
        "Waning Gibbous",
        "Last Quarter",
        "Waning Crescent",
    )
    return names[int((angle + 22.5) // 45) % 8]
