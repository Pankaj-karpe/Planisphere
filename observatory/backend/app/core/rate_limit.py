"""
Rate limits. Counters live in Redis and expire by themselves.

  * We use the real connection IP. We never read X-Forwarded-For ourselves,
    because anyone can fake it. Behind nginx, run uvicorn with
    --proxy-headers --forwarded-allow-ips=<nginx address>.
  * Identities are hashed, so raw IPs and emails never sit in Redis.
  * fail_closed=True: if Redis is down, REFUSE the request. Use it for login
    and the paid assistant, where "no limit" would be dangerous.
"""

import hashlib
from collections.abc import Awaitable, Callable

from fastapi import Request

from app.core.cache import Cache, build_key
from app.core.errors import RateLimitedError, ServiceUnavailableError


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()[:16]


async def enforce_limit(
    cache: Cache,
    name: str,
    identity: str,
    limit: int,
    window_seconds: int,
    *,
    fail_closed: bool = False,
) -> None:
    count = await cache.increment(build_key("rate", name, _hash(identity)), window_seconds)
    if count is None:  # Redis is down
        if fail_closed:
            raise ServiceUnavailableError()
        return
    if count > limit:
        raise RateLimitedError(retry_after_seconds=window_seconds)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def rate_limit(
    name: str, limit: int, window_seconds: int, *, fail_closed: bool = False
) -> Callable[..., Awaitable[None]]:
    """Per-IP limit, used as: dependencies=[Depends(rate_limit('x', 30, 60))]."""

    async def check(request: Request) -> None:
        await enforce_limit(
            request.app.state.cache,
            name,
            client_ip(request),
            limit,
            window_seconds,
            fail_closed=fail_closed,
        )

    return check
