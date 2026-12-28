"""Small, safe payloads describing each tool call, for the visible 'how I know this' trace."""


def tool_start_payload(call_id: str, name: str, summary: str) -> dict:
    return {"id": call_id[:64], "name": name[:64], "summary": summary[:200]}


def tool_end_payload(
    call_id: str, name: str, *, ok: bool, cached: bool, duration_ms: int, source: str
) -> dict:
    return {
        "id": call_id[:64],
        "name": name[:64],
        "ok": ok,
        "cached": cached,
        "duration_ms": duration_ms,
        "source": source[:80],
    }
