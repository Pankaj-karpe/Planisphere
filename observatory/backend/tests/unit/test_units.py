import math

import pytest

from app.core.units import normalize_degrees, round_coord, validate_location


def test_normalize_degrees():
    assert normalize_degrees(370) == 10
    assert normalize_degrees(-10) == 350


def test_validate_location_accepts_pune():
    assert validate_location(18.52, 73.86) == (18.52, 73.86)


@pytest.mark.parametrize(
    ("lat", "lon"),
    [(91, 0), (-91, 0), (0, 181), (0, -181), (math.nan, 0), (0, math.inf)],
)
def test_validate_location_rejects_bad_values(lat, lon):
    with pytest.raises(ValueError):
        validate_location(lat, lon)


def test_round_coord_never_returns_negative_zero():
    assert str(round_coord(-0.04, 1)) == "0.0"
