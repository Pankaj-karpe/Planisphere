import json

import pytest

from app.agent.tool_registry import TOOLS, run_tool
from app.agent.tools.base import ToolContext
from app.agent.tools.search_stories import make_snippet

CTX = ToolContext(session_factory=None, cache=None, location=None)  # type: ignore[arg-type]


def test_both_tools_are_registered_with_function_schemas():
    for name in ("graph_lookup", "search_stories"):
        definition = TOOLS[name].definition()
        assert definition["type"] == "function"
        assert definition["function"]["name"] == name


async def test_scale_needs_no_database():
    out = await run_tool(CTX, "graph_lookup", {"action": "scale"})
    assert not out.is_error
    items = json.loads(out.content)["items"]
    vy = next(i for i in items if i["name"] == "VY Canis Majoris")
    assert vy["approximate"] is True


@pytest.mark.parametrize(
    ("tool", "args"),
    [
        ("graph_lookup", {"action": "delete"}),
        ("graph_lookup", {"action": "concept", "slug": "Bad Slug"}),
        ("graph_lookup", {"action": "concept", "slug": "x" * 81}),
        ("graph_lookup", {"action": "search", "query": "x'; DROP TABLE concepts;--"}),
        ("graph_lookup", {"action": "scale", "admin": True}),
        ("search_stories", {"query": "a"}),
        ("search_stories", {"query": "pulsar", "limit": 99}),
        ("search_stories", {"query": "pulsar", "extra": 1}),
        ("search_stories", "not a dict"),
    ],
)
async def test_bad_arguments_are_rejected(tool, args):
    assert (await run_tool(CTX, tool, args)).is_error


async def test_missing_slug_and_query_give_helpful_errors():
    out = await run_tool(CTX, "graph_lookup", {"action": "concept"})
    assert out.is_error and "slug" in json.loads(out.content)["error"]
    out = await run_tool(CTX, "graph_lookup", {"action": "search"})
    assert out.is_error and "query" in json.loads(out.content)["error"]


def test_snippet_windows_around_the_match():
    text = "word " * 50 + "pulsar" + " tail" * 50
    snippet = make_snippet(text, "PULSAR", width=60)
    assert "pulsar" in snippet
    assert snippet.startswith("…") and snippet.endswith("…")
    assert len(snippet) < 90
    assert make_snippet(None, "x") == ""
    assert make_snippet("short text", "zzz") == "short text"
