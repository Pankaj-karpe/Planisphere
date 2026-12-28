"""
Prometheus metrics for the API.

Why a separate port: if /metrics lived on the public API port, anyone could read traffic
patterns and internals. A second port that the ingress never routes is the simplest fix.

Why "route template" labels: a label like route="/api/v1/graph/concepts/{slug}" has a handful
of values. A label with the real path ("/concepts/gravity", "/concepts/pulsar", ...) has
unlimited values, and every new value costs Prometheus memory forever ("cardinality explosion",
and an easy way for an attacker to crash your monitoring). Unknown routes become "unmatched".
"""

import logging
import time

from prometheus_client import Counter, Gauge, Histogram, start_http_server
from starlette.types import ASGIApp, Message, Receive, Scope, Send

log = logging.getLogger(__name__)

# Only these HTTP methods become label values; anything exotic is "OTHER" (again: cardinality).
_METHODS = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"})

HTTP_REQUESTS = Counter(
    "observatory_http_requests_total",
    "HTTP requests handled, by method, route template and status code.",
    ["method", "route", "status"],
)
HTTP_LATENCY = Histogram(
    "observatory_http_request_duration_seconds",
    "Time to produce a response, in seconds.",
    ["method", "route"],
    # Buckets chosen around the SLO: most calls finish under 250 ms; the AI chat is slower.
    buckets=(0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0, 60.0),
)
HTTP_IN_FLIGHT = Gauge("observatory_http_requests_in_flight", "Requests being processed right now.")

# Health checks run every few seconds; counting them would drown the real traffic.
_SKIP_PREFIX = "/api/v1/health"


def route_template(scope: Scope) -> str:
    """The route pattern (e.g. '/api/v1/stories/{slug}'), or 'unmatched' if there is none."""
    path = getattr(scope.get("route"), "path", None)
    return path if isinstance(path, str) and len(path) <= 120 else "unmatched"


class MetricsMiddleware:
    """Pure ASGI middleware (faster than BaseHTTPMiddleware and safe with streaming/SSE)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or str(scope.get("path", "")).startswith(_SKIP_PREFIX):
            await self.app(scope, receive, send)
            return

        method = scope.get("method", "")
        method = method if method in _METHODS else "OTHER"
        status = 500  # what we report if the app crashes before sending a response
        started = time.perf_counter()
        HTTP_IN_FLIGHT.inc()

        async def send_wrapper(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = int(message["status"])
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            HTTP_IN_FLIGHT.dec()
            # The route is only known AFTER the app has run (the router fills it in).
            route = route_template(scope)
            HTTP_REQUESTS.labels(method, route, str(status)).inc()
            HTTP_LATENCY.labels(method, route).observe(time.perf_counter() - started)


_started = False


def start_metrics_server(host: str, port: int) -> bool:
    """Starts the metrics HTTP server once per process. Returns False if it could not start."""
    global _started  # noqa: PLW0603
    if _started:
        return True
    try:
        start_http_server(port, addr=host)
    except OSError as exc:  # port busy: the API must still work without metrics
        log.warning("metrics_server_failed", extra={"error_type": type(exc).__name__})
        return False
    _started = True
    log.info("metrics_server_started", extra={"port": port})
    return True
