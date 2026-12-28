"""Look up and search sky objects."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query

from app.core.errors import NotFoundError
from app.core.rate_limit import rate_limit
from app.dependencies import SessionDep
from app.repositories import object_repo
from app.schemas.common import ResponseModel

router = APIRouter(dependencies=[Depends(rate_limit("objects", limit=60, window_seconds=60))])


class ObjectOut(ResponseModel):
    """Only these fields are ever sent out."""

    slug: str
    name: str
    object_type: str
    ra_deg: float | None
    dec_deg: float | None
    magnitude: float | None
    constellation: str | None
    source: str | None


@router.get("", response_model=list[ObjectOut])
async def search_objects(
    session: SessionDep,
    q: Annotated[str, Query(min_length=2, max_length=50, pattern=r"^[A-Za-z0-9 .'-]+$")],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
):
    return await object_repo.search(session, q, limit)


@router.get("/{slug}", response_model=ObjectOut)
async def get_object(
    session: SessionDep,
    slug: Annotated[str, Path(max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")],
):
    found = await object_repo.get_by_slug(session, slug)
    if found is None:
        raise NotFoundError("Object not found.")
    return found
