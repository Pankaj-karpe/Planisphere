"""A telescope, binoculars, or 'my eyes'. Belongs to one user."""

import uuid

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin

EQUIPMENT_KINDS = ("naked_eye", "binoculars", "telescope")


class Equipment(TimestampMixin, Base):
    __tablename__ = "equipment"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    kind: Mapped[str] = mapped_column(String(12), nullable=False)
    aperture_mm: Mapped[int | None] = mapped_column(SmallInteger)

    __table_args__ = (
        UniqueConstraint("user_id", "name"),
        CheckConstraint("kind IN ('naked_eye', 'binoculars', 'telescope')", name="kind_valid"),
        CheckConstraint(
            "aperture_mm IS NULL OR (aperture_mm BETWEEN 1 AND 5000)", name="aperture_range"
        ),
        Index("ix_equipment_user_id", "user_id"),
    )
