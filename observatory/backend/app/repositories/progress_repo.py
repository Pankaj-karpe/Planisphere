"""Reading and writing a user's progress. Every query is filtered by user_id."""

import uuid

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.units import utc_now
from app.models import UserConceptProgress


async def completed_ids(session: AsyncSession, user_id: uuid.UUID) -> set[int]:
    stmt = select(UserConceptProgress.concept_id).where(
        UserConceptProgress.user_id == user_id, UserConceptProgress.status == "completed"
    )
    return set((await session.scalars(stmt)).all())


async def mark_completed(session: AsyncSession, user_id: uuid.UUID, concept_id: int) -> None:
    stmt = insert(UserConceptProgress).values(
        user_id=user_id, concept_id=concept_id, status="completed", completed_at=utc_now()
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=[UserConceptProgress.user_id, UserConceptProgress.concept_id],
        set_={
            "status": "completed",
            "completed_at": stmt.excluded.completed_at,
            "updated_at": func.now(),
        },
    )
    await session.execute(stmt)
    await session.commit()


async def mark_seen(session: AsyncSession, user_id: uuid.UUID, concept_id: int) -> None:
    """'Seen' never downgrades a completed concept."""
    stmt = (
        insert(UserConceptProgress)
        .values(user_id=user_id, concept_id=concept_id, status="seen")
        .on_conflict_do_nothing(
            index_elements=[UserConceptProgress.user_id, UserConceptProgress.concept_id]
        )
    )
    await session.execute(stmt)
    await session.commit()


async def clear(session: AsyncSession, user_id: uuid.UUID, concept_id: int) -> None:
    await session.execute(
        delete(UserConceptProgress).where(
            UserConceptProgress.user_id == user_id, UserConceptProgress.concept_id == concept_id
        )
    )
    await session.commit()
