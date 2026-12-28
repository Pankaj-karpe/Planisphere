"""
Redis cache wrapper.

Design choices:
  * JSON ONLY, never pickle. Unpickling untrusted data = remote code
    execution, so if anyone ever wrote to Redis, pickle would be a backdoor.
  * Fail OPEN: if Redis is down, reads return "miss" and writes are skipped.
    The app gets slower but doesn't crash.
  * Every entry needs a TTL (max 7 days), so memory can't grow forever.
  * Keys are built from validated parts, so user input can't smuggle in odd
    characters or collide with other keys.
"""

import asyncio
import hashlib
import json
import logging
import re
from typing import Any

from redis.asyncio import Redis
from redis.exceptions import RedisError

log = logging.getLogger(__name__)

_SAFE_PART = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

MAX_TTL_SECONDS = 7 * 24 * 3600
MAX_VALUE_BYTES = 512 * 1024
_CACHE_ERRORS = (RedisError, OSError, TimeoutError)


def build_key(namespace: str, *parts: object, version: str = "v1") -> str:
    """
    build_key("tonight", 18.5, 73.9, "2026-12-21") -> "obs:v1:tonight:18.5:73.9:2026-12-21"

    * Bump `version` when the shape of cached data changes (avoids stale reads).
    * Parts that aren't plain safe text are replaced by a hash.
    """
    if not _SAFE_PART.match(namespace):
        raise ValueError("Invalid cache namespace")  # developer mistake, not user input
    cleaned: list[str] = []
    for part in parts:
        text = str(part)
        cleaned.append(
            text if _SAFE_PART.match(text) else hashlib.sha256(text.encode()).hexdigest()[:16]
        )
    return ":".join(["obs", version, namespace, *cleaned])


class Cache:
    def __init__(self) -> None:
        self._client: Redis | None = None

    async def connect(self, url: str) -> None:
        # Short timeouts: a hung Redis must not hang every request.
        # (Connection is lazy, so the app still starts if Redis is down.)
        self._client = Redis.from_url(
            url,
            decode_responses=True,
            socket_connect_timeout=2,
            socket_timeout=2,
            health_check_interval=30,
        )

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def increment(self, key: str, ttl_seconds: int) -> int | None:
        """Add 1 to a counter that deletes itself after ttl. None if Redis is down."""
        if self._client is None:
            return None
        try:
            # A transaction, so the counter can never be left without an expiry.
            pipe = self._client.pipeline(transaction=True)
            pipe.set(key, 0, ex=ttl_seconds, nx=True)  # create only if missing
            pipe.incr(key)
            results = await pipe.execute()
        except _CACHE_ERRORS as exc:
            log.warning("cache_increment_failed", extra={"error_type": type(exc).__name__})
            return None
        return int(results[1])

    async def ping(self) -> bool:
        if self._client is None:
            return False
        try:
            return bool(await asyncio.wait_for(self._client.ping(), timeout=2))
        except _CACHE_ERRORS:
            return False

    async def get_json(self, key: str) -> Any | None:
        if self._client is None:
            return None
        try:
            raw = await self._client.get(key)
        except _CACHE_ERRORS as exc:
            log.warning("cache_read_failed", extra={"error_type": type(exc).__name__})
            return None
        if raw is None:
            return None
        try:
            return json.loads(raw)
        except ValueError:
            log.warning("cache_corrupt_entry", extra={"cache_key": key})
            return None

    async def set_json(self, key: str, value: Any, ttl_seconds: int) -> bool:
        if self._client is None:
            return False
        if not 0 < ttl_seconds <= MAX_TTL_SECONDS:
            raise ValueError("ttl_seconds must be between 1 and 7 days")
        try:
            raw = json.dumps(value, separators=(",", ":"), allow_nan=False)
        except (TypeError, ValueError):
            log.warning("cache_value_not_serializable", extra={"cache_key": key})
            return False
        if len(raw.encode()) > MAX_VALUE_BYTES:
            log.warning("cache_value_too_large", extra={"cache_key": key})
            return False
        try:
            await self._client.set(key, raw, ex=ttl_seconds)
        except _CACHE_ERRORS as exc:
            log.warning("cache_write_failed", extra={"error_type": type(exc).__name__})
            return False
        return True

    async def set_if_absent(self, key: str, ttl_seconds: int) -> bool | None:
        """Atomic 'take the lock'. True = got it, False = someone has it, None = Redis down."""
        if self._client is None:
            return None
        try:
            return bool(await self._client.set(key, "1", ex=ttl_seconds, nx=True))
        except _CACHE_ERRORS as exc:
            log.warning("cache_lock_failed", extra={"error_type": type(exc).__name__})
            return None

    async def delete(self, key: str) -> None:
        if self._client is None:
            return
        try:
            await self._client.delete(key)
        except _CACHE_ERRORS as exc:
            log.warning("cache_delete_failed", extra={"error_type": type(exc).__name__})
