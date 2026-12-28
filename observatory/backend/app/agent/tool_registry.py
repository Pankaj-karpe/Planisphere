"""
Runs tools safely. The model's tool input is untrusted text: it is validated
with Pydantic first, runs under a time limit, and the result is size-capped.
Failures become short error results the model can read; details only go to logs.
"""

import asyncio
import json
import logging
import time
from dataclasses import dataclass
from typing import Any

from pydantic import ValidationError

from app.agent.tool_cache import cached_tool_call
from app.agent.tools.base import Tool, ToolContext, ToolInputError
from app.agent.tools.get_object import GET_OBJECT
from app.agent.tools.get_sky import GET_SKY
from app.agent.tools.graph_lookup import GRAPH_LOOKUP
from app.agent.tools.read_log import READ_LOG
from app.agent.tools.search_stories import SEARCH_STORIES

log = logging.getLogger(__name__)

TOOLS: dict[str, Tool] = {
    t.name: t for t in (GET_SKY, GET_OBJECT, GRAPH_LOOKUP, SEARCH_STORIES, READ_LOG)
}
TOOL_TIMEOUT_SECONDS = 20
MAX_RESULT_CHARS = 8000


@dataclass(frozen=True)
class ToolOutcome:
    content: str
    is_error: bool
    cached: bool
    duration_ms: int
    source: str


def preview(name: str, raw_input: Any) -> tuple[str, str]:
    """(human summary, data source) for the trace, before the tool runs."""
    tool = TOOLS.get(name)
    if tool is None:
        return "Unknown tool requested", "none"
    try:
        return tool.describe(tool.input_model.model_validate(raw_input)), tool.source
    except ValidationError:
        return f"{tool.name} (invalid arguments)", tool.source


def _fail(message: str, started: float, source: str = "none") -> ToolOutcome:
    ms = round((time.monotonic() - started) * 1000)
    return ToolOutcome(json.dumps({"error": message}), True, False, ms, source)


async def run_tool(ctx: ToolContext, name: str, raw_input: Any) -> ToolOutcome:
    started = time.monotonic()
    tool = TOOLS.get(name)
    if tool is None:
        return _fail("Unknown tool.", started)
    try:
        args = tool.input_model.model_validate(raw_input)
    except ValidationError:
        return _fail("Invalid tool arguments.", started, tool.source)

    try:
        async with asyncio.timeout(TOOL_TIMEOUT_SECONDS):
            if tool.cache_ttl:
                result, cached = await cached_tool_call(
                    ctx.cache,
                    tool.name,
                    args.model_dump(),
                    tool.cache_ttl,
                    lambda: tool.handler(ctx, args),
                )
            else:
                result, cached = await tool.handler(ctx, args), False
    except ToolInputError as exc:
        return _fail(exc.message, started, tool.source)
    except TimeoutError:
        return _fail("The tool timed out.", started, tool.source)
    except Exception:
        log.exception("tool_failed", extra={"tool": tool.name})
        return _fail("The tool is unavailable right now.", started, tool.source)

    content = json.dumps(result, separators=(",", ":"), ensure_ascii=True)
    if len(content) > MAX_RESULT_CHARS:
        return _fail("The result was too large.", started, tool.source)
    ms = round((time.monotonic() - started) * 1000)
    return ToolOutcome(content, False, cached, ms, tool.source)
