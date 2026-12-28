"""Notebook request and response shapes. Free text is cleaned of control characters."""

import re
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from pydantic import Field, field_validator

from app.core.units import utc_now
from app.schemas.common import RequestModel, ResponseModel

SLUG = r"^[a-z0-9]+(-[a-z0-9]+)*$"
_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
EquipmentKind = Literal["naked_eye", "binoculars", "telescope"]


def _one_line(value: str) -> str:
    return " ".join(_CTRL.sub(" ", value).split())


class EquipmentIn(RequestModel):
    name: str = Field(min_length=1, max_length=80)
    kind: EquipmentKind
    aperture_mm: int | None = Field(default=None, ge=1, le=5000)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = _one_line(v)
        if not v:
            raise ValueError("Name is required.")
        return v


class EquipmentOut(ResponseModel):
    id: int
    name: str
    kind: str
    aperture_mm: int | None


class EquipmentBrief(ResponseModel):
    id: int
    name: str
    kind: str


class LogCreate(RequestModel):
    object_name: str = Field(min_length=1, max_length=120)
    object_slug: str | None = Field(default=None, max_length=80, pattern=SLUG)
    observed_at: datetime
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lon: float = Field(ge=-180, le=180, allow_inf_nan=False)
    equipment_id: int | None = Field(default=None, ge=1, le=2_147_483_647)
    seeing: int | None = Field(default=None, ge=1, le=5)
    notes: str = Field(default="", max_length=2000)

    @field_validator("object_name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = _one_line(v)
        if not v:
            raise ValueError("Object name is required.")
        return v

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: str) -> str:
        return _CTRL.sub("", v).strip()

    @field_validator("observed_at")
    @classmethod
    def _when(cls, v: datetime) -> datetime:
        if v.tzinfo is None:
            raise ValueError("The time must include a timezone.")
        v = v.astimezone(UTC)
        if v.year < 2000 or v > utc_now() + timedelta(minutes=5):
            raise ValueError("The time must be between 2000 and now.")
        return v

    @field_validator("lat", "lon")
    @classmethod
    def _round(cls, v: float) -> float:
        return round(v, 2) + 0.0  # about 1 km, and never -0.0


class LogUpdate(RequestModel):
    """PUT replaces these three fields. Everything else is fixed once logged."""

    notes: str = Field(default="", max_length=2000)
    seeing: int | None = Field(default=None, ge=1, le=5)
    equipment_id: int | None = Field(default=None, ge=1, le=2_147_483_647)

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: str) -> str:
        return _CTRL.sub("", v).strip()


class LogOut(ResponseModel):
    id: int
    object_name: str
    object_slug: str | None
    observed_at: datetime
    lat: float
    lon: float
    equipment: EquipmentBrief | None
    seeing: int | None
    notes: str
    conditions: dict[str, Any]
    created_at: datetime


class LogList(ResponseModel):
    items: list[LogOut]
    total: int
    limit: int
    offset: int


class TopObject(ResponseModel):
    name: str
    count: int


class SuggestionOut(ResponseModel):
    id: str
    title: str
    reason: str
    link: str
    concept_slug: str | None


class ProfileOut(ResponseModel):
    total: int
    distinct_objects: int
    days_observed: int
    last_observed_at: datetime | None
    by_equipment: dict[str, int]
    by_kind: dict[str, int]
    top_objects: list[TopObject]
    activity: dict[str, int]
    suggestions: list[SuggestionOut]
