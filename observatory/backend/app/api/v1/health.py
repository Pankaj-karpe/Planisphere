"""
Health endpoints. Public, so they reveal NOTHING useful to an attacker.

  GET /api/v1/health        liveness : "is the process alive?" (Docker uses this)
  GET /api/v1/health/ready  readiness: "are Redis and the database reachable?"
"""

from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel

from app.db.session import ping_database
from app.dependencies import CacheDep, EngineDep

router = APIRouter()


class LiveResponse(BaseModel):
    status: Literal["ok"]


class ReadyResponse(BaseModel):
    status: Literal["ok", "degraded"]
    checks: dict[str, Literal["ok", "unavailable"]]


@router.get("", response_model=LiveResponse, summary="Liveness check")
async def liveness() -> LiveResponse:
    return LiveResponse(status="ok")


@router.get("/ready", response_model=ReadyResponse, summary="Readiness check")
async def readiness(cache: CacheDep, engine: EngineDep, response: Response) -> ReadyResponse:
    checks: dict[str, Literal["ok", "unavailable"]] = {
        "redis": "ok" if await cache.ping() else "unavailable",
        "database": "ok" if await ping_database(engine) else "unavailable",
    }
    healthy = all(value == "ok" for value in checks.values())
    if not healthy:
        response.status_code = 503
    return ReadyResponse(status="ok" if healthy else "degraded", checks=checks)
