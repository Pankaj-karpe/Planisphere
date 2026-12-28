"""
All database reading for sky objects. SQLAlchemy sends values separately from
the SQL text, so user input can never become a command (no SQL injection).
"""

from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AstroObject, CatalogEntry, MeteorShower


async def bright_deep_sky(
    session: AsyncSession, max_magnitude: float = 8.0, limit: int = 150
) -> Sequence[AstroObject]:
    stmt = (
        select(AstroObject)
        .where(
            AstroObject.object_type == "deep_sky",
            AstroObject.magnitude <= max_magnitude,
            AstroObject.ra_deg.is_not(None),
        )
        .order_by(AstroObject.magnitude, AstroObject.slug)
        .limit(limit)  # always capped
    )
    return (await session.scalars(stmt)).all()


async def all_showers(session: AsyncSession) -> Sequence[MeteorShower]:
    return (await session.scalars(select(MeteorShower).limit(100))).all()


async def get_by_slug(session: AsyncSession, slug: str) -> AstroObject | None:
    return await session.scalar(select(AstroObject).where(AstroObject.slug == slug))


async def search(session: AsyncSession, text: str, limit: int) -> Sequence[AstroObject]:
    stmt = (
        select(AstroObject)
        # autoescape: a user typing % or _ is treated as normal text.
        .where(AstroObject.name.icontains(text, autoescape=True))
        .order_by(AstroObject.magnitude.asc().nulls_last(), AstroObject.slug)
        .limit(limit)
    )
    return (await session.scalars(stmt)).all()


async def by_designation(
    session: AsyncSession, catalog: str, designation: str
) -> AstroObject | None:
    """Find 'M 42' or 'NGC 1976' through the catalog_entries table."""
    stmt = (
        select(AstroObject)
        .join(CatalogEntry, CatalogEntry.object_id == AstroObject.id)
        .where(CatalogEntry.catalog == catalog, CatalogEntry.designation == designation)
        .limit(1)
    )
    return await session.scalar(stmt)
