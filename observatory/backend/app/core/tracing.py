"""
OpenTelemetry tracing, deliberately thin: only the FastAPI layer is traced, which gives one
trace per request (including POST /agent/chat). It is OFF unless OTEL_EXPORTER_OTLP_ENDPOINT
is set, so local runs and tests pay nothing.

Why traces when we have metrics and logs? Metrics say "chat is slow", logs say "what happened",
a trace says "WHERE the 6 seconds went" (database, tool call, LLM call).
"""

import logging
import os

log = logging.getLogger(__name__)


def setup_tracing(app) -> bool:  # noqa: ANN001
    endpoint = os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT", "")
    if not endpoint.startswith(("http://", "https://")):
        return False
    try:
        from opentelemetry import trace
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor
    except ImportError:  # packages not installed: the API must still start
        log.warning("tracing_packages_missing")
        return False 
    
    provider = TracerProvider(
        resource=Resource.create({"service.name": os.environ.get("OTEL_SERVICE_NAME", "observatory-api")})
    )
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=f"{endpoint.rstrip('/')}/v1/traces")))
    trace.set_tracer_provider(provider)
    # Health checks and metrics would create thousands of useless traces.
    FastAPIInstrumentor.instrument_app(app, excluded_urls="/api/v1/health.*")
    log.info("tracing_enabled")
    return True