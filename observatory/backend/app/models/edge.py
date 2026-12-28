"""
A link between two concepts.

  requires : "from" needs "to" first (prerequisite). These must form a DAG (no loops).
  produces : "from" gives rise to "to" (loops are fine: a supernova remnant makes new gas clouds).
  stage_of : "from" is a stage inside "to".
  orbits   : "from" circles "to".
"""

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin

EDGE_TYPES = ("produces", "orbits", "stage_of", "requires")


class ConceptEdge(TimestampMixin, Base):
    __tablename__ = "concept_edges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    from_id: Mapped[int] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    to_id: Mapped[int] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    edge_type: Mapped[str] = mapped_column(String(16), nullable=False)

    __table_args__ = (
        UniqueConstraint("from_id", "to_id", "edge_type"),
        CheckConstraint(
            "edge_type IN ('produces', 'orbits', 'stage_of', 'requires')", name="type_valid"
        ),
        CheckConstraint("from_id <> to_id", name="no_self_loop"),
        Index("ix_concept_edges_to_id", "to_id"),
    )
