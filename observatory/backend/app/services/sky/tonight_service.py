"""One place that computes 'tonight', used by both the HTTP route and the agent tool."""

import asyncio
import datetime as dt

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.cache import Cache, build_key
from app.core.errors import BadRequestError, ServiceUnavailableError
from app.core.units import round_coord, utc_now
from app.repositories import object_repo
from app.schemas.sky import TonightResponse
from app.services.sky.deep_sky import Target
from app.services.sky.events import default_night
from app.services.sky.meteor_showers import Shower
from app.services.sky.timeline import build_tonight

# At most 4 sky calculations at once, so a flood can't freeze the server.
_SLOTS = asyncio.Semaphore(4)
MIN_DATE, MAX_DATE = dt.date(2000, 1, 1), dt.date(2049, 12, 31)


async def compute_tonight(
    session_factory: async_sessionmaker[AsyncSession],
    cache: Cache,
    lat: float,
    lon: float,
    day: dt.date | None,
) -> TonightResponse:
    lat, lon = round_coord(lat), round_coord(lon)
    day = day or default_night(utc_now(), lon)
    if not MIN_DATE <= day <= MAX_DATE:
        raise BadRequestError("Date must be between 2000 and 2049.")

    key = build_key("tonight", lat, lon, day.isoformat())
    cached = await cache.get_json(key)
    if cached is not None:
        try:
            return TonightResponse.model_validate(cached)  # never trust the cache blindly
        except ValidationError:
            await cache.delete(key)

    async with session_factory() as session:  # short-lived: closed before the slow part
        targets = [
            Target(o.slug, o.name, o.ra_deg, o.dec_deg, o.magnitude)
            for o in await object_repo.bright_deep_sky(session)
        ]
        showers = [
            Shower(
                s.slug,
                s.name,
                (s.start_month, s.start_day),
                (s.end_month, s.end_day),
                s.radiant_ra_deg,
                s.radiant_dec_deg,
                s.zhr,
            )
            for s in await object_repo.all_showers(session)
        ]

    try:
        async with asyncio.timeout(10):
            await _SLOTS.acquire()
    except TimeoutError as exc:
        raise ServiceUnavailableError("Server is busy. Try again shortly.") from exc
    try:
        result = await asyncio.to_thread(build_tonight, lat, lon, day, targets, showers)
    except FileNotFoundError as exc:
        raise ServiceUnavailableError("Sky data is not ready.") from exc
    finally:
        _SLOTS.release()

    await cache.set_json(key, result.model_dump(mode="json"), ttl_seconds=6 * 3600)
    return result
