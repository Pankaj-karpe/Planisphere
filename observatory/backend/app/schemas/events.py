"""Shape of the events calendar."""

from datetime import datetime
from typing import Literal

from app.core.labels import Label
from app.schemas.common import ResponseModel


class EventVisibility(ResponseModel):
    visible: bool
    best_time: datetime | None
    altitude_deg: float | None
    equipment: Literal["naked_eye", "binoculars", "telescope"]
    note: str


class SkyEvent(ResponseModel):
    id: str
    kind: str
    importance: Literal["major", "regular"]
    title: str
    description: str
    start: datetime
    body: str | None
    visibility: EventVisibility | None  # None = depends on where you are (e.g. solar eclipses)
    label: Label = Label.APPROXIMATE


class EventsResponse(ResponseModel):
    lat: float
    lon: float
    from_: datetime
    to: datetime
    events: list[SkyEvent]
