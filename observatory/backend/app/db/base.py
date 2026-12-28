"""
Base class for every model, plus a "naming convention".

Why a naming convention? Without it, Postgres invents random constraint names,
and later migrations ("drop that unique constraint") can't find them. With it,
every constraint has a predictable name like `uq_users_email`.
"""

from datetime import datetime

from sqlalchemy import MetaData, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.db.types import TIMESTAMPTZ

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)

    # After INSERT/UPDATE, fetch database-generated values (ids, timestamps)
    # in the same round trip. Without this, touching `obj.created_at` later
    # triggers a hidden lazy load, which CRASHES in async code.
    __mapper_args__ = {"eager_defaults": True}


class TimestampMixin:
    """Adds created_at / updated_at. The DATABASE sets them, not Python, so the
    clock is consistent and nobody can forge a timestamp via the API."""

    created_at: Mapped[datetime] = mapped_column(
        TIMESTAMPTZ, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        TIMESTAMPTZ, server_default=func.now(), onupdate=func.now(), nullable=False
    )
