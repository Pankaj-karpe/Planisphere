"""The exact shape of what /sky/tonight returns. All times are UTC."""

from datetime import date, datetime
from typing import Literal

from app.core.labels import Label
from app.schemas.common import ResponseModel

Equipment = Literal["naked_eye", "binoculars", "telescope"]


class Location(ResponseModel):
    lat: float
    lon: float


class Window(ResponseModel):
    start: datetime
    end: datetime
    kind: Literal["astronomical", "nautical", "civil"]  # how dark it gets


class MoonInfo(ResponseModel):
    phase_name: str
    illumination: float  # 0 = new, 1 = full
    rise: datetime | None
    set: datetime | None


class SkyTarget(ResponseModel):
    slug: str
    name: str
    kind: Literal["planet", "deep_sky"]
    best_time: datetime
    altitude_deg: float  # height above horizon at best time
    azimuth_deg: float  # 0 = north, 90 = east
    magnitude: float | None  # smaller number = brighter
    equipment: Equipment
    equipment_label: Label = Label.APPROXIMATE
    moon_interference: bool
    ra_deg: float | None = None
    dec_deg: float | None = None


class ShowerInfo(ResponseModel):
    slug: str
    name: str
    best_time: datetime
    radiant_altitude_deg: float
    estimated_per_hour: int | None
    label: Label = Label.APPROXIMATE


class TimelineItem(ResponseModel):
    time: datetime
    type: str
    title: str


class TonightResponse(ResponseModel):
    date: date
    location: Location
    sunset: datetime | None
    sunrise: datetime | None
    dark_window: Window | None  # None = it never gets dark (polar summer)
    moon: MoonInfo
    planets: list[SkyTarget]
    deep_sky: list[SkyTarget]
    meteor_showers: list[ShowerInfo]
    timeline: list[TimelineItem]
