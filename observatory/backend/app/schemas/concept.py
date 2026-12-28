"""What the API returns for one concept page."""

from datetime import datetime
from typing import Literal

from app.core.labels import Label
from app.schemas.common import ResponseModel


class SourceOut(ResponseModel):
    title: str
    publisher: str
    url: str


class ConceptLink(ResponseModel):
    slug: str
    title: str


class RelatedOut(ResponseModel):
    slug: str
    title: str
    relation: str  # produces | orbits | stage_of
    direction: Literal["out", "in"]  # out: this concept -> other, in: other -> this concept


class ConceptOut(ResponseModel):
    slug: str
    title: str
    kind: str
    summary: str
    body_md: str  # Markdown TEXT. The frontend must never render it as raw HTML.
    level: int
    status: str
    arc_order: int | None
    has_content: bool
    labels: list[Label]
    reviewed_at: datetime | None
    object_slug: str | None
    sources: list[SourceOut]
    prerequisites: list[ConceptLink]
    unlocks: list[ConceptLink]
    related: list[RelatedOut]
