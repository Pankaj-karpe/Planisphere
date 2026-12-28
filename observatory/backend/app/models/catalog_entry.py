"""
One object can have many names across catalogs:
  Orion Nebula = ("M", "42") = ("NGC", "1976")
This table maps every catalog designation to the one hub row.
"""

from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.object import AstroObject


class CatalogEntry(TimestampMixin, Base):
    __tablename__ = "catalog_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    object_id: Mapped[int] = mapped_column(
        ForeignKey("objects.id", ondelete="CASCADE"), nullable=False
    )
    catalog: Mapped[str] = mapped_column(String(24), nullable=False)  # "M", "NGC", "IC", "HIP"
    designation: Mapped[str] = mapped_column(String(48), nullable=False)  # "42", "1976"

    astro_object: Mapped["AstroObject"] = relationship(
        back_populates="catalog_entries", lazy="raise"
    )

    __table_args__ = (
        # "NGC 1976" must point to exactly one object.
        UniqueConstraint("catalog", "designation"),
        CheckConstraint("length(catalog) > 0", name="catalog_not_empty"),
        CheckConstraint("length(designation) > 0", name="designation_not_empty"),
        Index("ix_catalog_entries_object_id", "object_id"),
    )

    def __repr__(self) -> str:
        return f"<CatalogEntry {self.catalog} {self.designation}>"
