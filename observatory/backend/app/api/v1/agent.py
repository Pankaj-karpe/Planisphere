"""
POST /api/v1/agent/chat   -> streams Server-Sent Events
GET  /api/v1/agent/usage  -> today's token budget

Order of protection: IP limit -> login -> per-user limit -> daily budget ->
one chat at a time (Redis lock) -> stream. The lock is always released.
"""

from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from app.agent import budget
from app.agent.orchestrator import run_agent
from app.agent.streaming import format_sse
from app.agent.tools.base import ToolContext
from app.core.cache import build_key
from app.core.errors import RateLimitedError, ServiceUnavailableError
from app.core.rate_limit import enforce_limit, rate_limit
from app.core.security import CurrentUserDep
from app.core.units import utc_now
from app.dependencies import CacheDep, SettingsDep
from app.schemas.agent import ChatRequest
from app.schemas.user import UsageOut

router = APIRouter(dependencies=[Depends(rate_limit("agent-ip", 30, 60, fail_closed=True))])

LOCK_SECONDS = 120


@router.get("/usage", response_model=UsageOut)
async def usage(request: Request, user: CurrentUserDep, settings: SettingsDep) -> UsageOut:
    used = await budget.used_today(request.app.state.session_factory, user.id)
    limit = settings.agent_daily_token_limit
    return UsageOut(
        day=utc_now().date(),
        used_tokens=used,
        limit_tokens=limit,
        remaining_tokens=max(0, limit - used),
    )


@router.post("/chat")
async def chat(
    request: Request,
    body: ChatRequest,
    user: CurrentUserDep,
    cache: CacheDep,
    settings: SettingsDep,
) -> StreamingResponse:
    client = request.app.state.llm
    if client is None:
        raise ServiceUnavailableError("The assistant is not configured.")
    factory = request.app.state.session_factory

    await enforce_limit(cache, "agent-user", str(user.id), 10, 60, fail_closed=True)
    await budget.ensure_within_budget(factory, user.id, settings.agent_daily_token_limit)

    lock_key = build_key("agent-lock", str(user.id))
    got_lock = await cache.set_if_absent(lock_key, LOCK_SECONDS)
    if got_lock is None:
        raise ServiceUnavailableError()
    if not got_lock:
        raise RateLimitedError(retry_after_seconds=5)  # a previous chat is still running

    ctx = ToolContext(
        user_id=user.id,
        session_factory=factory,
        cache=cache,
        location=(body.location.lat, body.location.lon) if body.location else None,
    )
    history = [{"role": m.role, "content": m.content} for m in body.messages]

    async def record(tokens_in: int, tokens_out: int) -> None:
        await budget.record_usage(factory, user.id, tokens_in, tokens_out)

    async def stream() -> AsyncIterator[str]:
        try:
            async for event in run_agent(
                client=client,
                model=settings.llm_model,
                max_tokens=settings.agent_max_output_tokens,
                ctx=ctx,
                messages=history,
                usage_recorder=record,
            ):
                yield format_sse(event.name, event.data)
        finally:
            await cache.delete(lock_key)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
