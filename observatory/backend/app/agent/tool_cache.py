"""Caches tool results in Redis (JSON only) keyed by tool name + a hash of its arguments."""

import hashlib
import json
from collections.abc import Awaitable, Callable
from typing import Any

from app.core.cache import Cache, build_key


async def cached_tool_call(
    cache: Cache,
    tool_name: str,
    args: dict[str, Any],
    ttl_seconds: int,
    producer: Callable[[], Awaitable[dict[str, Any]]],
) -> tuple[dict[str, Any], bool]:
    digest = hashlib.sha256(json.dumps(args, sort_keys=True, default=str).encode()).hexdigest()
    key = build_key("tool", tool_name, digest[:32])
    hit = await cache.get_json(key)
    if isinstance(hit, dict):
        return hit, True
    result = await producer()  # errors propagate and are never cached
    await cache.set_json(key, result, ttl_seconds)
    return result, False
