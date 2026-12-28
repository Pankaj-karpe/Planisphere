import pytest

from scripts.import_openngc import convert_row, parse_dec, parse_ra
from scripts.seed_meteor_showers import load_showers

M42_ROW = {
    "Name": "NGC1976",
    "Type": "HII",
    "RA": "05:35:17.30",
    "Dec": "-05:23:28.0",
    "Const": "Ori",
    "MajAx": "90.0",
    "MinAx": "60.0",
    "V-Mag": "4.0",
    "B-Mag": "",
    "M": "042",
    "NGC": "",
    "IC": "",
    "Common names": "Orion Nebula",
}


def test_parse_ra_and_dec():
    assert parse_ra("05:35:17.30") == pytest.approx(83.822, abs=0.01)
    assert parse_dec("-05:23:28.0") == pytest.approx(-5.391, abs=0.01)


def test_parse_dec_keeps_sign_for_negative_zero_degrees():
    assert parse_dec("-00:30:00") == pytest.approx(-0.5)


@pytest.mark.parametrize("bad", ["", "abc", "25:00:00", "10:61:00"])
def test_parse_ra_rejects_garbage(bad):
    assert parse_ra(bad) is None


def test_messier_object_conversion():
    obj = convert_row(M42_ROW)
    assert obj is not None
    assert obj.slug == "m42"
    assert obj.name == "Orion Nebula"
    assert obj.object_type == "deep_sky"
    assert ("NGC", "1976") in obj.entries and ("M", "42") in obj.entries


def test_duplicates_and_missing_coordinates_are_skipped():
    assert convert_row({**M42_ROW, "Type": "Dup"}) is None
    assert convert_row({**M42_ROW, "RA": ""}) is None


def test_meteor_seed_file_is_valid():
    showers = load_showers()
    assert len(showers) >= 12
    assert {"perseids", "geminids"} <= {s.slug for s in showers}
