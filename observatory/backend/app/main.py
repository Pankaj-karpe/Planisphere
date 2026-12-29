"""
The app factory: builds the FastAPI app and wires everything together.
Run with:  uvicorn app.main:app
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from openai import AsyncOpenAI
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.router import api_router
from app.config import Settings, get_settings
from app.core.cache import Cache
from app.core.errors import register_error_handlers
from app.core.logging import setup_logging
from app.core.metrics import MetricsMiddleware, start_metrics_server
from app.core.middleware import (
    BodySizeLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)
from app.core.tracing import setup_tracing
from app.db.session import create_engine, create_session_factory

log = logging.getLogger(__name__)


@asynccontextmanager
# When FastAPI app starts up, it needs a live connection to Redis before it can
# cache anything. When you stop or restart the container, it needs to cleanly
# hang up that connection instead of leaving half-dead sockets behind.

async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Runs once at startup (before `yield`) and once at shutdown (after)."""
    settings: Settings = app.state.settings

    # Skipped in tests so many app instances do not fight over one port.
    if settings.metrics_enabled and settings.app_env != "test":
        start_metrics_server(settings.metrics_host, settings.metrics_port)

    cache = Cache()
    await cache.connect(settings.redis_url.get_secret_value())
    app.state.cache = cache

    # Creating the engine doesn't connect yet, so the app still boots if the
    # database is briefly down. /health/ready will report it.
    engine = create_engine(settings)
    app.state.engine = engine
    app.state.session_factory = create_session_factory(engine)

    api_key = settings.llm_api_key.get_secret_value() if settings.llm_api_key else ""
    app.state.llm = (
        AsyncOpenAI(
            api_key=api_key,
            base_url=str(settings.llm_base_url).rstrip("/"),
            timeout=45.0,
            max_retries=1,
        )
        if api_key
        else None
    )

    log.info("startup_complete", extra={"app_env": settings.app_env})
    try:
        yield
    finally:
        if app.state.llm is not None:
            await app.state.llm.close()
        await cache.close()
        await engine.dispose()
        log.info("shutdown_complete")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    setup_logging(settings.log_level, json_logs=settings.is_production)

    app = FastAPI(
        title="Observatory API",
        version="0.1.0",
        lifespan=lifespan,
        # In production, hide the interactive docs and OpenAPI schema: they hand
        # attackers a full map of your endpoints. Dev keeps them (the frontend
        # generates its TypeScript types from /openapi.json)
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )
    app.state.settings = settings

    # ---- Middleware ----
    # Starlette wraps in REVERSE: the LAST one added is the OUTERMOST layer.
    # A request flows: TrustedHost -> RequestContext -> SecurityHeaders
    #                  -> CORS -> BodySizeLimit -> your route.
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.max_request_body_bytes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,  # explicit list, never "*"
        allow_credentials=False,  # we'll use Authorization headers, not cookies
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
        max_age=600,
    )
    app.add_middleware(
        SecurityHeadersMiddleware,
        strict_csp=settings.is_production,
        hsts=settings.is_production,
    )
    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_host_list)
    app.add_middleware(MetricsMiddleware)
    register_error_handlers(app)
    app.include_router(api_router)

    setup_tracing(app)
    return app


app = create_app()
