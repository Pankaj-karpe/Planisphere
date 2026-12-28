"""
The HUB table: every sky thing (star, planet, nebula, satellite...) is one row
here. Stories, logs, graph nodes and light curves will all point at `objects.id`.
"""

from enum import StrEnum
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, Float, Index, Integer, String, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.catalog_entry import CatalogEntry


class ObjectType(StrEnum):
    STAR = "star"
    PLANET = "planet"
    MOON = "moon"
    DWARF_PLANET = "dwarf_planet"
    DEEP_SKY = "deep_sky"
    COMET = "comet"
    SATELLITE = "satellite"
    OTHER = "other"


# Built from the enum, so the database rule can never drift from the Python list.
_TYPES_SQL = ", ".join(f"'{t.value}'" for t in ObjectType)


class AstroObject(TimestampMixin, Base):
    __tablename__ = "objects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # URL-safe unique name, e.g. "m42" or "jupiter". Used in links and the API.
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    # We store a plain string + a CHECK rule (not a Postgres ENUM), because
    # changing a Postgres ENUM later is painful.
    object_type: Mapped[str] = mapped_column(String(24), nullable=False)

    # Fixed position (J2000), in degrees. NULL for planets/moons/satellites,
    # whose position changes and is computed by Skyfield at request time.
    ra_deg: Mapped[float | None] = mapped_column(Float)
    dec_deg: Mapped[float | None] = mapped_column(Float)

    magnitude: Mapped[float | None] = mapped_column(Float)  # apparent brightness
    size_major_arcmin: Mapped[float | None] = mapped_column(Float)
    size_minor_arcmin: Mapped[float | None] = mapped_column(Float)
    constellation: Mapped[str | None] = mapped_column(String(3))  # IAU code, e.g. "Ori"

    # Where this row came from ("OpenNGC", "manual"...). Needed for citations.
    source: Mapped[str | None] = mapped_column(String(64))
    # Flexible extra facts (spectral type, distance...). Keep it small.
    attributes: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )

    # lazy="raise": touching this without loading it explicitly raises a clear
    # error instead of silently running a query (which breaks async code).
    catalog_entries: Mapped[list["CatalogEntry"]] = relationship(
        back_populates="astro_object",
        cascade="all, delete-orphan",
        passive_deletes=True,  # let Postgres do the cascade delete
        lazy="raise",
    )

    __table_args__ = (
        # The database itself refuses nonsense, even if a bug in our code
        # forgets to validate. (NaN also fails these checks in Postgres.)
        CheckConstraint(f"object_type IN ({_TYPES_SQL})", name="type_valid"),
        CheckConstraint("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'", name="slug_format"),
        CheckConstraint("ra_deg IS NULL OR (ra_deg >= 0 AND ra_deg < 360)", name="ra_range"),
        CheckConstraint("dec_deg IS NULL OR (dec_deg >= -90 AND dec_deg <= 90)", name="dec_range"),
        CheckConstraint("(ra_deg IS NULL) = (dec_deg IS NULL)", name="coords_together"),
        CheckConstraint(
            "magnitude IS NULL OR (magnitude >= -30 AND magnitude <= 40)",
            name="magnitude_range",
        ),
        CheckConstraint(
            "(size_major_arcmin IS NULL OR size_major_arcmin >= 0) AND "
            "(size_minor_arcmin IS NULL OR size_minor_arcmin >= 0)",
            name="size_non_negative",
        ),
        # "brightest deep-sky objects" is our most common question.
        Index("ix_objects_type_magnitude", "object_type", "magnitude"),
        Index("ix_objects_name", "name"),
        Index("ix_objects_constellation", "constellation"),
    )

    def __repr__(self) -> str:
        return f"<AstroObject {self.slug!r} type={self.object_type}>"
