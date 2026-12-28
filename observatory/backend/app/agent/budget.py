"""
Daily token budget per user (UTC day), stored in Postgres.
We check BEFORE a request and record AFTER each model call. A user can
overshoot by at most one request, because only one chat runs at a time.
"""

import uuid

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import QuotaExceededError
from app.core.units import utc_now
from app.models import AgentUsage


async def used_today(factory: async_sessionmaker[AsyncSession], user_id: uuid.UUID) -> int:
    day = utc_now().date()
    async with factory() as session:
        total = await session.scalar(
            select(AgentUsage.input_tokens + AgentUsage.output_tokens).where(
                AgentUsage.user_id == user_id, AgentUsage.day == day
            )
        )
    return int(total or 0)


async def ensure_within_budget(
    factory: async_sessionmaker[AsyncSession], user_id: uuid.UUID, limit: int
) -> None:
    if limit <= 0 or await used_today(factory, user_id) >= limit:
        raise QuotaExceededError()


async def record_usage(
    factory: async_sessionmaker[AsyncSession],
    user_id: uuid.UUID,
    input_tokens: int,
    output_tokens: int,
) -> None:
    """Atomic upsert: safe even if two calls finish at the same moment."""
    values = {
        "user_id": user_id,
        "day": utc_now().date(),
        "input_tokens": max(0, input_tokens),
        "output_tokens": max(0, output_tokens),
        "model_calls": 1,
    }
    stmt = insert(AgentUsage).values(**values)
    stmt = stmt.on_conflict_do_update(
        index_elements=[AgentUsage.user_id, AgentUsage.day],
        set_={
            "input_tokens": AgentUsage.input_tokens + stmt.excluded.input_tokens,
            "output_tokens": AgentUsage.output_tokens + stmt.excluded.output_tokens,
            "model_calls": AgentUsage.model_calls + 1,
            "updated_at": func.now(),
        },
    )

    async with factory() as session:
        await session.execute(stmt)
        await session.commit()
