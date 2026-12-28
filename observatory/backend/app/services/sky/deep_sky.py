"""Galaxies, nebulae and clusters: which ones are well placed tonight?"""

from dataclasses import dataclass

from skyfield.api import Star

from app.services.sky.bodies import look

MIN_ALTITUDE = 20.0  # lower than this, haze and buildings usually hide them


@dataclass(frozen=True)
class Target:
    """A plain copy of a database row, safe to hand to another thread."""

    slug: str
    name: str
    ra_deg: float
    dec_deg: float
    magnitude: float


def equipment_for(magnitude: float) -> str:
    """Rough guide for a dark sky. City lights make everything harder."""
    if magnitude <= 4.5:
        return "naked_eye"
    return "binoculars" if magnitude <= 7.5 else "telescope"


def visible_deep_sky(at_observer, times, mask, moon, moon_alt, moon_lit, targets, limit=20):
    results = []
    for target in targets:  # already sorted brightest first
        star = Star(ra_hours=target.ra_deg / 15.0, dec_degrees=target.dec_deg)
        position, alt, az = look(at_observer, star)
        usable = mask & (alt >= MIN_ALTITUDE)
        if not usable.any():
            continue
        # The moment it is highest while the sky is dark.
        best = max(usable.nonzero()[0], key=lambda i: alt[i])
        separation = position.separation_from(moon).degrees[best]
        results.append(
            {
                "slug": target.slug,
                "name": target.name,
                "kind": "deep_sky",
                "best_time": times[best],
                "altitude_deg": round(float(alt[best]), 1),
                "azimuth_deg": round(float(az[best]), 1),
                "magnitude": target.magnitude,
                "equipment": equipment_for(target.magnitude),
                # A bright Moon that is up and close washes out faint objects.
                "moon_interference": bool(
                    moon_alt[best] > 0 and moon_lit > 0.4 and separation < 40
                ),
                "ra_deg": round(target.ra_deg, 4),
                "dec_deg": round(target.dec_deg, 4),
            }
        )
        if len(results) >= limit:
            break
    return results
