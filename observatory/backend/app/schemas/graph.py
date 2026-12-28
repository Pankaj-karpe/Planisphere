"""Shapes for the graph map, learning paths, progress, search and the scale tool."""

from typing import Literal

from app.core.labels import Label
from app.schemas.common import RequestModel, ResponseModel


class NodeOut(ResponseModel):
    slug: str
    title: str
    kind: str
    summary: str
    level: int
    status: str
    arc_order: int | None


class EdgeOut(ResponseModel):
    from_slug: str
    to_slug: str
    type: str


class GraphOut(ResponseModel):
    nodes: list[NodeOut]
    edges: list[EdgeOut]


class PathStep(ResponseModel):
    slug: str
    title: str
    level: int
    summary: str


class PathOut(ResponseModel):
    target: str | None
    steps: list[PathStep]


class ProgressOut(ResponseModel):
    completed: list[str]
    unlocked: list[str]  # not done yet, and every prerequisite is done
    total: int


class ProgressUpdate(RequestModel):
    status: Literal["seen", "completed"]


class SearchHit(ResponseModel):
    slug: str
    title: str
    summary: str


class ScaleItemOut(ResponseModel):
    slug: str
    name: str
    diameter_km: float
    times_earth: float
    approximate: bool
    label: Label | None
    note: str | None


class ScaleOut(ResponseModel):
    items: list[ScaleItemOut]
    note: str
