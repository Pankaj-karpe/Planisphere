"""Computes the events calendar (cached, bounded, off the event loop)."""

import asyncio
from datetime import timedelta

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.cache import Cache, build_key
from app.core.errors import ServiceUnavailableError
from app.core.units import round_coord, utc_now
from app.repositories import object_repo
from app.schemas.events import EventsResponse
from app.services.sky.events_calendar import PeakShower, build_events

_SLOTS = asyncio.Semaphore(2)


async def compute_events(
    session_factory: async_sessionmaker[AsyncSession],
    cache: Cache,
    lat: float,
    lon: float,
    days: int,
    back: int,
) -> EventsResponse:
    lat, lon = round_coord(lat), round_coord(lon)
    now = utc_now()
    start = (now - timedelta(days=back)).replace(hour=0, minute=0, second=0, microsecond=0)
    key = build_key("events", lat, lon, days, back, now.date().isoformat())
    cached = await cache.get_json(key)
    if cached is not None:
        try:
            return EventsResponse.model_validate(cached)
        except ValidationError:
            await cache.delete(key)

    async with session_factory() as session:
        showers = [
            PeakShower(
                s.slug,
                s.name,
                (s.peak_month, s.peak_day),
                s.zhr,
                s.radiant_ra_deg,
                s.radiant_dec_deg,
            )
            for s in await object_repo.all_showers(session)
        ]
    try:
        async with asyncio.timeout(15):
            await _SLOTS.acquire()
    except TimeoutError as exc:
        raise ServiceUnavailableError("Server is busy. Try again shortly.") from exc
    try:
        events = await asyncio.to_thread(build_events, lat, lon, start, days, showers)
    except FileNotFoundError as exc:
        raise ServiceUnavailableError("Sky data is not ready.") from exc
    finally:
        _SLOTS.release()

    result = EventsResponse.model_validate(
        {
            "lat": lat,
            "lon": lon,
            "from_": start,
            "to": start + timedelta(days=days),
            "events": events,
        }
    )
    await cache.set_json(key, result.model_dump(mode="json"), ttl_seconds=6 * 3600)
    return result
