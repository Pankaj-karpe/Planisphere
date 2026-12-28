"""What the stories API returns."""

from datetime import datetime

from app.core.labels import Label
from app.schemas.common import ResponseModel


class ConceptRef(ResponseModel):
    slug: str
    title: str


class StoryOut(ResponseModel):
    slug: str
    title: str
    summary: str
    known: list[str]
    speculated: list[str]
    source_kind: str
    source_name: str
    source_url: str
    original_title: str
    published_at: datetime
    labels: list[Label]
    preprint: bool  # True for arXiv: not peer reviewed
    concepts: list[ConceptRef]
    objects: list[str]


class StoryListOut(ResponseModel):
    items: list[StoryOut]
    total: int
    limit: int
    offset: int
