from datetime import UTC, date, datetime

import pytest

from app.services.sky.ephemeris import EPHEMERIS_PATH
from app.services.sky.meteor_showers import is_active
from app.services.sky.timeline import build_tonight

# CI has no ephemeris file, so these calculations are skipped there.
needs_data = pytest.mark.skipif(not EPHEMERIS_PATH.is_file(), reason="no ephemeris")


def test_shower_across_new_year():
    assert is_active(date(2027, 1, 3), (12, 28), (1, 12))
    assert not is_active(date(2027, 2, 1), (12, 28), (1, 12))


@needs_data
def test_pune_december_night():
    result = build_tonight(18.5, 73.9, date(2026, 12, 21), [], [])
    # Sunset in Pune is around 18:00 IST, which is about 12:30 UTC.
    assert datetime(2026, 12, 21, 12, 15, tzinfo=UTC) < result.sunset
    assert result.sunset < datetime(2026, 12, 21, 12, 50, tzinfo=UTC)
    assert result.dark_window.kind == "astronomical"
    assert 0.7 < result.moon.illumination <= 1.0  # a few days before full Moon


@needs_data
def test_polar_summer_has_no_darkness():
    result = build_tonight(69.7, 19.0, date(2026, 6, 21), [], [])
    assert result.sunset is None
    assert result.dark_window is None
    assert result.deep_sky == []
