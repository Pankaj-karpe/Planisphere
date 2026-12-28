"""
Logging setup.

Security/privacy points:
  * Production logs are JSON (one object per line). JSON escapes newlines, so
    an attacker can't forge fake log lines ("log injection").
  * Every log line carries the request ID, so you can trace one request.
  * `safe_for_log` neutralises control characters in untrusted text.
  * Noisy HTTP libraries are silenced because they log full URLs, and later our
    URLs will contain users' coordinates (personal data).
"""

import json
import logging
import sys
from contextvars import ContextVar
from datetime import UTC, datetime

# Holds the current request's ID. A ContextVar is safe with async code:
# each request sees its own value.
request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")

# Attributes every LogRecord has already; anything else is an "extra" field.
_RESERVED = set(logging.makeLogRecord({}).__dict__) | {"message", "asctime", "request_id"}


def safe_for_log(value: str, max_length: int = 200) -> str:
    # Escape newlines/control characters and cap length. Use on client input.
    return value.encode("unicode_escape").decode("ascii")[:max_length]


class RequestIdFilter(logging.Filter):
    """Stamps the current request ID onto every log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_ctx.get()
        return True


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "time": datetime.fromtimestamp(record.created, tz=UTC).isoformat(
                timespec="milliseconds"
            ),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", "-"),
        }
        # Include anything passed via logger.info("x", extra={...}).
        for key, value in record.__dict__.items():
            if key not in _RESERVED and not key.startswith("_"):
                payload[key] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
            return json.dumps(payload, default=str, ensure_ascii=True)


def setup_logging(level: str, json_logs: bool) -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.addFilter(RequestIdFilter())
    if json_logs:
        handler.setFormatter(JsonFormatter())
    else:
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)-7s [%(request_id)s] %(name)s: %(message)s")
        )

    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(level)

    # Route uvicorn's own logs through our handler; we log requests ourselves.
    for name in ("uvicorn", "uvicorn.error"):
        logging.getLogger(name).handlers.clear()
        logging.getLogger(name).propagate = True
    logging.getLogger("uvicorn.access").disabled = True

    # These log full request URLs at INFO level. Keep them quiet.
    for name in ("httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)
