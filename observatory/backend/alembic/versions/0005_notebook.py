"""equipment and observation_logs

Revision ID: 0005
Revises: 0004
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "equipment",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("kind", sa.String(length=12), nullable=False),
        sa.Column("aperture_mm", sa.SmallInteger(), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_equipment")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_equipment_user_id_users"), ondelete="CASCADE"
        ),
        sa.UniqueConstraint("user_id", "name", name=op.f("uq_equipment_user_id_name")),
        sa.CheckConstraint(
            "kind IN ('naked_eye', 'binoculars', 'telescope')", name=op.f("ck_equipment_kind_valid")
        ),
        sa.CheckConstraint(
            "aperture_mm IS NULL OR (aperture_mm BETWEEN 1 AND 5000)",
            name=op.f("ck_equipment_aperture_range"),
        ),
    )
    op.create_index("ix_equipment_user_id", "equipment", ["user_id"])

    op.create_table(
        "observation_logs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("equipment_id", sa.Integer(), nullable=True),
        sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("object_name", sa.String(length=120), nullable=False),
        sa.Column("object_slug", sa.String(length=80), nullable=True),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lon", sa.Float(), nullable=False),
        sa.Column("seeing", sa.SmallInteger(), nullable=True),
        sa.Column("notes", sa.Text(), server_default=sa.text("''"), nullable=False),
        sa.Column(
            "conditions", postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"), nullable=False,
        ),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_observation_logs")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_observation_logs_user_id_users"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["equipment_id"], ["equipment.id"],
            name=op.f("fk_observation_logs_equipment_id_equipment"), ondelete="SET NULL",
        ),
        sa.CheckConstraint("lat BETWEEN -90 AND 90", name=op.f("ck_observation_logs_lat_range")),
        sa.CheckConstraint("lon BETWEEN -180 AND 180", name=op.f("ck_observation_logs_lon_range")),
        sa.CheckConstraint(
            "seeing IS NULL OR (seeing BETWEEN 1 AND 5)", name=op.f("ck_observation_logs_seeing_range")
        ),
        sa.CheckConstraint(
            "object_slug IS NULL OR object_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'",
            name=op.f("ck_observation_logs_slug_format"),
        ),
    )
    op.create_index("ix_observation_logs_user_time", "observation_logs", ["user_id", "observed_at"])


def downgrade() -> None:
    op.drop_index("ix_observation_logs_user_time", table_name="observation_logs")
    op.drop_table("observation_logs")
    op.drop_index("ix_equipment_user_id", table_name="equipment")
    op.drop_table("equipment")