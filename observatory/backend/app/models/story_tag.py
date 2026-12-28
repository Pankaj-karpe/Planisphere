"""Links a story to Rabbit Hole concepts and catalog objects (matched by slug)."""

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class StoryTag(TimestampMixin, Base):
    __tablename__ = "story_tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    story_id: Mapped[int] = mapped_column(
        ForeignKey("stories.id", ondelete="CASCADE"), nullable=False
    )
    tag_type: Mapped[str] = mapped_column(String(8), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)

    __table_args__ = (
        UniqueConstraint("story_id", "tag_type", "slug"),
        CheckConstraint("tag_type IN ('concept', 'object')", name="type_valid"),
        Index("ix_story_tags_lookup", "tag_type", "slug"),
    )
