"""
Shared Pydantic building blocks.

  RequestModel  : for data coming IN. Unknown fields are REJECTED (so a client
                  can't sneak in {"role": "admin"}), and whitespace is trimmed.
  ResponseModel : for data going OUT. Can be built straight from ORM objects.
                  Never put password hashes in a response model.
"""

from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field

from app.core.labels import Label

T = TypeVar("T")


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ResponseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PageParams(RequestModel):
    """Pagination with hard caps, so nobody can ask for a million rows at once."""

    limit: int = Field(default=50, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=100_000)


class Page(ResponseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class Labeled(ResponseModel, Generic[T]):
    """A value plus its honesty label, e.g. Labeled[int](value=6, label="approximate")."""

    value: T
    label: Label


class MessageResponse(ResponseModel):
    message: str
