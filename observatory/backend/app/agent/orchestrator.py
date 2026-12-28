"""
The assistant loop (OpenAI-compatible API, works with Gemini's endpoint):

   ask model -> (model may request tools) -> run them -> give results back -> repeat

Safety limits: at most 4 rounds, 3 tool calls per round, a 90 s overall deadline,
and usage is recorded after EVERY model call. Failure details go to the log; the
user only sees a short generic message.
"""

import json
import logging
import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from app.agent.system_prompt import build_system_prompt
from app.agent.tool_registry import TOOLS, preview, run_tool
from app.agent.tools.base import ToolContext
from app.agent.trace import tool_end_payload, tool_start_payload
from app.core.units import utc_now

log = logging.getLogger(__name__)

MAX_ROUNDS = 4
MAX_CALLS_PER_ROUND = 3
DEADLINE_SECONDS = 90
MAX_ARGS_CHARS = 8000


@dataclass(frozen=True)
class AgentEvent:
    name: str  # text | tool_start | tool_end | done | error
    data: dict[str, Any]


def _error(code: str, message: str) -> AgentEvent:
    return AgentEvent("error", {"code": code, "message": message})


async def _record(recorder: Callable[[int, int], Awaitable[None]], tin: int, tout: int) -> None:
    try:
        await recorder(tin, tout)
    except Exception:
        log.warning("usage_record_failed", exc_info=True)  # never break the answer for this


def _parse_args(raw: str) -> dict[str, Any] | None:
    """Model-written JSON is untrusted: cap its size, require an object."""
    if len(raw) > MAX_ARGS_CHARS:
        return None
    try:
        value = json.loads(raw) if raw.strip() else {}
    except ValueError:
        return None
    return value if isinstance(value, dict) else None


async def run_agent(
    *,
    client: Any,
    model: str,
    max_tokens: int,
    ctx: ToolContext,
    messages: list[dict[str, str]],
    usage_recorder: Callable[[int, int], Awaitable[None]],
    tool_sink: list[str] | None = None,
) -> AsyncIterator[AgentEvent]:
    system = build_system_prompt(today=utc_now().date().isoformat(), location=ctx.location)
    tools = [t.definition() for t in TOOLS.values()]
    convo: list[dict[str, Any]] = [dict(m) for m in messages]
    total_in = total_out = 0
    deadline = time.monotonic() + DEADLINE_SECONDS

    try:
        for _ in range(MAX_ROUNDS):
            if time.monotonic() > deadline:
                yield _error("timeout", "That took too long. Please try again.")
                return

            full = [{"role": "system", "content": system}, *convo]
            stream = await client.chat.completions.create(
                model=model,
                max_tokens=max_tokens,
                messages=full,
                tools=tools,
                stream=True,
                stream_options={"include_usage": True},
            )

            text_parts: list[str] = []
            calls: dict[int, dict[str, str]] = {}
            finish: str | None = None
            tin = tout = 0
            async for chunk in stream:
                usage = getattr(chunk, "usage", None)
                if usage is not None:
                    tin = int(getattr(usage, "prompt_tokens", 0) or 0)
                    tout = int(getattr(usage, "completion_tokens", 0) or 0)
                if not chunk.choices:
                    continue
                choice = chunk.choices[0]
                delta = choice.delta
                if getattr(delta, "content", None):
                    text_parts.append(delta.content)
                    yield AgentEvent("text", {"delta": delta.content})
                for tc in getattr(delta, "tool_calls", None) or []:
                    index = tc.index if tc.index is not None else len(calls)
                    slot = calls.setdefault(index, {"id": "", "name": "", "args": ""})
                    if tc.id:
                        slot["id"] = tc.id
                    fn = getattr(tc, "function", None)
                    if fn is not None:
                        slot["name"] += fn.name or ""
                        slot["args"] += fn.arguments or ""
                if choice.finish_reason:
                    finish = choice.finish_reason

            text = "".join(text_parts)
            if tin == 0 and tout == 0:  # some providers omit usage: estimate (~4 chars/token)
                tin = len(json.dumps(full, default=str)) // 4
                tout = (len(text) + sum(len(c["args"]) for c in calls.values())) // 4
            total_in += tin
            total_out += tout
            await _record(usage_recorder, tin, tout)

            if not calls:
                yield AgentEvent(
                    "done",
                    {
                        "truncated": finish == "length",
                        "usage": {"input_tokens": total_in, "output_tokens": total_out},
                    },
                )
                return

            ordered = [calls[i] for i in sorted(calls)]
            for call in ordered:
                if not call["id"]:  # some providers leave the id empty
                    call["id"] = f"call_{uuid.uuid4().hex[:12]}"
            convo.append(
                {
                    "role": "assistant",
                    "content": text or None,
                    "tool_calls": [
                        {
                            "id": c["id"],
                            "type": "function",
                            "function": {
                                "name": c["name"],
                                "arguments": c["args"][:MAX_ARGS_CHARS],
                            },
                        }
                        for c in ordered
                    ],
                }
            )
            for number, call in enumerate(ordered, start=1):
                if number > MAX_CALLS_PER_ROUND:
                    convo.append(
                        {
                            "role": "tool",
                            "tool_call_id": call["id"],
                            "content": '{"error":"Too many tool calls in one step."}',
                        }
                    )
                    continue
                args = _parse_args(call["args"])
                if args is None:
                    convo.append(
                        {
                            "role": "tool",
                            "tool_call_id": call["id"],
                            "content": '{"error":"Invalid tool arguments."}',
                        }
                    )
                    continue
                summary, source = preview(call["name"], args)
                yield AgentEvent(
                    "tool_start", tool_start_payload(call["id"], call["name"], summary)
                )
                outcome = await run_tool(ctx, call["name"], args)
                if tool_sink is not None and not outcome.is_error:
                    tool_sink.append(outcome.content)
                yield AgentEvent(
                    "tool_end",
                    tool_end_payload(
                        call["id"],
                        call["name"],
                        ok=not outcome.is_error,
                        cached=outcome.cached,
                        duration_ms=outcome.duration_ms,
                        source=outcome.source or source,
                    ),
                )
                convo.append(
                    {"role": "tool", "tool_call_id": call["id"], "content": outcome.content}
                )

        yield _error("too_many_steps", "I couldn't finish that. Try a simpler question.")
    except Exception:
        log.exception("agent_failed")
        yield _error("upstream_error", "The assistant is unavailable right now.")
