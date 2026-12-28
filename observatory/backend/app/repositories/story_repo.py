"""All database access for stories. SQLAlchemy parameterizes every value."""

from collections.abc import Sequence
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import defer

from app.core.units import utc_now
from app.models import AstroObject, Concept, Story, StoryTag

_NO_VECTOR = defer(Story.embedding)  # list views never need the 768 numbers


async def list_stories(
    session: AsyncSession, limit: int, offset: int, kind: str | None
) -> tuple[Sequence[Story], int]:
    base = select(Story).where(Story.status == "published")
    count = select(func.count()).select_from(Story).where(Story.status == "published")
    if kind:
        base = base.where(Story.source_kind == kind)
        count = count.where(Story.source_kind == kind)
    rows = await session.scalars(
        base.options(_NO_VECTOR)
        .order_by(Story.published_at.desc(), Story.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return rows.all(), int(await session.scalar(count) or 0)


async def get_by_slug(session: AsyncSession, slug: str) -> Story | None:
    return await session.scalar(
        select(Story).where(Story.slug == slug, Story.status == "published")
    )


async def tags_for(session: AsyncSession, ids: list[int]) -> dict[int, list[StoryTag]]:
    out: dict[int, list[StoryTag]] = {i: [] for i in ids}
    if ids:
        for tag in (
            await session.scalars(select(StoryTag).where(StoryTag.story_id.in_(ids)))
        ).all():
            out[tag.story_id].append(tag)
    return out


async def concept_titles(session: AsyncSession, slugs: set[str]) -> dict[str, str]:
    if not slugs:
        return {}
    rows = await session.execute(select(Concept.slug, Concept.title).where(Concept.slug.in_(slugs)))
    return {r.slug: r.title for r in rows}


async def existing_object_slugs(session: AsyncSession, candidates: list[str]) -> list[str]:
    if not candidates:
        return []
    rows = await session.scalars(select(AstroObject.slug).where(AstroObject.slug.in_(candidates)))
    found = set(rows.all())
    return [c for c in candidates if c in found]


async def existing_hashes(session: AsyncSession, hashes: list[str]) -> set[str]:
    if not hashes:
        return set()
    return set(
        (await session.scalars(select(Story.url_hash).where(Story.url_hash.in_(hashes)))).all()
    )


async def recent_titles(session: AsyncSession, days: int = 14) -> list[str]:
    since = utc_now() - timedelta(days=days)
    rows = await session.scalars(select(Story.original_title).where(Story.created_at >= since))
    return list(rows.all())


async def count_today(session: AsyncSession) -> int:
    start = utc_now().replace(hour=0, minute=0, second=0, microsecond=0)
    return int(
        await session.scalar(
            select(func.count()).select_from(Story).where(Story.created_at >= start)
        )
        or 0
    )


async def insert_story(
    session: AsyncSession, values: dict, concept_slugs: list[str], object_slugs: list[str]
) -> bool:
    """Returns False if the URL was already stored (a race with another run)."""
    stmt = (
        insert(Story)
        .values(**values)
        .on_conflict_do_nothing(index_elements=["url_hash"])
        .returning(Story.id)
    )
    story_id = (await session.execute(stmt)).scalar_one_or_none()
    if story_id is None:
        await session.rollback()
        return False
    for slug in dict.fromkeys(concept_slugs):
        session.add(StoryTag(story_id=story_id, tag_type="concept", slug=slug))
    for slug in dict.fromkeys(object_slugs):
        session.add(StoryTag(story_id=story_id, tag_type="object", slug=slug))
    await session.commit()
    return True


async def without_embedding(session: AsyncSession, limit: int) -> Sequence[Story]:
    stmt = (
        select(Story)
        .options(_NO_VECTOR)
        .where(Story.embedding.is_(None))
        .order_by(Story.id)
        .limit(limit)
    )
    return (await session.scalars(stmt)).all()


async def set_embedding(session: AsyncSession, story_id: int, vector: list[float]) -> None:
    row = await session.get(Story, story_id)
    if row is not None:
        row.embedding = vector
        await session.commit()


async def related(session: AsyncSession, story: Story, limit: int = 4) -> Sequence[Story]:
    if story.embedding is None:
        return []
    stmt = (
        select(Story)
        .options(_NO_VECTOR)
        .where(Story.id != story.id, Story.status == "published", Story.embedding.is_not(None))
        .order_by(Story.embedding.cosine_distance(story.embedding))
        .limit(limit)
    )
    return (await session.scalars(stmt)).all()


async def search(session: AsyncSession, text: str, limit: int) -> Sequence[Story]:
    stmt = (
        select(Story)
        .options(_NO_VECTOR)
        .where(
            Story.status == "published",
            Story.title.icontains(text, autoescape=True)
            | Story.summary.icontains(text, autoescape=True),
        )
        .order_by(Story.published_at.desc())
        .limit(min(limit, 5))
    )
    return (await session.scalars(stmt)).all()
