"""One observation. Always filtered by user_id in queries, so users only ever see their own."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    Float,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.db.types import TIMESTAMPTZ


class ObservationLog(TimestampMixin, Base):
    __tablename__ = "observation_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    equipment_id: Mapped[int | None] = mapped_column(
        ForeignKey("equipment.id", ondelete="SET NULL")
    )
    observed_at: Mapped[datetime] = mapped_column(TIMESTAMPTZ, nullable=False)
    object_name: Mapped[str] = mapped_column(String(120), nullable=False)
    object_slug: Mapped[str | None] = mapped_column(String(80))
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    seeing: Mapped[int | None] = mapped_column(SmallInteger)  # 1 poor .. 5 excellent
    notes: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
    conditions: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )

    __table_args__ = (
        CheckConstraint("lat BETWEEN -90 AND 90", name="lat_range"),
        CheckConstraint("lon BETWEEN -180 AND 180", name="lon_range"),
        CheckConstraint("seeing IS NULL OR (seeing BETWEEN 1 AND 5)", name="seeing_range"),
        CheckConstraint(
            "object_slug IS NULL OR object_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name="slug_format"
        ),
        Index("ix_observation_logs_user_time", "user_id", "observed_at"),
    )
