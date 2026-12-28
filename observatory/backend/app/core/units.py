"""
Small angle/time/location helpers used across the sky code.

Security detail: float("nan") passes naive checks like `-90 <= lat <= 90`
(every comparison with NaN is False, so a sloppy `if not (lat < -90 or ...)`
lets it through), and NaN/inf can crash or poison calculations and cache keys.
So we explicitly require finite numbers.
"""

import math
from datetime import UTC, datetime


def normalize_degrees(angle: float) -> float:
    """Wrap any angle into 0 <= angle < 360."""
    return angle % 360.0


def normalize_signed_degrees(angle: float) -> float:
    """Wrap any angle into -180 <= angle < 180."""
    return (angle + 180.0) % 360.0 - 180.0


def hours_to_degrees(hours: float) -> float:
    """Right ascension is in hours: 24h = 360 degrees."""
    return hours * 15.0


def degrees_to_hours(degrees: float) -> float:
    return degrees / 15.0


def validate_location(lat: float, lon: float) -> tuple[float, float]:
    """Return (lat, lon) as floats, or raise ValueError if they're not real coordinates."""
    lat, lon = float(lat), float(lon)
    if not (math.isfinite(lat) and math.isfinite(lon)):
        raise ValueError("Coordinates must be finite numbers.")
    if not -90.0 <= lat <= 90.0:
        raise ValueError("Latitude must be between -90 and 90.")
    if not -180.0 <= lon <= 180.0:
        raise ValueError("Longitude must be between -180 and 180.")
    return lat, lon


def round_coord(value: float, decimals: int = 1) -> float:
    """
    Round for cache keys. 1 decimal is about 11 km, which is plenty for sky
    calculations. It also stops us storing someone's exact home location.
    """
    return round(value, decimals) + 0.0  # "+ 0.0" turns -0.0 into 0.0


def utc_now() -> datetime:
    return datetime.now(UTC)


def ensure_utc(moment: datetime) -> datetime:
    """Refuse timezone-less datetimes: they cause silent hour-offset bugs."""
    if moment.tzinfo is None:
        raise ValueError("Datetime must include a timezone.")
    return moment.astimezone(UTC)
