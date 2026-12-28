import json

from app.agent.tool_registry import run_tool
from app.agent.tools.base import ToolContext

CTX = ToolContext(session_factory=None, cache=None, location=None)  # type: ignore[arg-type]


async def test_unknown_tool():
    outcome = await run_tool(CTX, "delete_everything", {})
    assert outcome.is_error


async def test_extra_and_bad_arguments_rejected():
    assert (await run_tool(CTX, "get_sky", {"lat": 999, "lon": 0})).is_error
    assert (await run_tool(CTX, "get_sky", {"lat": 1, "lon": 1, "admin": True})).is_error
    assert (await run_tool(CTX, "get_object", {"query": "x'; DROP TABLE objects;--"})).is_error
    assert (await run_tool(CTX, "get_sky", "not a dict")).is_error


async def test_get_sky_without_location_asks_for_one():
    outcome = await run_tool(CTX, "get_sky", {})
    assert outcome.is_error
    assert "location" in json.loads(outcome.content)["error"]
