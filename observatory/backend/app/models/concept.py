"""
One learning page in the Rabbit Hole graph (a "node").

status: 'draft' until a human has checked the text against its sources.
ai_drafted: True while the text was written by an LLM (drives the honesty label).
"""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.db.types import TIMESTAMPTZ

CONCEPT_KINDS = ("concept", "object", "event")
CONCEPT_STATUSES = ("draft", "reviewed")


def _in_list(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class Concept(TimestampMixin, Base):
    __tablename__ = "concepts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    summary: Mapped[str] = mapped_column(String(400), nullable=False)
    body_md: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
    level: Mapped[int] = mapped_column(SmallInteger, nullable=False)  # 1 easy .. 3 hard
    arc_order: Mapped[int | None] = mapped_column(Integer)  # position in the main story arc
    status: Mapped[str] = mapped_column(String(16), nullable=False, server_default="draft")
    ai_drafted: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    reviewed_at: Mapped[datetime | None] = mapped_column(TIMESTAMPTZ)
    # Optional link to the hub table (e.g. the Crab pulsar -> M1).
    object_id: Mapped[int | None] = mapped_column(ForeignKey("objects.id", ondelete="SET NULL"))

    __table_args__ = (
        CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name="slug_format"),
        CheckConstraint(_in_list("kind", CONCEPT_KINDS), name="kind_valid"),
        CheckConstraint(_in_list("status", CONCEPT_STATUSES), name="status_valid"),
        CheckConstraint("level BETWEEN 1 AND 3", name="level_range"),
        # A page cannot be called "reviewed" while it is empty.
        CheckConstraint("status <> 'reviewed' OR length(body_md) > 0", name="reviewed_has_body"),
        Index("ix_concepts_arc_order", "arc_order"),
        Index("ix_concepts_object_id", "object_id"),
    )

    def __repr__(self) -> str:
        return f"<Concept {self.slug!r} {self.status}>"
