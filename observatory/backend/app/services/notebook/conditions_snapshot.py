"""
"What was the sky doing?" at the moment (and place) of an observation, computed with Skyfield.
Cloud cover is NOT recorded (no weather history), and the card in the app says so.
"""

import asyncio
import logging
import math
from datetime import datetime
from typing import Any

from skyfield.api import Star

from app.services.sky.bodies import PLANETS, look, moon_phase_name
from app.services.sky.ephemeris import get_ephemeris, get_timescale, make_observer

log = logging.getLogger(__name__)
_SLOTS = asyncio.Semaphore(2)

PLANET_KEYS: dict[str, str] = {slug: key for slug, (key, _name, _eq) in PLANETS.items()}
SPECIAL_BODIES = frozenset({"moon", *PLANET_KEYS})


def _r(value: object, digits: int = 1) -> float | None:
    number = float(value)  # type: ignore[arg-type]
    return round(number, digits) if math.isfinite(number) else None


def sky_state(sun_alt: float) -> str:
    if sun_alt > -0.833:
        return "daylight"
    return "twilight" if sun_alt > -18 else "dark"


def compute_snapshot(
    lat: float,
    lon: float,
    when: datetime,
    *,
    body_key: str | None = None,
    fixed: tuple[float, float] | None = None,
) -> dict[str, Any]:
    eph = get_ephemeris()
    t = get_timescale().from_datetime(when)
    at = make_observer(lat, lon).at(t)
    _, sun_alt, _ = look(at, eph["sun"])
    moon_pos, moon_alt, _ = look(at, eph["moon"])
    out: dict[str, Any] = {
        "moon_phase": moon_phase_name(t),
        "moon_illumination": _r(moon_pos.fraction_illuminated(eph["sun"]), 2),
        "moon_altitude_deg": _r(moon_alt),
        "sun_altitude_deg": _r(sun_alt),
        "sky": sky_state(float(sun_alt)),
        "computed_with": "Skyfield and the JPL DE421 ephemeris",
        "not_recorded": "Cloud cover and local light pollution are not recorded.",
    }
    body = (
        eph[body_key]
        if body_key
        else Star(ra_hours=fixed[0] / 15.0, dec_degrees=fixed[1])
        if fixed
        else None
    )
    if body is not None:
        pos, alt, az = look(at, body)
        out["target_altitude_deg"] = _r(alt)
        out["target_azimuth_deg"] = _r(az)
        out["target_above_horizon"] = bool(float(alt) > 0)
        if body_key != "moon":
            out["target_moon_separation_deg"] = _r(pos.separation_from(moon_pos).degrees)
    return out


async def snapshot_for(
    lat: float,
    lon: float,
    when: datetime,
    *,
    body_key: str | None,
    fixed: tuple[float, float] | None,
) -> dict[str, Any]:
    try:
        async with _SLOTS:
            return await asyncio.to_thread(
                compute_snapshot, lat, lon, when, body_key=body_key, fixed=fixed
            )
    except FileNotFoundError:
        return {"unavailable": "Sky data is not ready on the server."}
    except Exception as exc:  # never lose the user's entry because the maths failed
        log.warning("snapshot_failed", extra={"error_type": type(exc).__name__})
        return {"unavailable": "Conditions could not be computed."}
