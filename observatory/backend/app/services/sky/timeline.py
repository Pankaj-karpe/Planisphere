"""Puts everything together into one night. This is pure CPU work, no database."""

from datetime import date

from app.schemas.sky import TonightResponse
from app.services.sky import events
from app.services.sky.bodies import PLANETS, look, magnitude_of, moon_phase_name
from app.services.sky.deep_sky import visible_deep_sky
from app.services.sky.ephemeris import get_ephemeris, get_timescale, make_observer
from app.services.sky.meteor_showers import active_showers


def build_tonight(lat: float, lon: float, day: date, targets, showers) -> TonightResponse:
    eph = get_ephemeris()
    ts = get_timescale()
    observer = make_observer(lat, lon)
    times = events.night_samples(day, lon)
    sky_times = ts.from_datetimes(times)
    at_observer = observer.at(sky_times)  # computed once, reused for every object

    _, sun_alt, _ = look(at_observer, eph["sun"])
    moon, moon_alt, _ = look(at_observer, eph["moon"])
    midnight = sky_times[len(times) // 2]
    moon_lit = float(
        observer.at(midnight).observe(eph["moon"]).apparent().fraction_illuminated(eph["sun"])
    )

    # -0.833 degrees = the standard horizon for Sun/Moon rise and set.
    sunset = events.first_crossing(times, sun_alt, -0.833, rising=False)
    sunrise = events.first_crossing(times, sun_alt, -0.833, rising=True)
    moon_rise = events.first_crossing(times, moon_alt, -0.833, rising=True)
    moon_set = events.first_crossing(times, moon_alt, -0.833, rising=False)
    dark = events.dark_window(times, sun_alt)

    planets = []
    twilight_or_darker = sun_alt < -6  # planets are bright enough for twilight
    for slug, (key, name, equipment) in PLANETS.items():
        _, alt, az = look(at_observer, eph[key])
        usable = twilight_or_darker & (alt >= 10)
        if not usable.any():
            continue
        best = max(usable.nonzero()[0], key=lambda i: alt[i])
        planets.append(
            {
                "slug": slug,
                "name": name,
                "kind": "planet",
                "best_time": times[best],
                "altitude_deg": round(float(alt[best]), 1),
                "azimuth_deg": round(float(az[best]), 1),
                "magnitude": magnitude_of(observer, key, sky_times[best]),
                "equipment": equipment,
                "moon_interference": False,
            }
        )

    deep_sky, meteors = [], []
    if dark:
        mask = dark[3]
        deep_sky = visible_deep_sky(at_observer, times, mask, moon, moon_alt, moon_lit, targets)
        meteors = active_showers(at_observer, times, mask, day, showers)

    timeline = [
        (sunset, "sunset", "Sun sets"),
        (sunrise, "sunrise", "Sun rises"),
        (moon_rise, "moonrise", "Moon rises"),
        (moon_set, "moonset", "Moon sets"),
    ]
    if dark:
        timeline += [
            (dark[0], "dark_start", "Dark sky begins"),
            (dark[1], "dark_end", "Dark sky ends"),
        ]
    timeline += [(p["best_time"], "planet", f"{p['name']} at its best") for p in planets]
    timeline += [(m["best_time"], "meteor", f"Best time for {m['name']}") for m in meteors]

    return TonightResponse.model_validate(
        {
            "date": day,
            "location": {"lat": lat, "lon": lon},
            "sunset": sunset,
            "sunrise": sunrise,
            "dark_window": {"start": dark[0], "end": dark[1], "kind": dark[2]} if dark else None,
            "moon": {
                "phase_name": moon_phase_name(midnight),
                "illumination": round(moon_lit, 2),
                "rise": moon_rise,
                "set": moon_set,
            },
            "planets": planets,
            "deep_sky": deep_sky,
            "meteor_showers": meteors,
            "timeline": [
                {"time": t, "type": kind, "title": title}
                for t, kind, title in sorted(
                    (item for item in timeline if item[0]), key=lambda item: item[0]
                )
            ],
        }
    )
