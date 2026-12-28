"""
Tool: look things up in the Rabbit Hole concept graph. Read-only.

Safety: the model's arguments are validated (strict schema, slug and query patterns),
there is no write path, and results are capped. It is only reachable through the signed-in,
rate-limited /agent/chat route, with at most 3 tool calls per step.
"""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.agent.tools.base import Tool, ToolContext, ToolInputError
from app.core.errors import NotFoundError
from app.services.graph import graph_service
from app.services.graph.scale_tools import scale_comparison
from app.services.search.retrieval import search_concepts

SLUG_PATTERN = r"^[a-z0-9]+(-[a-z0-9]+)*$"
QUERY_PATTERN = r"^[A-Za-z0-9 .'-]{2,50}$"
_EXCERPT_CHARS = 1000


class GraphLookupInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["concept", "path", "search", "scale"] = Field(
        description=(
            "concept: one concept page (needs slug). path: the learning path to a concept "
            "(needs slug). search: find concepts by words (needs query). "
            "scale: sizes of Earth, Jupiter, the Sun and VY Canis Majoris."
        )
    )
    slug: str | None = Field(
        default=None,
        max_length=80,
        pattern=SLUG_PATTERN,
        description="Concept slug such as 'black-hole' or 'gw170817'.",
    )
    query: str | None = Field(
        default=None, pattern=QUERY_PATTERN, description="Search words, e.g. 'pulsar'."
    )


def _trust(status: str, has_page: bool) -> str:
    if not has_page:
        return "no_page"
    return "reviewed" if status == "reviewed" else "ai_written"


async def _handle(ctx: ToolContext, args: GraphLookupInput) -> dict[str, Any]:
    if args.action == "scale":
        data = scale_comparison()
        return {
            "items": [
                {
                    "name": i.name,
                    "diameter_km": i.diameter_km,
                    "times_earth": i.times_earth,
                    "approximate": i.approximate,
                    "note": i.note,
                }
                for i in data.items
            ],
            "note": data.note,
        }

    if args.action == "search":
        if not args.query:
            raise ToolInputError("Provide a query of 2 to 50 letters or numbers.")
        async with ctx.session_factory() as session:
            hits = await search_concepts(session, args.query, 8)
        return {
            "found": bool(hits),
            "concepts": [{"slug": h.slug, "title": h.title, "summary": h.summary} for h in hits],
        }

    if not args.slug:
        raise ToolInputError("Provide the concept slug, for example 'black-hole'.")
    try:
        async with ctx.session_factory() as session:
            if args.action == "path":
                path = await graph_service.learning_path(session, args.slug)
                return {
                    "target": args.slug,
                    "steps": [{"slug": s.slug, "title": s.title} for s in path.steps[:60]],
                    "note": "Prerequisites come first; the target is last.",
                }
            c = await graph_service.get_concepts(session, args.slug)
    except NotFoundError as exc:
        raise ToolInputError("No concept has that slug. Use action 'search' to find it.") from exc

    body = (c.body_md or "").strip()
    return {
        "slug": c.slug,
        "title": c.title,
        "kind": c.kind,
        "level": c.level,
        "summary": c.summary,
        "trust": _trust(c.status, bool(body)),
        "excerpt": body[:_EXCERPT_CHARS],
        "prerequisites": [{"slug": p.slug, "title": p.title} for p in c.prerequisites],
        "unlocks": [{"slug": u.slug, "title": u.title} for u in c.unlocks],
        "related": [
            {"slug": r.slug, "title": r.title, "relation": r.relation, "direction": r.direction}
            for r in c.related
        ],
        "sources": [{"title": s.title, "publisher": s.publisher, "url": s.url} for s in c.sources],
    }


def _describe(args: GraphLookupInput) -> str:
    if args.action == "scale":
        return "Comparing the sizes of Earth, the Sun and VY Canis Majoris"
    if args.action == "search":
        return f"Searching the concept map for '{args.query}'"
    if args.action == "path":
        return f"Building the learning path to '{args.slug}'"
    return f"Reading the concept page '{args.slug}'"


GRAPH_LOOKUP = Tool(
    name="graph_lookup",
    description=(
        "Looks up astronomy concepts in the Rabbit Hole learning map: a concept's summary, "
        "prerequisites, what it unlocks, related ideas and sources; the learning path to a "
        "concept; a search by words; or the scale comparison. Results include a trust field: "
        "'reviewed' means a person checked it, 'ai_written' means it is unreviewed."
    ),
    input_model=GraphLookupInput,
    handler=_handle,
    describe=_describe,
    source="Rabbit Hole concept graph",
)
