"""Data for the "how big is it" comparison tool. Static, so no database."""

from dataclasses import dataclass

from app.core.labels import Label
from app.schemas.graph import ScaleItemOut, ScaleOut

EARTH_KM = 12_742.0
SUN_KM = 1_391_400.0


@dataclass(frozen=True)
class _Item:
    slug: str
    name: str
    diameter_km: float
    approximate: bool = False
    note: str | None = None


_ITEMS = (
    _Item("earth", "Earth", EARTH_KM),
    _Item("jupiter", "Jupiter", 139_820.0),
    _Item("sun", "Sun", SUN_KM),
    _Item(
        "vy-canis-majoris",
        "VY Canis Majoris",
        1_420 * SUN_KM,
        approximate=True,
        note="Red hypergiant. Size estimates vary a lot "
        "(about 1,400 solar radii); treat as approximate.",
    ),
)


def scale_comparison() -> ScaleOut:
    items = [
        ScaleItemOut(
            slug=i.slug,
            name=i.name,
            diameter_km=i.diameter_km,
            times_earth=round(i.diameter_km / EARTH_KM, 1),
            approximate=i.approximate,
            label=Label.APPROXIMATE if i.approximate else None,
            note=i.note,
        )
        for i in _ITEMS
    ]
    return ScaleOut(items=items, note="Diameters in kilometres. Stars are not perfect spheres.")
