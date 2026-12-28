"""
Three small "pure ASGI" middlewares (they wrap every request):

  1. RequestContextMiddleware : request ID + safe one-line request log
  2. SecurityHeadersMiddleware: adds browser-protection headers
  3. BodySizeLimitMiddleware  : rejects oversized request bodies

Pure ASGI (not BaseHTTPMiddleware) because it's faster and avoids known
problems with streaming and background tasks.
"""

import logging
import re
import time
import uuid

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging import request_id_ctx, safe_for_log

log = logging.getLogger("app.request")

# We only accept a client-supplied request ID if it looks harmless;
# otherwise we generate our own. (Stops log-injection via this header.)
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")


# ---------------------------------------------------------------------------
class RequestContextMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming = Headers(scope=scope).get("x-request-id", "")
        request_id = incoming if _REQUEST_ID_RE.match(incoming) else uuid.uuid4().hex
        token = request_id_ctx.set(request_id)
        started = time.perf_counter()
        status_code = 500  # if the app crashes before responding

        async def send_wrapper(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                MutableHeaders(scope=message)["X-Request-ID"] = request_id
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            duration_ms = round((time.perf_counter() - started) * 1000)
            method = scope.get("method", "?")
            # scope["path"] has NO query string: coordinates never reach logs.
            path = safe_for_log(scope.get("path", ""))
            # Health checks run every few seconds; keep them out of INFO logs.
            level = logging.DEBUG if path.startswith("/api/v1/health") else logging.INFO
            log.log(
                level,
                "%s %s -> %s (%d ms)",
                method,
                path,
                status_code,
                duration_ms,
                extra={
                    "http_method": method,
                    "http_path": path,
                    "http_status": status_code,
                    "duration_ms": duration_ms,
                },
            )
            request_id_ctx.reset(token)


# ---------------------------------------------------------------------------
class SecurityHeadersMiddleware:
    """
    Adds protective headers to every response.
    (These are for the API. The frontend's nginx sets its own in Section 6.)
    """

    def __init__(self, app: ASGIApp, *, strict_csp: bool, hsts: bool) -> None:
        self.app = app
        self.headers: dict[str, str] = {
            "X-Content-Type-Options": "nosniff",  # browser must not guess file types
            "X-Frame-Options": "DENY",  # nobody may embed the API in an iframe
            "Referrer-Policy": "no-referrer",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Cross-Origin-Opener-Policy": "same-origin",
            # Don't let browsers/proxies store API responses unless a route
            # explicitly sets its own Cache-Control.
            "Cache-Control": "no-store",
        }
        if strict_csp:
            # An API serves JSON, never pages. Lock it down completely.
            # (Off in development because Swagger UI at /docs needs scripts.)
            self.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        if hsts:
            # "Only ever use https for this site." Production only, since
            # sending it over plain http (local dev) is meaningless.
            self.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in self.headers.items():
                    headers.setdefault(name, value)  # a route may override
                if "server" in headers:
                    del headers["server"]  # don't advertise our software
            await send(message)

        await self.app(scope, receive, send_wrapper)


# ---------------------------------------------------------------------------
class _BodyTooLarge(Exception):
    pass


class BodySizeLimitMiddleware:
    """
    Rejects huge request bodies. Two layers:
      1. Content-Length header says it's too big -> reject immediately.
      2. Header missing or lying (chunked upload) -> count bytes as they
         stream in and stop once the limit is crossed.
    """

    def __init__(self, app: ASGIApp, *, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def _reject(
        self, scope: Scope, receive: Receive, send: Send, status: int, code: str, msg: str
    ) -> None:
        body = {"error": {"code": code, "message": msg, "request_id": request_id_ctx.get()}}
        await JSONResponse(body, status_code=status)(scope, receive, send)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        declared = Headers(scope=scope).get("content-length")
        if declared is not None:
            if not (declared.isascii() and declared.isdigit()):
                await self._reject(
                    scope, receive, send, 400, "bad_request", "Invalid Content-Length."
                )
                return
            if int(declared) > self.max_bytes:
                await self._reject(
                    scope, receive, send, 413, "payload_too_large", "Request body too large."
                )
                return

        received = 0
        response_started = False

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise _BodyTooLarge
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLarge:
            if response_started:
                raise
            await self._reject(
                scope, receive, send, 413, "payload_too_large", "Request body too large."
            )
