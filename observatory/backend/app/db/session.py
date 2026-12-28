"""
Database engine + session factory.

Security / safety choices:
  * Queries are ALWAYS parameterized by SQLAlchemy. Never build SQL with
    f-strings or `+`. (Ruff's "S" rules will warn if you try.)
  * hide_parameters=True: if a query fails, the error message won't contain the
    values (which could be emails or coordinates).
  * echo is off: echoing SQL would write bound values to the logs.
  * Server-side time limits: one slow or stuck query can't hog the database.
  * Pool limits + pool_timeout: a traffic spike makes requests wait/fail fast
    instead of opening hundreds of connections and killing Postgres.
"""

import asyncio

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import Settings

# Postgres settings applied to every connection (milliseconds):
_PG_OPTIONS = (
    "-c statement_timeout=15000 "  # kill any query running longer than 15 s
    "-c idle_in_transaction_session_timeout=30000 "  # drop forgotten open transactions
    "-c lock_timeout=5000"  # don't wait forever for a table lock
)


def create_engine(settings: Settings) -> AsyncEngine:
    return create_async_engine(
        settings.database_url.get_secret_value(),
        echo=False,
        hide_parameters=True,
        pool_size=10,
        max_overflow=10,
        pool_timeout=10,
        pool_recycle=1800,  # replace connections after 30 min
        pool_pre_ping=True,  # test a connection before using it (survives DB restarts)
        connect_args={
            "connect_timeout": 5,
            "options": _PG_OPTIONS,
            "application_name": "observatory-api",
        },
    )


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    # expire_on_commit=False: after commit, objects keep their loaded values.
    # (The default would expire them, and reading them again would need a hidden
    # query, which fails in async code.)
    return async_sessionmaker(engine, expire_on_commit=False)


async def ping_database(engine: AsyncEngine) -> bool:
    """Used by /health/ready. Returns True/False, never leaks the error text."""
    try:
        async with asyncio.timeout(2):
            async with engine.connect() as connection:
                await connection.execute(text("SELECT 1"))
    except (SQLAlchemyError, OSError, TimeoutError):
        return False
    return True
