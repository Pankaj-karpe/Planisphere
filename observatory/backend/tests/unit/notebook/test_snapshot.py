from datetime import UTC, datetime

import pytest

from app.services.notebook.conditions_snapshot import compute_snapshot, sky_state
from app.services.sky.ephemeris import EPHEMERIS_PATH

needs_data = pytest.mark.skipif(not EPHEMERIS_PATH.is_file(), reason="no ephemeris")


def test_sky_state_thresholds():
    assert sky_state(10) == "daylight" and sky_state(-10) == "twilight" and sky_state(-30) == "dark"


@needs_data
def test_full_moon_night_in_pune():
    # 24 Dec 2026, 01:30 local time at Pune: full Moon, fully dark sky, Orion up.
    snap = compute_snapshot(
        18.5, 73.9, datetime(2026, 12, 24, 20, 0, tzinfo=UTC), fixed=(83.82, -5.39)
    )
    assert snap["moon_illumination"] > 0.95
    assert snap["sky"] == "dark"
    assert -90 <= snap["target_altitude_deg"] <= 90
    assert 0 <= snap["target_moon_separation_deg"] <= 180


@needs_data
def test_planet_and_daylight():
    day = compute_snapshot(18.5, 73.9, datetime(2026, 12, 24, 6, 0, tzinfo=UTC), body_key="moon")
    assert day["sky"] == "daylight" and "target_moon_separation_deg" not in day
