"""Which meteor showers are active tonight, and when to look."""

import math
from dataclasses import dataclass
from datetime import date

from skyfield.api import Star

from app.services.sky.bodies import look


@dataclass(frozen=True)
class Shower:
    slug: str
    name: str
    start: tuple[int, int]  # (month, day)
    end: tuple[int, int]
    ra_deg: float
    dec_deg: float
    zhr: int | None


def is_active(day: date, start: tuple[int, int], end: tuple[int, int]) -> bool:
    today = (day.month, day.day)
    if start <= end:
        return start <= today <= end
    return today >= start or today <= end  # runs across New Year


def active_showers(at_observer, times, mask, day, showers):
    results = []
    for shower in showers:
        if not is_active(day, shower.start, shower.end):
            continue
        # The radiant is the point in the sky the meteors seem to come from.
        star = Star(ra_hours=shower.ra_deg / 15.0, dec_degrees=shower.dec_deg)
        _, alt, _ = look(at_observer, star)
        usable = mask & (alt > 10)
        if not usable.any():
            continue
        best = max(usable.nonzero()[0], key=lambda i: alt[i])
        # Upper estimate for a dark sky. It ignores Moon, clouds and date of peak.
        rate = None
        if shower.zhr is not None:
            rate = round(shower.zhr * math.sin(math.radians(float(alt[best]))))
        results.append(
            {
                "slug": shower.slug,
                "name": shower.name,
                "best_time": times[best],
                "radiant_altitude_deg": round(float(alt[best]), 1),
                # The full rate only applies on the peak night, so show it only as a ceiling.
                "estimated_per_hour": rate,
            }
        )
    return results
