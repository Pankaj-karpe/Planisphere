"""
Field Notebook API. Every route needs a login, every query is filtered by the logged-in user,
and writes have a per-user rate limit.

  GET /logs?limit&offset   POST /logs   GET /logs/profile
  GET|PUT|DELETE /logs/{id}
  GET|POST /equipment      DELETE /equipment/{id}
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, Response

from app.core.rate_limit import enforce_limit, rate_limit
from app.core.security import CurrentUserDep
from app.dependencies import SessionDep
from app.schemas.log import (
    EquipmentIn,
    EquipmentOut,
    LogCreate,
    LogList,
    LogOut,
    LogUpdate,
    ProfileOut,
)
from app.services.notebook import log_service

IdPath = Annotated[int, Path(ge=1, le=2_147_483_647)]


async def write_limit(request: Request, user: CurrentUserDep) -> None:
    await enforce_limit(request.app.state.cache, "notebook-write", str(user.id), 60, 60)


router = APIRouter(dependencies=[Depends(rate_limit("notebook-ip", 120, 60))])
equipment_router = APIRouter(dependencies=[Depends(rate_limit("equipment-ip", 120, 60))])


@router.get("", response_model=LogList)
async def list_logs(
    session: SessionDep,
    user: CurrentUserDep,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=10_000)] = 0,
) -> LogList:
    return await log_service.list_logs(session, user.id, limit, offset)


@router.post("", status_code=201, response_model=LogOut, dependencies=[Depends(write_limit)])
async def create_log(body: LogCreate, session: SessionDep, user: CurrentUserDep) -> LogOut:
    return await log_service.create_log(session, user.id, body)


@router.get("/profile", response_model=ProfileOut)  # before /{log_id}, so "profile" is not an id
async def profile(session: SessionDep, user: CurrentUserDep) -> ProfileOut:
    return await log_service.profile_out(session, user.id)


@router.get("/{log_id}", response_model=LogOut)
async def get_log(log_id: IdPath, session: SessionDep, user: CurrentUserDep) -> LogOut:
    return await log_service.get_log(session, user.id, log_id)


@router.put("/{log_id}", response_model=LogOut, dependencies=[Depends(write_limit)])
async def update_log(
    log_id: IdPath, body: LogUpdate, session: SessionDep, user: CurrentUserDep
) -> LogOut:
    return await log_service.update_log(session, user.id, log_id, body)


@router.delete(
    "/{log_id}", status_code=204, response_class=Response, dependencies=[Depends(write_limit)]
)
async def delete_log(log_id: IdPath, session: SessionDep, user: CurrentUserDep) -> Response:
    await log_service.delete_log(session, user.id, log_id)
    return Response(status_code=204)


@equipment_router.get("", response_model=list[EquipmentOut])
async def list_equipment(session: SessionDep, user: CurrentUserDep) -> list[EquipmentOut]:
    return await log_service.list_equipment(session, user.id)


@equipment_router.post(
    "", status_code=201, response_model=EquipmentOut, dependencies=[Depends(write_limit)]
)
async def add_equipment(
    body: EquipmentIn, session: SessionDep, user: CurrentUserDep
) -> EquipmentOut:
    return await log_service.add_equipment(session, user.id, body)


@equipment_router.delete(
    "/{equipment_id}", status_code=204, response_class=Response, dependencies=[Depends(write_limit)]
)
async def delete_equipment(
    equipment_id: IdPath, session: SessionDep, user: CurrentUserDep
) -> Response:
    await log_service.delete_equipment(session, user.id, equipment_id)
    return Response(status_code=204)
