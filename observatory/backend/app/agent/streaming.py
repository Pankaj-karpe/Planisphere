"""Server-Sent Events formatting. JSON escapes newlines, so data can't break the framing."""

import json

_EVENTS = frozenset({"text", "tool_start", "tool_end", "done", "error"})


def format_sse(event: str, data: dict) -> str:
    if event not in _EVENTS:  # event names come from our code, never from users
        raise ValueError("Unknown SSE event")
    payload = json.dumps(data, separators=(",", ":"), ensure_ascii=True)
    return f"event: {event}\ndata: {payload}\n\n"
