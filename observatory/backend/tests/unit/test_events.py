from datetime import UTC, datetime

import pytest

from app.services.sky.ephemeris import EPHEMERIS_PATH
from app.services.sky.events_calendar import build_events

needs_data = pytest.mark.skipif(not EPHEMERIS_PATH.is_file(), reason="no ephemeris")


@needs_data
def test_events_cover_the_big_categories():
    start = datetime(2026, 12, 20, tzinfo=UTC)
    events = build_events(18.5, 73.9, start, 120, [])
    kinds = {e["kind"] for e in events}
    assert {"moon_phase", "season"} <= kinds
    assert events == sorted(events, key=lambda e: e["start"])
    full = [e for e in events if e["title"] == "Full Moon"]
    assert any(e["start"].month == 12 and 23 <= e["start"].day <= 25 for e in full)
    assert any(e["kind"] == "opposition" and "Mars" in e["title"] for e in events)


@needs_data
def test_every_event_is_inside_the_window_and_has_a_valid_importance():
    start = datetime(2026, 12, 20, tzinfo=UTC)
    for e in build_events(18.5, 73.9, start, 60, []):
        assert e["start"] >= start
        assert e["importance"] in {"major", "regular"}
