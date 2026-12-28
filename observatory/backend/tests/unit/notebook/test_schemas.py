from datetime import UTC, datetime, timedelta

import pytest
from pydantic import ValidationError

from app.schemas.log import EquipmentIn, LogCreate

GOOD = {
    "object_name": "Jupiter",
    "object_slug": "jupiter",
    "observed_at": "2026-12-20T20:00:00+00:00",
    "lat": 18.5204,
    "lon": 73.8567,
}


def test_good_entry_is_cleaned_and_rounded():
    e = LogCreate.model_validate({**GOOD, "object_name": "  Jup\x00iter \n", "notes": "a\x07b "})
    assert e.object_name == "Jup iter" and e.notes == "ab"
    assert (e.lat, e.lon) == (18.52, 73.86)


@pytest.mark.parametrize(
    "bad",
    [
        {"observed_at": "2026-12-20T20:00:00"},  # no timezone
        {"observed_at": "1999-01-01T00:00:00+00:00"},
        {"observed_at": (datetime.now(UTC) + timedelta(days=2)).isoformat()},  # future
        {"lat": 91},
        {"lon": float("nan")},
        {"seeing": 6},
        {"object_slug": "Bad Slug"},
        {"object_name": "   "},
        {"notes": "x" * 2001},
        {"admin": True},
        {"equipment_id": 0},
    ],
)
def test_bad_entries_are_rejected(bad):
    with pytest.raises(ValidationError):
        LogCreate.model_validate({**GOOD, **bad})


def test_equipment_validation():
    assert EquipmentIn(name=" 8 inch Dob ", kind="telescope", aperture_mm=200).name == "8 inch Dob"
    for bad in ({"kind": "laser"}, {"aperture_mm": 0}, {"name": ""}):
        with pytest.raises(ValidationError):
            EquipmentIn.model_validate({"name": "x", "kind": "telescope", **bad})
