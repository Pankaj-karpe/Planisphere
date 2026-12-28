"""concept graph: concepts, concept_edges, concept_sources, user_concept_progress

Revision ID: 0003
Revises: 0002
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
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
        "concepts",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("summary", sa.String(length=400), nullable=False),
        sa.Column("body_md", sa.Text(), server_default=sa.text("''"), nullable=False),
        sa.Column("level", sa.SmallInteger(), nullable=False),
        sa.Column("arc_order", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=16), server_default="draft", nullable=False),
        sa.Column("ai_drafted", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("object_id", sa.Integer(), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_concepts")),
        sa.ForeignKeyConstraint(
            ["object_id"],
            ["objects.id"],
            name=op.f("fk_concepts_object_id_objects"),
            ondelete="SET NULL",
        ),
        sa.UniqueConstraint("slug", name=op.f("uq_concepts_slug")),
        sa.CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name=op.f("ck_concepts_slug_format")),
        sa.CheckConstraint(
            "kind IN ('concept', 'object', 'event')", name=op.f("ck_concepts_kind_valid")
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'reviewed')", name=op.f("ck_concepts_status_valid")
        ),
        sa.CheckConstraint("level BETWEEN 1 AND 3", name=op.f("ck_concepts_level_range")),
        sa.CheckConstraint(
            "status <> 'reviewed' OR length(body_md) > 0", name=op.f("ck_concepts_reviewed_has_body")
        ),
    )
    op.create_index("ix_concepts_arc_order", "concepts", ["arc_order"])
    op.create_index("ix_concepts_object_id", "concepts", ["object_id"])

    op.create_table(
        "concept_edges",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("from_id", sa.Integer(), nullable=False),
        sa.Column("to_id", sa.Integer(), nullable=False),
        sa.Column("edge_type", sa.String(length=16), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_concept_edges")),
        sa.ForeignKeyConstraint(
            ["from_id"],
            ["concepts.id"],
            name=op.f("fk_concept_edges_from_id_concepts"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["to_id"],
            ["concepts.id"],
            name=op.f("fk_concept_edges_to_id_concepts"),
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "from_id", "to_id", "edge_type", name=op.f("uq_concept_edges_from_id_to_id_edge_type")
        ),
        sa.CheckConstraint(
            "edge_type IN ('produces', 'orbits', 'stage_of', 'requires')",
            name=op.f("ck_concept_edges_type_valid"),
        ),
        sa.CheckConstraint("from_id <> to_id", name=op.f("ck_concept_edges_no_self_loop")),
    )
    op.create_index("ix_concept_edges_to_id", "concept_edges", ["to_id"])

    op.create_table(
        "concept_sources",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("concept_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("publisher", sa.String(length=80), nullable=False),
        sa.Column("url", sa.String(length=500), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_concept_sources")),
        sa.ForeignKeyConstraint(
            ["concept_id"],
            ["concepts.id"],
            name=op.f("fk_concept_sources_concept_id_concepts"),
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint("concept_id", "url", name=op.f("uq_concept_sources_concept_id_url")),
        sa.CheckConstraint("url ~ '^https://[^ ]+$'", name=op.f("ck_concept_sources_url_https")),
    )
    op.create_index("ix_concept_sources_concept_id", "concept_sources", ["concept_id"])

    op.create_table(
        "user_concept_progress",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("concept_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_concept_progress")),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_user_concept_progress_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["concept_id"],
            ["concepts.id"],
            name=op.f("fk_user_concept_progress_concept_id_concepts"),
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "user_id", "concept_id", name=op.f("uq_user_concept_progress_user_id_concept_id")
        ),
        sa.CheckConstraint(
            "status IN ('seen', 'completed')", name=op.f("ck_user_concept_progress_status_valid")
        ),
    )


def downgrade() -> None:
    op.drop_table("user_concept_progress")
    op.drop_index("ix_concept_sources_concept_id", table_name="concept_sources")
    op.drop_table("concept_sources")
    op.drop_index("ix_concept_edges_to_id", table_name="concept_edges")
    op.drop_table("concept_edges")
    op.drop_index("ix_concepts_object_id", table_name="concepts")
    op.drop_index("ix_concepts_arc_order", table_name="concepts")
    op.drop_table("concepts")