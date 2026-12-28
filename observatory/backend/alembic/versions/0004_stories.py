"""stories and story_tags

Revision ID: 0004
Revises: 0003
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector
from sqlalchemy.dialects import postgresql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
    ]


def upgrade() -> None:
    op.create_table(
        "stories",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("summary", sa.String(length=1200), nullable=False),
        sa.Column(
            "known", postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"), nullable=False,
        ),
        sa.Column(
            "speculated", postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"), nullable=False,
        ),
        sa.Column("source_kind", sa.String(length=8), nullable=False),
        sa.Column("source_name", sa.String(length=80), nullable=False),
        sa.Column("source_url", sa.String(length=500), nullable=False),
        sa.Column("url_hash", sa.String(length=64), nullable=False),
        sa.Column("original_title", sa.String(length=300), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ai_written", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("status", sa.String(length=12), server_default="published", nullable=False),
        sa.Column("embedding", Vector(768), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stories")),
        sa.UniqueConstraint("slug", name=op.f("uq_stories_slug")),
        sa.UniqueConstraint("url_hash", name=op.f("uq_stories_url_hash")),
        sa.CheckConstraint("source_url ~ '^https://[^ ]+$'", name=op.f("ck_stories_source_url_https")),
        sa.CheckConstraint(
            "source_kind IN ('nasa', 'esa', 'arxiv')", name=op.f("ck_stories_kind_valid")
        ),
        sa.CheckConstraint(
            "status IN ('published', 'hidden')", name=op.f("ck_stories_status_valid")
        ),
        sa.CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name=op.f("ck_stories_slug_format")),
    )
    op.create_index("ix_stories_published_at", "stories", ["published_at"])
    op.create_index(
        "ix_stories_embedding", "stories", ["embedding"],
        postgresql_using="hnsw", postgresql_ops={"embedding": "vector_cosine_ops"},
    )

    op.create_table(
        "story_tags",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("story_id", sa.Integer(), nullable=False),
        sa.Column("tag_type", sa.String(length=8), nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_story_tags")),
        sa.ForeignKeyConstraint(
            ["story_id"], ["stories.id"], name=op.f("fk_story_tags_story_id_stories"),
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "story_id", "tag_type", "slug", name=op.f("uq_story_tags_story_id_tag_type_slug")
        ),
        sa.CheckConstraint(
            "tag_type IN ('concept', 'object')", name=op.f("ck_story_tags_type_valid")
        ),
    )
    op.create_index("ix_story_tags_lookup", "story_tags", ["tag_type", "slug"])


def downgrade() -> None:
    op.drop_index("ix_story_tags_lookup", table_name="story_tags")
    op.drop_table("story_tags")
    op.drop_index("ix_stories_embedding", table_name="stories")
    op.drop_index("ix_stories_published_at", table_name="stories")
    op.drop_table("stories")