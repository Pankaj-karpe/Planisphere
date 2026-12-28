"""Where a concept's facts come from. Every page must list its sources."""

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class ConceptSource(TimestampMixin, Base):
    __tablename__ = "concept_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    concept_id: Mapped[int] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    publisher: Mapped[str] = mapped_column(String(80), nullable=False)
    url: Mapped[str] = mapped_column(String(500), nullable=False)

    __table_args__ = (
        UniqueConstraint("concept_id", "url"),
        # https only: a bad row can never make us link to plain http or javascript:
        CheckConstraint("url ~ '^https://[^ ]+$'", name="url_https"),
        Index("ix_concept_sources_concept_id", "concept_id"),
    )
