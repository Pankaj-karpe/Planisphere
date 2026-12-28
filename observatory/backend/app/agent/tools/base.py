"""Shared tool types."""

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.cache import Cache


@dataclass(frozen=True)
class ToolContext:
    session_factory: async_sessionmaker[AsyncSession]
    cache: Cache
    location: tuple[float, float] | None  # the user's saved place, already validated


class ToolInputError(Exception):
    """A problem the model can fix itself. The message is written by us, so it is safe to show."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_model: type[BaseModel]
    handler: Callable[[ToolContext, Any], Awaitable[dict[str, Any]]]
    describe: Callable[[Any], str]  # human sentence for the trace
    source: str  # where the data comes from, for the trace
    cache_ttl: int | None = None

    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.input_model.model_json_schema(),
            },
        }


@dataclass(frozen=True)
class ToolContext:
    session_factory: async_sessionmaker[AsyncSession]
    cache: Cache
    location: tuple[float, float] | None  # the user's saved place, already validated
    user_id: uuid.UUID | None = None  # the verified signed-in user (never from the model)
