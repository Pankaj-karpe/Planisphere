"""Notebook database access. EVERY query is filtered by user_id: that is the access control."""

import uuid
from collections.abc import Sequence
from datetime import datetime
from typing import NamedTuple

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AstroObject, Equipment, ObservationLog


async def count_logs(session: AsyncSession, user_id: uuid.UUID) -> int:
    return int(
        await session.scalar(
            select(func.count())
            .select_from(ObservationLog)
            .where(ObservationLog.user_id == user_id)
        )
        or 0
    )


async def list_logs(
    session: AsyncSession,
    user_id: uuid.UUID,
    limit: int,
    offset: int,
    object_slug: str | None = None,
) -> tuple[Sequence[ObservationLog], int]:
    where = [ObservationLog.user_id == user_id]
    if object_slug:
        where.append(ObservationLog.object_slug == object_slug)
    rows = await session.scalars(
        select(ObservationLog)
        .where(*where)
        .order_by(ObservationLog.observed_at.desc(), ObservationLog.id.desc())
        .limit(limit)
        .offset(offset)
    )
    total = await session.scalar(select(func.count()).select_from(ObservationLog).where(*where))
    return rows.all(), int(total or 0)


async def get_log(session: AsyncSession, user_id: uuid.UUID, log_id: int) -> ObservationLog | None:
    return await session.scalar(
        select(ObservationLog).where(ObservationLog.id == log_id, ObservationLog.user_id == user_id)
    )


async def add_log(session: AsyncSession, log: ObservationLog) -> None:
    session.add(log)
    await session.commit()


async def delete_log(session: AsyncSession, user_id: uuid.UUID, log_id: int) -> bool:
    result = await session.execute(
        delete(ObservationLog)
        .where(ObservationLog.id == log_id, ObservationLog.user_id == user_id)
        .returning(ObservationLog.id)
    )
    found = result.scalar_one_or_none() is not None
    await session.commit()
    return found


# ---------- equipment ----------
async def list_equipment(session: AsyncSession, user_id: uuid.UUID) -> Sequence[Equipment]:
    return (
        await session.scalars(
            select(Equipment).where(Equipment.user_id == user_id).order_by(Equipment.name).limit(50)
        )
    ).all()


async def get_equipment(
    session: AsyncSession, user_id: uuid.UUID, equipment_id: int
) -> Equipment | None:
    return await session.scalar(
        select(Equipment).where(Equipment.id == equipment_id, Equipment.user_id == user_id)
    )


async def count_equipment(session: AsyncSession, user_id: uuid.UUID) -> int:
    return int(
        await session.scalar(
            select(func.count()).select_from(Equipment).where(Equipment.user_id == user_id)
        )
        or 0
    )


async def add_equipment(session: AsyncSession, item: Equipment) -> None:
    session.add(item)
    await session.commit()


async def delete_equipment(session: AsyncSession, user_id: uuid.UUID, equipment_id: int) -> bool:
    result = await session.execute(
        delete(Equipment)
        .where(Equipment.id == equipment_id, Equipment.user_id == user_id)
        .returning(Equipment.id)
    )
    found = result.scalar_one_or_none() is not None
    await session.commit()
    return found


# ---------- profile ----------
class ProfileRow(NamedTuple):
    slug: str | None
    name: str
    equipment_kind: str | None
    observed_at: datetime


async def profile_rows(session: AsyncSession, user_id: uuid.UUID) -> list[ProfileRow]:
    stmt = (
        select(
            ObservationLog.object_slug,
            ObservationLog.object_name,
            Equipment.kind,
            ObservationLog.observed_at,
        )
        .outerjoin(Equipment, Equipment.id == ObservationLog.equipment_id)
        .where(ObservationLog.user_id == user_id)
        .order_by(ObservationLog.observed_at.desc())
        .limit(5000)
    )
    return [ProfileRow(*row) for row in (await session.execute(stmt)).all()]


async def object_kinds(session: AsyncSession, slugs: set[str]) -> dict[str, str]:
    if not slugs:
        return {}
    rows = await session.execute(
        select(AstroObject.slug, AstroObject.object_type).where(AstroObject.slug.in_(slugs))
    )
    return {r.slug: r.object_type for r in rows}
