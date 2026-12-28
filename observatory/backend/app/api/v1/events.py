"""GET /api/v1/events?lat&lon&days&back : upcoming (and just-missed) astronomy events."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.core.rate_limit import rate_limit
from app.dependencies import CacheDep
from app.schemas.events import EventsResponse
from app.services.sky.events_service import compute_events

router = APIRouter()


@router.get(
    "",
    response_model=EventsResponse,
    dependencies=[Depends(rate_limit("events", limit=20, window_seconds=60))],
)
async def events(
    request: Request,
    cache: CacheDep,
    lat: Annotated[float, Query(ge=-90, le=90, allow_inf_nan=False)],
    lon: Annotated[float, Query(ge=-180, le=180, allow_inf_nan=False)],
    days: Annotated[int, Query(ge=7, le=365)] = 180,
    back: Annotated[int, Query(ge=0, le=7)] = 3,
) -> EventsResponse:
    return await compute_events(request.app.state.session_factory, cache, lat, lon, days, back)
