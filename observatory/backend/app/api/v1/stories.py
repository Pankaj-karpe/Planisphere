"""
Public, read-only Daily Wonder endpoints.
  GET /stories?limit&offset&kind     GET /stories/{slug}     GET /stories/{slug}/related
Stories are created only by the worker, never through the API.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query

from app.core.rate_limit import rate_limit
from app.dependencies import SessionDep
from app.schemas.story import StoryListOut, StoryOut
from app.services.stories import story_service

router = APIRouter(dependencies=[Depends(rate_limit("stories", 120, 60))])
SlugPath = Annotated[str, Path(max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]


@router.get("", response_model=StoryListOut)
async def list_stories(
    session: SessionDep,
    limit: Annotated[int, Query(ge=1, le=30)] = 12,
    offset: Annotated[int, Query(ge=0, le=5000)] = 0,
    kind: Annotated[Literal["nasa", "esa", "arxiv"] | None, Query()] = None,
) -> StoryListOut:
    return await story_service.list_stories(session, limit, offset, kind)


@router.get("/{slug}/related", response_model=list[StoryOut])
async def related(slug: SlugPath, session: SessionDep) -> list[StoryOut]:
    return await story_service.related_stories(session, slug)


@router.get("/{slug}", response_model=StoryOut)
async def story(slug: SlugPath, session: SessionDep) -> StoryOut:
    return await story_service.get_story(session, slug)
