"""
Sets safe fake environment variables BEFORE the app is imported, so tests never
touch your real .env or secrets.

DB tests use the real Postgres (migrations must be applied: `make migrate`),
but every test runs inside a transaction that is ROLLED BACK at the end, so
your dev data is never changed.
"""

import os

os.environ["APP_ENV"] = "test"
os.environ["ALLOWED_HOSTS"] = "testserver,localhost,127.0.0.1"
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@localhost:5432/test")
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("JWT_SECRET", "test-only-secret-not-for-real-use-0000")

import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def client():
    with TestClient(create_app()) as test_client:
        yield test_client


@pytest_asyncio.fixture()
async def db_session():
    engine = create_async_engine(get_settings().database_url.get_secret_value())
    async with engine.connect() as connection:
        outer = await connection.begin()
        # "create_savepoint": even if the code under test calls commit(),
        # it only commits a savepoint inside our outer transaction.
        session = AsyncSession(
            bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False
        )
        try:
            yield session
        finally:
            await session.close()
            await outer.rollback()
    await engine.dispose()
