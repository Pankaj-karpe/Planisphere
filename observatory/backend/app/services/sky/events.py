"""
Time helpers. We check altitudes every 5 minutes and estimate the exact moment
something crosses the horizon. Accurate to about a minute or two.
"""

from datetime import UTC, date, datetime, time, timedelta

STEP = timedelta(minutes=5)


def night_samples(day: date, lon: float) -> list[datetime]:
    """
    From local solar noon on `day` to the next noon, so one whole night is
    inside. The Earth turns 15 degrees per hour, so longitude gives the offset.
    """
    start = datetime.combine(day, time(12), tzinfo=UTC) - timedelta(hours=lon / 15)
    start = start.replace(second=0, microsecond=0)
    return [start + STEP * i for i in range(289)]  # 24 hours


def default_night(now: datetime, lon: float) -> date:
    """Which evening is 'tonight'? Before 6 AM local it is still last night."""
    return (now + timedelta(hours=lon / 15) - timedelta(hours=6)).date()


def crossings(times, altitudes, threshold: float) -> list[tuple[datetime, bool]]:
    """Moments where altitude crosses a line. True = going up, False = going down."""
    found = []
    for i in range(1, len(times)):
        before = float(altitudes[i - 1]) - threshold
        after = float(altitudes[i]) - threshold
        if (before < 0) != (after < 0):
            fraction = before / (before - after)
            moment = times[i - 1] + (times[i] - times[i - 1]) * fraction
            found.append((moment.replace(microsecond=0), after >= 0))
    return found


def first_crossing(times, altitudes, threshold: float, rising: bool) -> datetime | None:
    return next((t for t, up in crossings(times, altitudes, threshold) if up is rising), None)


def dark_window(times, sun_alt):
    """The darkest period available: (start, end, kind, mask), or None."""
    for kind, limit in (("astronomical", -18.0), ("nautical", -12.0), ("civil", -6.0)):
        mask = sun_alt < limit
        if mask.any():
            start = first_crossing(times, sun_alt, limit, rising=False) or times[0]
            end = first_crossing(times, sun_alt, limit, rising=True) or times[-1]
            return start, end, kind, mask
    return None
