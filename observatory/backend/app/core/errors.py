"""
Custom errors + handlers.

Golden rule: NEVER show internal details to the client. No stack traces, file
paths, SQL, or library messages. Those help attackers. Details go to the
server log; the client gets a short, generic message + a request ID that you
can search for in the logs.

Every error response has the same shape:
  {"error": {"code": "...", "message": "...", "request_id": "..."}}
"""

import logging
from http import HTTPStatus
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import request_id_ctx

log = logging.getLogger(__name__)


# ---------- Errors your own code raises ----------
class AppError(Exception):
    """Base class. Messages must be written by YOU, never copied from user input."""

    status_code: int = 500
    code: str = "internal_error"
    default_message: str = "Something went wrong."

    def __init__(self, message: str | None = None, *, headers: dict[str, str] | None = None):
        self.message = message or self.default_message
        self.headers = headers
        super().__init__(self.message)


class BadRequestError(AppError):
    status_code, code, default_message = 400, "bad_request", "The request was not valid."


class UnauthorizedError(AppError):
    status_code, code, default_message = 401, "unauthorized", "Authentication is required."

    def __init__(self, message: str | None = None):
        super().__init__(message, headers={"WWW-Authenticate": "Bearer"})


class ForbiddenError(AppError):
    status_code, code, default_message = 403, "forbidden", "You don't have access to this."


class NotFoundError(AppError):
    status_code, code, default_message = 404, "not_found", "Not found."


class ConflictError(AppError):
    status_code, code, default_message = 409, "conflict", "This conflicts with existing data."


class ValidationFailedError(AppError):
    status_code, code, default_message = 422, "validation_error", "Some values are not valid."


class RateLimitedError(AppError):
    status_code, code, default_message = 429, "rate_limited", "Too many requests. Slow down."

    def __init__(self, retry_after_seconds: int = 60):
        super().__init__(headers={"Retry-After": str(retry_after_seconds)})


class QuotaExceededError(AppError):
    status_code, code = 429, "quota_exceeded"
    default_message = "Daily assistant limit reached. Try again tomorrow."


class UpstreamError(AppError):
    """An outside data source (Open-Meteo, CelesTrak...) failed."""

    status_code, code = 502, "upstream_error"
    default_message = "A data source we depend on is not responding."


class ServiceUnavailableError(AppError):
    status_code, code = 503, "service_unavailable"
    default_message = "Service temporarily unavailable."


# ---------- Response builder ----------
def _error_response(
    status_code: int,
    code: str,
    message: str,
    *,
    details: list[dict[str, str]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    error: dict[str, Any] = {"code": code, "message": message, "request_id": request_id_ctx.get()}
    if details:
        error["details"] = details
    return JSONResponse(status_code=status_code, content={"error": error}, headers=headers)


# ---------- Handlers ----------
async def _handle_app_error(request: Request, exc: AppError) -> JSONResponse:
    if exc.status_code >= 500:
        log.error("app_error", exc_info=exc, extra={"error_code": exc.code})
    return _error_response(exc.status_code, exc.code, exc.message, headers=exc.headers)


async def _handle_http_exception(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    # Use the standard status phrase, NOT exc.detail (which could contain internals).
    try:
        message = HTTPStatus(exc.status_code).phrase
    except ValueError:
        message = "Error"
    return _error_response(exc.status_code, f"http_{exc.status_code}", message, headers=exc.headers)


async def _handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    # FastAPI's default response echoes back the offending INPUT, which can
    # reflect attacker-controlled data. We return only field name + message.
    details: list[dict[str, str]] = []
    for err in exc.errors()[:10]:  # cap the list size
        loc = [str(part) for part in err.get("loc", ())]
        details.append(
            {
                "in": loc[0] if loc else "request",
                "field": ".".join(loc[1:]),
                "message": str(err.get("msg", "Invalid value"))[:200],
            }
        )
    return _error_response(422, "validation_error", "Some values are not valid.", details=details)


async def _handle_unexpected(request: Request, exc: Exception) -> JSONResponse:
    log.error("unhandled_exception", exc_info=exc)  # full detail stays server-side
    return _error_response(500, "internal_error", "Something went wrong.")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _handle_app_error)
    app.add_exception_handler(StarletteHTTPException, _handle_http_exception)
    app.add_exception_handler(RequestValidationError, _handle_validation_error)
    app.add_exception_handler(Exception, _handle_unexpected)
