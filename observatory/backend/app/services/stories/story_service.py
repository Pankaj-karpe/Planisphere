"""Read side: turns database rows into API objects."""

from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import NotFoundError
from app.core.labels import Label
from app.models import Story
from app.repositories import story_repo
from app.schemas.story import ConceptRef, StoryListOut, StoryOut


def _strings(value: object) -> list[str]:
    return [s for s in value if isinstance(s, str)] if isinstance(value, list) else []


async def _to_out(session: AsyncSession, stories: Sequence[Story]) -> list[StoryOut]:
    # Agar 20 stories hain aur har story ke liye SELECT * FROM tags WHERE story_id = ... chalega, to 20 queries hongi (aur har concept ke liye alag query maari to aur zyada).   # noqa: E501
    tags = await story_repo.tags_for(session, [s.id for s in stories])
    # wanted ek set of unique concept slugs hai—jaise {"dark-matter", "gravitational-lensing", "nebula"}.   # noqa: E501
    wanted = {t.slug for ts in tags.values() for t in ts if t.tag_type == "concept"}
    titles = await story_repo.concept_titles(session, wanted)
    # out: Haan, ye StoryOut (Pydantic response model) ki list hai—API/UI ko dikhane ka final structure. no storing in DB   # noqa: E501
    out: list[StoryOut] = []
    for s in stories:
        mine = tags.get(s.id, [])
        out.append(
            StoryOut(
                slug=s.slug,
                title=s.title,
                summary=s.summary,
                known=_strings(s.known),
                speculated=_strings(s.speculated),
                source_kind=s.source_kind,
                source_name=s.source_name,
                source_url=s.source_url,
                original_title=s.original_title,
                published_at=s.published_at,
                labels=[Label.AI_WRITTEN] if s.ai_written else [],
                preprint=s.source_kind == "arxiv",
                concepts=[
                    ConceptRef(slug=t.slug, title=titles[t.slug])
                    for t in mine
                    if t.tag_type == "concept" and t.slug in titles
                ],
                objects=[t.slug for t in mine if t.tag_type == "object"],
            )
        )
    return out


# Paginated stories aur total count DB se laata hai, unhe _to_out se StoryOut mein badalta hai, aur StoryListOut return karta hai.   # noqa: E501
async def list_stories(
    session: AsyncSession, limit: int, offset: int, kind: str | None
) -> StoryListOut:
    rows, total = await story_repo.list_stories(session, limit, offset, kind)
    return StoryListOut(items=await _to_out(session, rows), total=total, limit=limit, offset=offset)


# slug se ek story fetch karta hai (na mile to NotFoundError) aur pehla hydrated StoryOut return karta hai.   # noqa: E501
async def get_story(session: AsyncSession, slug: str) -> StoryOut:
    story = await story_repo.get_by_slug(session, slug)
    if story is None:
        raise NotFoundError("Story not found.")
    return (await _to_out(session, [story]))[0]


# Anchor story verify karta hai (na mile to NotFoundError), uski related rows nikaalta hai, aur unhe list[StoryOut] mein hydrate karke return karta hai.   # noqa: E501
async def related_stories(session: AsyncSession, slug: str) -> list[StoryOut]:
    story = await story_repo.get_by_slug(session, slug)
    if story is None:
        raise NotFoundError("Story not found.")
    return await _to_out(session, await story_repo.related(session, story))
