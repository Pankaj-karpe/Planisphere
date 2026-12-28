import json

import pytest_asyncio

from app.agent.tool_registry import run_tool
from app.agent.tools.base import ToolContext
from app.config import get_settings
from app.db.session import create_engine, create_session_factory


@pytest_asyncio.fixture()
async def ctx():
    engine = create_engine(get_settings())
    yield ToolContext(create_session_factory(engine), None, None)  # type: ignore[arg-type]
    await engine.dispose()


async def test_concept_lookup_has_prerequisites_and_trust(ctx):
    out = await run_tool(ctx, "graph_lookup", {"action": "concept", "slug": "binary-systems"})
    data = json.loads(out.content)
    assert not out.is_error
    assert "gravity" in [p["slug"] for p in data["prerequisites"]]
    assert data["trust"] in {"reviewed", "ai_written", "no_page"}
    assert all(s["url"].startswith("https://") for s in data["sources"])


async def test_path_ends_at_the_target(ctx):
    out = await run_tool(ctx, "graph_lookup", {"action": "path", "slug": "gw170817"})
    steps = json.loads(out.content)["steps"]
    assert steps[-1]["slug"] == "gw170817"
    assert steps[0]["slug"] in {"light-and-spectra", "gravity", "binary-systems"}


async def test_unknown_concept_is_a_tool_error(ctx):
    out = await run_tool(ctx, "graph_lookup", {"action": "concept", "slug": "does-not-exist"})
    assert out.is_error


async def test_search_stories_returns_snippets_and_sources(ctx):
    out = await run_tool(ctx, "search_stories", {"query": "gravity", "limit": 2})
    data = json.loads(out.content)
    assert not out.is_error and data["found"] is True
    assert len(data["results"]) <= 2
    assert all("snippet" in r and "sources" in r for r in data["results"])
