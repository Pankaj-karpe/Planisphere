"""
Computes upcoming astronomical events with Skyfield (no scraping, no social media).

Importance: "major" = worth planning for (eclipses, supermoons, oppositions, close conjunctions,
big meteor showers, greatest elongations). "regular" = nice to know (phases, Moon near a planet).
Times are accurate to minutes for the Moon/planet geometry; Moon-planet separations are
geocentric, so for your exact spot they can differ by up to about a degree.
"""

import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from itertools import combinations
from typing import Any

import numpy as np
from skyfield import almanac, eclipselib
from skyfield.api import Star
from skyfield.searchlib import find_maxima, find_minima

from app.services.sky.bodies import PLANETS
from app.services.sky.ephemeris import get_ephemeris, get_timescale, make_observer

BRIGHT = {"mercury", "venus", "mars", "jupiter", "saturn"}

# Solar eclipses are not in Skyfield. Curated (verify against NASA's eclipse catalogue).
SOLAR_ECLIPSES = (
    (
        datetime(2027, 2, 6, 15, 56, tzinfo=UTC),
        "Annular solar eclipse",
        "A 'ring of fire' eclipse. Visible as annular from southern South America and the south Atlantic; partial over parts of Africa and Antarctica.",  # noqa: E501
    ),
    (
        datetime(2027, 8, 2, 10, 7, tzinfo=UTC),
        "Total solar eclipse",
        "Total in a path across southern Spain, North Africa and the Middle East;"
        "partial over a wide area of Europe, Africa and Asia.",
    ),
)


@dataclass(frozen=True)
class PeakShower:
    slug: str
    name: str
    peak: tuple[int, int]  # (month, day)
    zhr: int | None
    ra_deg: float
    dec_deg: float


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40]


def _visibility(observer: Any, eph: Any, ts: Any, t: Any, body: Any, equipment: str) -> dict:
    """Is the body above 5 degrees in a dark sky (Sun below -6) at some time within +-12 h?"""
    times = ts.tt_jd(t.tt + np.arange(-12, 13) / 24.0)
    at = observer.at(times)
    sun_alt = at.observe(eph["sun"]).apparent().altaz()[0].degrees
    alt = at.observe(body).apparent().altaz()[0].degrees
    ok = (alt > 5) & (sun_alt < -6)
    if ok.any():
        i = int(np.argmax(np.where(ok, alt, -90.0)))
        return {
            "visible": True,
            "best_time": times[i].utc_datetime().replace(microsecond=0),
            "altitude_deg": round(float(alt[i]), 1),
            "equipment": equipment,
            "note": "Above the horizon in a dark sky within 12 hours of the event.",
        }
    return {
        "visible": False,
        "best_time": None,
        "altitude_deg": None,
        "equipment": equipment,
        "note": "Not above the horizon in a dark sky within 12 hours of the event,"
        "from your location.",
    }


def _minima(fn: Any, t0: Any, t1: Any, step: float) -> list[tuple[int, Any, float]]:
    fn.step_days = step
    times, values = find_minima(t0, t1, fn)
    return [(i, times[i], float(values[i])) for i in range(len(times))]


