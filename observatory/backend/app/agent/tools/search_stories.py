"""
Tool: search the written explainers with source citations. Read-only.

Daily Wonder stories (news) do not exist until Section 13, so for now this searches the
concept explainers. When the stories table arrives, add it here and keep the same result shape.
"""

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.agent.tools.base import Tool, ToolContext
from app.agent.tools.graph_lookup import QUERY_PATTERN
from app.repositories import concept_repo, story_repo  # local import keeps the module light


class SearchStoriesInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str = Field(pattern=QUERY_PATTERN, description="Words to look for, e.g. 'neutron star'.")
    limit: int = Field(default=3, ge=1, le=5, description="How many results (1 to 5).")


def make_snippet(text: str | None, query: str, width: int = 160) -> str:
    """A short plain-text window around the first match (or the start of the text)."""
    flat = " ".join((text or "").split())
    if not flat:
        return ""
    i = flat.lower().find(query.lower())
    if i < 0:
        return flat[:width]
    start = max(0, i - width // 2)
    end = min(len(flat), i + len(query) + width // 2)
    return ("…" if start > 0 else "") + flat[start:end] + ("…" if end < len(flat) else "")


async def _handle(ctx: ToolContext, args: SearchStoriesInput) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    async with ctx.session_factory() as session:
        for c in await concept_repo.search_content(session, args.query, args.limit):
            body = (c.body_md or "").strip()
            sources = await concept_repo.sources_for(session, c.id)
            results.append(
                {
                    "slug": c.slug,
                    "title": c.title,
                    "summary": c.summary,
                    "snippet": make_snippet(body or c.summary, args.query),
                    "trust": ("reviewed" if c.status == "reviewed" else "ai_written")
                    if body
                    else "no_page",
                    "sources": [
                        {"title": s.title, "publisher": s.publisher, "url": s.url}
                        for s in sources[:3]
                    ],
                }
            )
        for st in await story_repo.search(session, args.query, args.limit):
            results.append(
                {
                    "kind": "story",
                    "slug": st.slug,
                    "title": st.title,
                    "summary": st.summary,
                    "snippet": make_snippet(st.summary, args.query),
                    "trust": "ai_written",
                    "sources": [
                        {
                            "title": st.original_title,
                            "publisher": st.source_name,
                            "url": st.source_url,
                        }
                    ],
                }
            )
    return {
        "found": bool(results),
        "results": results,
        "note": (
            "These are concept explainers. 'ai_written' means unreviewed. "
            "Stories are AI rewrites of NASA, ESA and arXiv items (arXiv items are preprints). Cite the source link."  # noqa: E501
        ),
    }


SEARCH_STORIES = Tool(
    name="search_stories",
    description=(
        "Searches the app's written explainers (titles, summaries and full text) and returns "
        "short snippets with their sources and a trust level. Use it to ground an explanation "
        "in the app's own content and to cite where it came from."
    ),
    input_model=SearchStoriesInput,
    handler=_handle,
    describe=lambda args: f"Searching the explainers for '{args.query}'",
    source="Rabbit Hole explainers and their cited sources",
)
