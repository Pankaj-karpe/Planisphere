"""Notebook business rules. The route layer only validates and calls these."""

import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent.tutor import suggest_next
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.units import utc_now
from app.models import Equipment, ObservationLog
from app.repositories import log_repo, object_repo
from app.schemas.log import (
    EquipmentBrief,
    EquipmentIn,
    EquipmentOut,
    LogCreate,
    LogList,
    LogOut,
    LogUpdate,
    ProfileOut,
    SuggestionOut,
    TopObject,
)
from app.services.notebook.conditions_snapshot import PLANET_KEYS, snapshot_for
from app.services.notebook.learning_profile import load_profile

MAX_LOGS = 5000
MAX_EQUIPMENT = 20


def _log_out(log: ObservationLog, equipment: dict[int, Equipment]) -> LogOut:
    eq = equipment.get(log.equipment_id) if log.equipment_id is not None else None
    return LogOut(
        id=log.id,
        object_name=log.object_name,
        object_slug=log.object_slug,
        observed_at=log.observed_at,
        lat=log.lat,
        lon=log.lon,
        equipment=EquipmentBrief(id=eq.id, name=eq.name, kind=eq.kind) if eq else None,
        seeing=log.seeing,
        notes=log.notes,
        conditions=log.conditions or {},
        created_at=log.created_at,
    )


async def _equipment_map(session: AsyncSession, user_id: uuid.UUID) -> dict[int, Equipment]:
    return {e.id: e for e in await log_repo.list_equipment(session, user_id)}


async def _check_equipment(
    session: AsyncSession, user_id: uuid.UUID, equipment_id: int | None
) -> None:
    if (
        equipment_id is not None
        and await log_repo.get_equipment(session, user_id, equipment_id) is None
    ):
        raise NotFoundError("Equipment not found.")


async def create_log(session: AsyncSession, user_id: uuid.UUID, data: LogCreate) -> LogOut:
    if await log_repo.count_logs(session, user_id) >= MAX_LOGS:
        raise ConflictError("Your notebook is full.")
    await _check_equipment(session, user_id, data.equipment_id)

    body_key: str | None = None
    fixed: tuple[float, float] | None = None
    slug = data.object_slug
    if slug == "moon":
        body_key = "moon"
    elif slug in PLANET_KEYS:
        body_key = PLANET_KEYS[slug]
    elif slug is not None:
        obj = await object_repo.get_by_slug(session, slug)
        if obj is None:
            raise BadRequestError(
                "Unknown object. Pick one from the list or clear the object link."
            )
        if obj.ra_deg is not None and obj.dec_deg is not None:
            fixed = (obj.ra_deg, obj.dec_deg)

    conditions = await snapshot_for(
        data.lat, data.lon, data.observed_at, body_key=body_key, fixed=fixed
    )
    log = ObservationLog(
        user_id=user_id,
        equipment_id=data.equipment_id,
        observed_at=data.observed_at,
        object_name=data.object_name,
        object_slug=slug,
        lat=data.lat,
        lon=data.lon,
        seeing=data.seeing,
        notes=data.notes,
        conditions=conditions,
    )
    await log_repo.add_log(session, log)
    return _log_out(log, await _equipment_map(session, user_id))


async def list_logs(session: AsyncSession, user_id: uuid.UUID, limit: int, offset: int) -> LogList:
    rows, total = await log_repo.list_logs(session, user_id, limit, offset)
    eq = await _equipment_map(session, user_id)
    return LogList(items=[_log_out(r, eq) for r in rows], total=total, limit=limit, offset=offset)


async def get_log(session: AsyncSession, user_id: uuid.UUID, log_id: int) -> LogOut:
    log = await log_repo.get_log(session, user_id, log_id)
    if log is None:  # also the answer for someone else's log: no information leak
        raise NotFoundError("Entry not found.")
    return _log_out(log, await _equipment_map(session, user_id))


async def update_log(
    session: AsyncSession, user_id: uuid.UUID, log_id: int, data: LogUpdate
) -> LogOut:
    log = await log_repo.get_log(session, user_id, log_id)
    if log is None:
        raise NotFoundError("Entry not found.")
    await _check_equipment(session, user_id, data.equipment_id)
    log.notes, log.seeing, log.equipment_id = data.notes, data.seeing, data.equipment_id
    await session.commit()
    return _log_out(log, await _equipment_map(session, user_id))


async def delete_log(session: AsyncSession, user_id: uuid.UUID, log_id: int) -> None:
    if not await log_repo.delete_log(session, user_id, log_id):
        raise NotFoundError("Entry not found.")


async def list_equipment(session: AsyncSession, user_id: uuid.UUID) -> list[EquipmentOut]:
    return [EquipmentOut.model_validate(e) for e in await log_repo.list_equipment(session, user_id)]


async def add_equipment(
    session: AsyncSession, user_id: uuid.UUID, data: EquipmentIn
) -> EquipmentOut:
    if await log_repo.count_equipment(session, user_id) >= MAX_EQUIPMENT:
        raise ConflictError("You have reached the equipment limit.")
    item = Equipment(user_id=user_id, name=data.name, kind=data.kind, aperture_mm=data.aperture_mm)
    try:
        await log_repo.add_equipment(session, item)
    except IntegrityError as exc:
        await session.rollback()
        raise ConflictError("You already have equipment with that name.") from exc
    return EquipmentOut.model_validate(item)


async def delete_equipment(session: AsyncSession, user_id: uuid.UUID, equipment_id: int) -> None:
    if not await log_repo.delete_equipment(session, user_id, equipment_id):
        raise NotFoundError("Equipment not found.")


async def profile_out(session: AsyncSession, user_id: uuid.UUID) -> ProfileOut:
    p = await load_profile(session, user_id)
    top = sorted(p.objects.values(), key=lambda v: (-v[1], v[0]))[:5]
    return ProfileOut(
        total=p.total,
        distinct_objects=len(p.objects),
        days_observed=p.days_observed,
        last_observed_at=p.last_at,
        by_equipment=p.equipment,
        by_kind=p.kinds,
        top_objects=[TopObject(name=n, count=c) for n, c in top],
        activity=p.activity,
        suggestions=[
            SuggestionOut(
                id=s.id, title=s.title, reason=s.reason, link=s.link, concept_slug=s.concept_slug
            )
            for s in suggest_next(p, utc_now())
        ],
    )
