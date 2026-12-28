"""initial schema: users, objects, catalog_entries, meteor_showers

Revision ID: 0001
Revises:
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# op.f("name") means "use this exact name, don't apply the naming convention again".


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
    # pgvector: needed from Section 11 (searching stories/concepts by meaning).
    # Enabled now so the extension is part of the very first schema.
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")

    # ---------------- users ----------------
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=16), server_default="user", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("email", name=op.f("uq_users_email")),
        sa.CheckConstraint("email = lower(email)", name=op.f("ck_users_email_lowercase")),
        sa.CheckConstraint("role IN ('user', 'admin')", name=op.f("ck_users_role_valid")),
    )

    # ---------------- objects (the hub) ----------------
    op.create_table(
        "objects",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("object_type", sa.String(length=24), nullable=False),
        sa.Column("ra_deg", sa.Float(), nullable=True),
        sa.Column("dec_deg", sa.Float(), nullable=True),
        sa.Column("magnitude", sa.Float(), nullable=True),
        sa.Column("size_major_arcmin", sa.Float(), nullable=True),
        sa.Column("size_minor_arcmin", sa.Float(), nullable=True),
        sa.Column("constellation", sa.String(length=3), nullable=True),
        sa.Column("source", sa.String(length=64), nullable=True),
        sa.Column(
            "attributes",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_objects")),
        sa.UniqueConstraint("slug", name=op.f("uq_objects_slug")),
        sa.CheckConstraint(
            "object_type IN ('star', 'planet', 'moon', 'dwarf_planet', "
            "'deep_sky', 'comet', 'satellite', 'other')",
            name=op.f("ck_objects_type_valid"),
        ),
        sa.CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name=op.f("ck_objects_slug_format")),
        sa.CheckConstraint(
            "ra_deg IS NULL OR (ra_deg >= 0 AND ra_deg < 360)", name=op.f("ck_objects_ra_range")
        ),
        sa.CheckConstraint(
            "dec_deg IS NULL OR (dec_deg >= -90 AND dec_deg <= 90)",
            name=op.f("ck_objects_dec_range"),
        ),
        sa.CheckConstraint(
            "(ra_deg IS NULL) = (dec_deg IS NULL)", name=op.f("ck_objects_coords_together")
        ),
        sa.CheckConstraint(
            "magnitude IS NULL OR (magnitude >= -30 AND magnitude <= 40)",
            name=op.f("ck_objects_magnitude_range"),
        ),
        sa.CheckConstraint(
            "(size_major_arcmin IS NULL OR size_major_arcmin >= 0) AND "
            "(size_minor_arcmin IS NULL OR size_minor_arcmin >= 0)",
            name=op.f("ck_objects_size_non_negative"),
        ),
    )
    op.create_index("ix_objects_type_magnitude", "objects", ["object_type", "magnitude"])
    op.create_index("ix_objects_name", "objects", ["name"])
    op.create_index("ix_objects_constellation", "objects", ["constellation"])

    # ---------------- catalog_entries ----------------
    op.create_table(
        "catalog_entries",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("object_id", sa.Integer(), nullable=False),
        sa.Column("catalog", sa.String(length=24), nullable=False),
        sa.Column("designation", sa.String(length=48), nullable=False),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_catalog_entries")),
        sa.ForeignKeyConstraint(
            ["object_id"],
            ["objects.id"],
            name=op.f("fk_catalog_entries_object_id_objects"),
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "catalog", "designation", name=op.f("uq_catalog_entries_catalog_designation")
        ),
        sa.CheckConstraint("length(catalog) > 0", name=op.f("ck_catalog_entries_catalog_not_empty")),
        sa.CheckConstraint(
            "length(designation) > 0", name=op.f("ck_catalog_entries_designation_not_empty")
        ),
    )
    op.create_index("ix_catalog_entries_object_id", "catalog_entries", ["object_id"])

    # ---------------- meteor_showers ----------------
    op.create_table(
        "meteor_showers",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("iau_code", sa.String(length=3), nullable=True),
        sa.Column("start_month", sa.SmallInteger(), nullable=False),
        sa.Column("start_day", sa.SmallInteger(), nullable=False),
        sa.Column("peak_month", sa.SmallInteger(), nullable=False),
        sa.Column("peak_day", sa.SmallInteger(), nullable=False),
        sa.Column("end_month", sa.SmallInteger(), nullable=False),
        sa.Column("end_day", sa.SmallInteger(), nullable=False),
        sa.Column("zhr", sa.SmallInteger(), nullable=True),
        sa.Column("radiant_ra_deg", sa.Float(), nullable=False),
        sa.Column("radiant_dec_deg", sa.Float(), nullable=False),
        sa.Column("velocity_km_s", sa.Float(), nullable=True),
        sa.Column("parent_body", sa.String(length=80), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_meteor_showers")),
        sa.UniqueConstraint("slug", name=op.f("uq_meteor_showers_slug")),
        sa.UniqueConstraint("iau_code", name=op.f("uq_meteor_showers_iau_code")),
        sa.CheckConstraint(
            "start_month BETWEEN 1 AND 12 AND peak_month BETWEEN 1 AND 12 "
            "AND end_month BETWEEN 1 AND 12",
            name=op.f("ck_meteor_showers_months_valid"),
        ),
        sa.CheckConstraint(
            "start_day BETWEEN 1 AND 31 AND peak_day BETWEEN 1 AND 31 "
            "AND end_day BETWEEN 1 AND 31",
            name=op.f("ck_meteor_showers_days_valid"),
        ),
        sa.CheckConstraint("zhr IS NULL OR zhr >= 0", name=op.f("ck_meteor_showers_zhr_non_negative")),
        sa.CheckConstraint(
            "radiant_ra_deg >= 0 AND radiant_ra_deg < 360 "
            "AND radiant_dec_deg >= -90 AND radiant_dec_deg <= 90",
            name=op.f("ck_meteor_showers_radiant_range"),
        ),
    )


def downgrade() -> None:
    op.drop_table("meteor_showers")
    op.drop_index("ix_catalog_entries_object_id", table_name="catalog_entries")
    op.drop_table("catalog_entries")
    op.drop_index("ix_objects_constellation", table_name="objects")
    op.drop_index("ix_objects_name", table_name="objects")
    op.drop_index("ix_objects_type_magnitude", table_name="objects")
    op.drop_table("objects")
    op.drop_table("users")
    # The vector extension is intentionally left installed.