"""Graph logic that touches the database. The pure graph math is in prerequisites.py."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ConflictError, NotFoundError
from app.core.labels import Label
from app.repositories import concept_repo, progress_repo
from app.schemas.concept import ConceptLink, ConceptOut, RelatedOut, SourceOut
from app.schemas.graph import EdgeOut, GraphOut, NodeOut, PathOut, PathStep, ProgressOut
from app.services.graph.learning_paths import path_to
from app.services.graph.prerequisites import unlocked_ids

_NO_ORDER = 9999


def _requires(edges) -> list[tuple[int, int]]:
    return [(e.from_id, e.to_id) for e in edges if e.edge_type == "requires"]


def _rank(concepts) -> dict[int, int]:
    return {c.id: (c.arc_order if c.arc_order is not None else _NO_ORDER) for c in concepts}


async def get_graph(session: AsyncSession) -> GraphOut:
    concepts = await concept_repo.list_concepts(session)
    edges = await concept_repo.list_edges(session)
    slug_of = {c.id: c.slug for c in concepts}
    return GraphOut(
        nodes=[NodeOut.model_validate(c) for c in concepts],
        edges=[
            EdgeOut(from_slug=slug_of[e.from_id], to_slug=slug_of[e.to_id], type=e.edge_type)
            for e in edges
            if e.from_id in slug_of and e.to_id in slug_of
        ],
    )


# get_concepts kisi topic ka poora detail page data tayyar karta hai—uske slug se concept, sources aur connected edges nikaal kar ek hi query mein neighbours ke naam laata hai, phir edges ko prerequisites, unlocks aur related mein baantta hai, REVIEWED/AI_WRITTEN badge lagata hai, aur sorted ConceptOut payload return karta hai; bas body_md ke None hone par crash  # noqa: E501
async def get_concepts(session: AsyncSession, slug: str) -> ConceptOut:
    concept = await concept_repo.get_by_slug(session, slug)
    if concept is None:
        raise NotFoundError("Concept not Found.")
    sources = await concept_repo.sources_for(session, concept.id)
    edges = await concept_repo.edges_touching(session, concept.id)
    other_ids = {e.to_id if e.from_id == concept.id else e.from_id for e in edges}
    names = await concept_repo.titles_by_ids(session, other_ids)

    prerequisites: list[ConceptLink] = []
    unlocks: list[ConceptLink] = []
    related: list[RelatedOut] = []
    for e in edges:
        outgoing = e.from_id == concept.id
        other = e.to_id if outgoing else e.from_id
        if other not in names:
            continue
        other_slug, other_title = names[other]
        if e.edge_type == "requires":
            link = ConceptLink(slug=other_slug, title=other_title)
            (prerequisites if outgoing else unlocks).append(link)
        else:
            related.append(
                RelatedOut(
                    slug=other_slug,
                    title=other_title,
                    relation=e.edge_type,
                    direction="out" if outgoing else "in",
                )
            )
    labels: list[Label] = []
    if concept.status == "reviewed":
        labels.append(Label.REVIEWED)
    elif concept.ai_drafted:
        labels.append(Label.AI_WRITTEN)

    return ConceptOut(
        slug=concept.slug,
        title=concept.title,
        kind=concept.kind,
        summary=concept.summary,
        body_md=concept.body_md,
        level=concept.level,
        status=concept.status,
        arc_order=concept.arc_order,
        has_content=bool((concept.body_md or "").strip()),
        labels=labels,
        reviewed_at=concept.reviewed_at,
        object_slug=await concept_repo.object_slug(session, concept.object_id),
        sources=[SourceOut.model_validate(s) for s in sources],
        prerequisites=sorted(prerequisites, key=lambda x: x.title),
        unlocks=sorted(unlocks, key=lambda x: x.title),
        related=sorted(related, key=lambda x: (x.relation, x.title)),
    )


async def learning_path(session: AsyncSession, slug: str) -> PathOut:
    concepts = await concept_repo.list_concepts(session)
    target = next((c for c in concepts if c.slug == slug), None)
    if target is None:
        raise NotFoundError("Concept not found.")
    edges = await concept_repo.list_edges(session)
    by_id = {c.id: c for c in concepts}
    ids = path_to(target.id, _requires(edges), _rank(concepts))
    return PathOut(
        target=slug, steps=[PathStep.model_validate(by_id[i]) for i in ids if i in by_id]
    )


async def main_arc(session: AsyncSession) -> PathOut:
    concepts = await concept_repo.list_concepts(session)
    arc = sorted((c for c in concepts if c.arc_order is not None), key=lambda c: c.arc_order)
    return PathOut(target=None, steps=[PathStep.model_validate(c) for c in arc])


async def progress_state(session: AsyncSession, user_id: uuid.UUID) -> ProgressOut:
    concepts = await concept_repo.list_concepts(session)
    edges = await concept_repo.list_edges(session)
    slug_of = {c.id: c.slug for c in concepts}
    done = await progress_repo.completed_ids(session, user_id)
    open_now = unlocked_ids(slug_of, done, _requires(edges))
    order = [c.slug for c in concepts]
    return ProgressOut(
        completed=[s for s in order if s in {slug_of[i] for i in done if i in slug_of}],
        unlocked=[slug_of[i] for i in (c.id for c in concepts) if i in open_now],
        total=len(concepts),
    )


async def set_progress(
    session: AsyncSession, user_id: uuid.UUID, slug: str, status: str
) -> ProgressOut:
    concept_id = await concept_repo.id_by_slug(session, slug)
    if concept_id is None:
        raise NotFoundError("Concept not found.")
    if status == "completed":
        needed = await concept_repo.prerequisite_ids(session, concept_id)
        done = await progress_repo.completed_ids(session, user_id)
        if not needed <= done:
            raise ConflictError("Finish the prerequisites first.")
        await progress_repo.mark_completed(session, user_id, concept_id)
    else:
        await progress_repo.mark_seen(session, user_id, concept_id)
    return await progress_state(session, user_id)


async def clear_progress(session: AsyncSession, user_id: uuid.UUID, slug: str) -> ProgressOut:
    concept_id = await concept_repo.id_by_slug(session, slug)
    if concept_id is None:
        raise NotFoundError("Concept not found.")
    await progress_repo.clear(session, user_id, concept_id)
    return await progress_state(session, user_id)
