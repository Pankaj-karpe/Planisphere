"""Tool: what is visible tonight. Wraps the same Skyfield service as GET /sky/tonight."""

import datetime as dt
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.agent.tools.base import Tool, ToolContext, ToolInputError
from app.core.errors import BadRequestError
from app.schemas.sky import SkyTarget
from app.services.sky.tonight_service import compute_tonight

_POINTS = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")


class GetSkyInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lat: float | None = Field(
        default=None,
        ge=-90,
        le=90,
        allow_inf_nan=False,
        description="Latitude. Omit (with lon) to use the user's saved location.",
    )
    lon: float | None = Field(
        default=None,
        ge=-180,
        le=180,
        allow_inf_nan=False,
        description="Longitude. Omit (with lat) to use the user's saved location.",
    )
    date: str | None = Field(
        default=None,
        pattern=r"^\d{4}-\d{2}-\d{2}$",
        description="Evening date YYYY-MM-DD (2000-2049). Omit for tonight.",
    )


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _compass(azimuth: float) -> str:
    return _POINTS[round((azimuth % 360) / 45) % 8]


def _target(t: SkyTarget) -> dict[str, Any]:
    return {
        "name": t.name,
        "best_time_utc": _iso(t.best_time),
        "altitude_deg": t.altitude_deg,
        "direction": _compass(t.azimuth_deg),
        "magnitude": t.magnitude,
        "equipment": t.equipment,
        "moon_interference": t.moon_interference,
    }


async def _handle(ctx: ToolContext, args: GetSkyInput) -> dict[str, Any]:
    if (args.lat is None) != (args.lon is None):
        raise ToolInputError("Provide both lat and lon, or neither.")
    if args.lat is not None and args.lon is not None:
        lat, lon = args.lat, args.lon
    elif ctx.location is not None:
        lat, lon = ctx.location
    else:
        raise ToolInputError("The user has not shared a location. Ask them to set one in the app.")

    day = None
    if args.date is not None:
        try:
            day = dt.date.fromisoformat(args.date)
        except ValueError as exc:
            raise ToolInputError("That is not a real calendar date.") from exc

    try:
        sky = await compute_tonight(ctx.session_factory, ctx.cache, lat, lon, day)
    except BadRequestError as exc:
        raise ToolInputError(exc.message) from exc

    dark = sky.dark_window
    return {
        "date": sky.date.isoformat(),
        "location": {"lat": sky.location.lat, "lon": sky.location.lon},
        "sunset_utc": _iso(sky.sunset),
        "sunrise_utc": _iso(sky.sunrise),
        "dark_window_utc": (
            {"start": _iso(dark.start), "end": _iso(dark.end), "kind": dark.kind} if dark else None
        ),
        "moon": {
            "phase": sky.moon.phase_name,
            "illumination_fraction": sky.moon.illumination,
            "rise_utc": _iso(sky.moon.rise),
            "set_utc": _iso(sky.moon.set),
        },
        "planets": [_target(p) for p in sky.planets],
        "deep_sky_top": [_target(t) for t in sky.deep_sky[:8]],
        "meteor_showers": [
            {
                "name": m.name,
                "best_time_utc": _iso(m.best_time),
                "radiant_altitude_deg": m.radiant_altitude_deg,
                "max_rate_per_hour_estimate": m.estimated_per_hour,
            }
            for m in sky.meteor_showers
        ],
        "notes": "All times are UTC. Equipment guidance and meteor rates are approximate.",
    }


def _describe(args: GetSkyInput) -> str:
    if args.lat is None or args.lon is None:
        return "Computing tonight's sky for your saved location"
    return f"Computing the sky for {args.lat:.1f}, {args.lon:.1f}"


GET_SKY = Tool(
    name="get_sky",
    description=(
        "Computes what is visible in the night sky for a location and evening: Sun and Moon "
        "times, the dark-sky window, visible planets, the best deep-sky objects and active meteor "
        "showers. Use it for ANY question about what is up, when to look, or Moon/sunset times."
    ),
    input_model=GetSkyInput,
    handler=_handle,
    describe=_describe,
    source="Skyfield + NASA JPL ephemeris",
)
