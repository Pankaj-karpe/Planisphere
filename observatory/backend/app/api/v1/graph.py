"""
Rabbit Hole endpoints.

Public (read-only):  GET /graph, /graph/arc, /graph/concepts/{slug}, /graph/paths/{slug},
                     /graph/search, /graph/scale
Signed-in:           GET /graph/progress, PUT|DELETE /graph/progress/{slug}
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query

from app.core.rate_limit import rate_limit
from app.core.security import CurrentUserDep
from app.dependencies import SessionDep
from app.schemas.concept import ConceptOut
from app.schemas.graph import (
    GraphOut,
    PathOut,
    ProgressOut,
    ProgressUpdate,
    ScaleOut,
    SearchHit,
)
from app.services.graph import graph_service
from app.services.graph.scale_tools import scale_comparison
from app.services.search.retrieval import search_concepts

router = APIRouter(dependencies=[Depends(rate_limit("graph", 120, 60))])

SlugPath = Annotated[str, Path(max_length=80, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")]


@router.get("", response_model=GraphOut)
async def graph(session: SessionDep) -> GraphOut:
    return await graph_service.get_graph(session)


@router.get("/arc", response_model=PathOut)
async def arc(session: SessionDep) -> PathOut:
    return await graph_service.main_arc(session)


@router.get("/search", response_model=list[SearchHit])
async def search(
    session: SessionDep,
    q: Annotated[str, Query(min_length=2, max_length=50, pattern=r"^[A-Za-z0-9 .'-]+$")],
    limit: Annotated[int, Query(ge=1, le=30)] = 10,
) -> list[SearchHit]:
    return await search_concepts(session, q, limit)


@router.get("/scale", response_model=ScaleOut)
async def scale() -> ScaleOut:
    return scale_comparison()


@router.get("/concepts/{slug}", response_model=ConceptOut)
async def concept(slug: SlugPath, session: SessionDep) -> ConceptOut:
    return await graph_service.get_concepts(session, slug)


@router.get("/paths/{slug}", response_model=PathOut)
async def path(slug: SlugPath, session: SessionDep) -> PathOut:
    return await graph_service.learning_path(session, slug)


@router.get("/progress", response_model=ProgressOut)
async def my_progress(session: SessionDep, user: CurrentUserDep) -> ProgressOut:
    return await graph_service.progress_state(session, user.id)


@router.put("/progress/{slug}", response_model=ProgressOut)
async def update_progress(
    slug: SlugPath, body: ProgressUpdate, session: SessionDep, user: CurrentUserDep
) -> ProgressOut:
    return await graph_service.set_progress(session, user.id, slug, body.status)


@router.delete("/progress/{slug}", response_model=ProgressOut)
async def reset_progress(slug: SlugPath, session: SessionDep, user: CurrentUserDep) -> ProgressOut:
    return await graph_service.clear_progress(session, user.id, slug)
