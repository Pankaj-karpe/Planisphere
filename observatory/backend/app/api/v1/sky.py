"""
GET /api/v1/sky/tonight?lat=18.52&lon=73.86&date=2026-12-21

lat/lon/date are range checked (NaN and infinity are rejected), a rate limit
applies, and the work itself lives in services/sky/tonight_service.py.
"""

import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request

from app.core.rate_limit import rate_limit
from app.dependencies import CacheDep
from app.schemas.sky import TonightResponse
from app.services.sky.tonight_service import compute_tonight

router = APIRouter()


@router.get(
    "/tonight",
    response_model=TonightResponse,
    dependencies=[Depends(rate_limit("tonight", limit=30, window_seconds=60))],
)
async def tonight(
    request: Request,
    cache: CacheDep,
    lat: Annotated[float, Query(ge=-90, le=90, allow_inf_nan=False)],
    lon: Annotated[float, Query(ge=-180, le=180, allow_inf_nan=False)],
    date: Annotated[dt.date | None, Query()] = None,
) -> TonightResponse:
    return await compute_tonight(request.app.state.session_factory, cache, lat, lon, date)