def build_events(
    lat: float, lon: float, start: datetime, days: int, showers: list[PeakShower]
) -> list[dict]:
    eph, ts = get_ephemeris(), get_timescale()
    end = start + timedelta(days=days)
    t0, t1 = ts.from_datetime(start), ts.from_datetime(end)
    observer = make_observer(lat, lon)
    earth, moon, sun = eph["earth"], eph["moon"], eph["sun"]
    planets = {slug: (eph[key], name, equip) for slug, (key, name, equip) in PLANETS.items()}
    out: list[dict] = []

    def add(
        kind: str,
        importance: str,
        title: str,
        desc: str,
        t: Any,
        body: Any = None,
        equipment: str = "naked_eye",
        when: datetime | None = None,
    ) -> None:
        moment = when or t.utc_datetime().replace(microsecond=0)
        out.append(
            {
                "id": f"{kind}-{moment:%Y%m%d%H%M}-{_slug(title)}",
                "kind": kind,
                "importance": importance,
                "title": title,
                "description": desc,
                "start": moment,
                "body": _slug(title.split(" ")[0]) if body is not None else None,
                "visibility": _visibility(observer, eph, ts, t, body, equipment)
                if body is not None
                else None,
            }
        )

    # ---- Moon phases (kept for the supermoon check) ----
    tp, yp = almanac.find_discrete(t0, t1, almanac.moon_phases(eph))
    names = ("New Moon", "First Quarter", "Full Moon", "Last Quarter")
    syzygy: list[float] = []
    for i in range(len(tp)):
        if yp[i] in (0, 2):
            syzygy.append(float(tp[i].tt))
        add(
            "moon_phase",
            "regular",
            names[int(yp[i])],
            f"{names[int(yp[i])]} (UTC time shown).",
            tp[i],
            moon,
        )

    # ---- Perigee / supermoon ----
    def moon_distance(t: Any) -> Any:
        return earth.at(t).observe(moon).distance().km

    for _, t, km in _minima(moon_distance, t0, t1, 1.0):
        near = [abs(s - float(t.tt)) for s in syzygy]
        at_syzygy = bool(near) and min(near) < 1.5
        if at_syzygy and km < 361_500:
            full = any(
                abs(float(tp[i].tt) - float(t.tt)) < 1.5 and yp[i] == 2 for i in range(len(tp))
            )
            if full:
                add(
                    "perigee",
                    "major",
                    "Supermoon: full Moon at perigee",
                    f"The full Moon is closest to Earth ({km:,.0f} km), so it looks a little larger and brighter than average. "  # noqa: E501
                    "Definitions of 'supermoon' vary.",
                    t,
                    moon,
                )
            else:
                add(
                    "perigee",
                    "regular",
                    "New Moon at perigee",
                    f"The Moon is {km:,.0f} km away at new Moon: higher than usual tides. The Moon itself is not visible.",  # noqa: E501
                    t,
                )
        elif km < 358_000:
            add(
                "perigee",
                "regular",
                "Moon at a close perigee",
                f"The Moon passes {km:,.0f} km from Earth, closer than most months.",
                t,
                moon,
            )

    # ---- Lunar eclipses ----
    te, ye, _ = eclipselib.lunar_eclipses(t0, t1, eph)
    kinds = ("Penumbral lunar eclipse", "Partial lunar eclipse", "Total lunar eclipse")
    for i in range(len(te)):
        k = int(ye[i])
        add(
            "eclipse",
            "regular" if k == 0 else "major",
            kinds[k],
            "Time shown is maximum eclipse. Visible wherever the Moon is above the horizon then.",
            te[i],
            moon,
        )

    # ---- Solar eclipses (curated) ----
    for when, title, desc in SOLAR_ECLIPSES:
        if start <= when <= end:
            add(
                "eclipse",
                "major",
                title,
                desc + " Never look at the Sun without certified eclipse glasses.",
                ts.from_datetime(when),
                None,
                when=when,
            )

    # ---- Seasons ----
    ts_, ys = almanac.find_discrete(t0, t1, almanac.seasons(eph))
    season = ("March equinox", "June solstice", "September equinox", "December solstice")
    for i in range(len(ts_)):
        add("season", "regular", season[int(ys[i])], "Astronomical season change (UTC).", ts_[i])

    # ---- Oppositions (planet closest and brightest, up all night) ----
    for slug in ("mars", "jupiter", "saturn", "uranus", "neptune"):
        body, name, equip = planets[slug]
        to, yo = almanac.find_discrete(t0, t1, almanac.oppositions_conjunctions(eph, body))
        for i in range(len(to)):
            if int(yo[i]) == 1:
                add(
                    "opposition",
                    "major",
                    f"{name} at opposition",
                    f"{name} is opposite the Sun: it rises at sunset, is up all night and is at its best of the year.",  # noqa: E501
                    to[i],
                    body,
                    equip,
                )

    # ---- Greatest elongation (Mercury, Venus) ----
    for slug in ("mercury", "venus"):
        body, name, equip = planets[slug]

        def elong(t: Any, body: Any = body) -> Any:
            e = earth.at(t)
            return e.observe(body).apparent().separation_from(e.observe(sun).apparent()).degrees

        elong.step_days = 1.0  # type: ignore[attr-defined]
        tm, vm = find_maxima(t0, t1, elong)
        for i in range(len(tm)):
            e = earth.at(tm[i])
            lon_p = e.observe(body).apparent().ecliptic_latlon()[1].degrees
            lon_s = e.observe(sun).apparent().ecliptic_latlon()[1].degrees
            evening = ((lon_p - lon_s) % 360) < 180
            add(
                "elongation",
                "major",
                f"{name} at greatest elongation ({vm[i]:.0f}°)",
                f"Best time to spot {name}: farthest from the Sun in the {'evening sky after sunset' if evening else 'morning sky before sunrise'}.",  # noqa: E501
                tm[i],
                body,
                equip,
            )

    # ---- Planet-planet close approaches ----
    for a, b in combinations(planets, 2):
        (ba, na, _ea), (bb, nb, _eb) = planets[a], planets[b]

        def sep(t: Any, ba: Any = ba, bb: Any = bb) -> Any:
            e = earth.at(t)
            return e.observe(ba).apparent().separation_from(e.observe(bb).apparent()).degrees

        for _, t, deg in _minima(sep, t0, t1, 2.0):
            if deg < 3.0:
                equip = "naked_eye" if {a, b} <= BRIGHT else "binoculars"
                add(
                    "conjunction",
                    "major" if deg < 1.0 else "regular",
                    f"{na} and {nb} close together ({deg:.1f}°)",
                    f"{na} and {nb} appear {deg:.1f}° apart in the sky (the Moon is about 0.5° wide).",  # noqa: E501
                    t,
                    ba,
                    equip,
                )

    # ---- Moon close to a planet ----
    for _planet_slug, (body, name, equip) in planets.items():

        def msep(t: Any, body: Any = body) -> Any:
            e = earth.at(t)
            return e.observe(moon).apparent().separation_from(e.observe(body).apparent()).degrees

        for _, t, deg in _minima(msep, t0, t1, 0.25):
            if deg < 4.0:
                add(
                    "moon_conjunction",
                    "major" if deg < 1.0 else "regular",
                    f"Moon near {name} ({deg:.1f}°)",
                    f"The Moon passes {deg:.1f}° from {name}: an easy sight, and a good photo.",
                    t,
                    body,
                    equip,
                )

    # ---- Meteor showers (from the database) ----
    for year in range(start.year, end.year + 1):
        for s in showers:
            night = datetime(year, s.peak[0], s.peak[1], tzinfo=UTC) + timedelta(
                hours=24 - lon / 15.0
            )
            if not start <= night <= end:
                continue
            t = ts.from_datetime(night)
            lit = float(almanac.fraction_illuminated(eph, "moon", t))
            rate = (
                f"up to about {s.zhr} meteors per hour under ideal skies"
                if s.zhr
                else "a modest rate"
            )
            glare = (
                "bright Moonlight will hide the fainter ones"
                if lit > 0.5
                else "the Moon is mostly out of the way"
            )
            add(
                "meteor_shower",
                "major" if (s.zhr or 0) >= 50 else "regular",
                f"{s.name} meteor shower peak",
                f"Peak around the night of {night:%d %b}: {rate}. Moon {lit * 100:.0f}% lit, so {glare}. "  # noqa: E501
                "Look away from the Moon, after midnight, with no telescope needed.",
                t,
                Star(ra_hours=s.ra_deg / 15.0, dec_degrees=s.dec_deg),
            )

    out = [e for e in out if start <= e["start"] <= end]
    out.sort(key=lambda e: e["start"])
    return out
