"""All database reading for the concept graph. SQLAlchemy parameterizes every value."""

from collections.abc import Sequence

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only

from app.models import AstroObject, Concept, ConceptEdge, ConceptSource


def _light() -> object:
    """List views skip the long body text."""
    return load_only(
        Concept.id,
        Concept.slug,
        Concept.title,
        Concept.kind,
        Concept.summary,
        Concept.level,
        Concept.status,
        Concept.arc_order,
    )


async def list_concepts(session: AsyncSession) -> Sequence[Concept]:
    stmt = (
        select(Concept)
        .options(_light())
        .order_by(Concept.arc_order.asc().nulls_last(), Concept.slug)
        .limit(500)
    )
    return (await session.scalars(stmt)).all()


async def list_edges(session: AsyncSession) -> Sequence[ConceptEdge]:
    return (await session.scalars(select(ConceptEdge).limit(5000))).all()


async def get_by_slug(session: AsyncSession, slug: str) -> Concept | None:
    return await session.scalar(select(Concept).where(Concept.slug == slug))


async def id_by_slug(session: AsyncSession, slug: str) -> int | None:
    return await session.scalar(select(Concept.id).where(Concept.slug == slug))


async def sources_for(session: AsyncSession, concept_id: int) -> Sequence[ConceptSource]:
    stmt = (
        select(ConceptSource)
        .where(ConceptSource.concept_id == concept_id)
        .order_by(ConceptSource.id)
    )
    return (await session.scalars(stmt)).all()


async def edges_touching(session: AsyncSession, concept_id: int) -> Sequence[ConceptEdge]:
    stmt = select(ConceptEdge).where(
        or_(ConceptEdge.from_id == concept_id, ConceptEdge.to_id == concept_id)
    )
    return (await session.scalars(stmt)).all()


async def prerequisite_ids(session: AsyncSession, concept_id: int) -> set[int]:
    stmt = select(ConceptEdge.to_id).where(
        ConceptEdge.from_id == concept_id, ConceptEdge.edge_type == "requires"
    )
    return set((await session.scalars(stmt)).all())


async def titles_by_ids(session: AsyncSession, ids: set[int]) -> dict[int, tuple[str, str]]:
    if not ids:
        return {}
    rows = await session.execute(
        select(Concept.id, Concept.slug, Concept.title).where(Concept.id.in_(ids))
    )
    return {row.id: (row.slug, row.title) for row in rows}


async def object_slug(session: AsyncSession, object_id: int | None) -> str | None:
    if object_id is None:
        return None
    return await session.scalar(select(AstroObject.slug).where(AstroObject.id == object_id))


async def search(session: AsyncSession, text: str, limit: int) -> Sequence[Concept]:
    # autoescape: a user typing % or _ is treated as ordinary text.
    stmt = (
        select(Concept)
        .options(_light())
        .where(
            or_(
                Concept.title.icontains(text, autoescape=True),
                Concept.summary.icontains(text, autoescape=True),
            )
        )
        .order_by(Concept.arc_order.asc().nulls_last(), Concept.slug)
        .limit(limit)
    )
    return (await session.scalars(stmt)).all()


async def search_content(session: AsyncSession, text: str, limit: int) -> Sequence[Concept]:
    """Like search(), but also looks inside the page body. Returns full rows (with body_md)."""
    stmt = (
        select(Concept)
        .where(
            or_(
                Concept.title.icontains(text, autoescape=True),
                Concept.summary.icontains(text, autoescape=True),
                Concept.body_md.icontains(text, autoescape=True),
            )
        )
        .order_by(Concept.arc_order.asc().nulls_last(), Concept.slug)
        .limit(min(limit, 10))
    )
    return (await session.scalars(stmt)).all()
