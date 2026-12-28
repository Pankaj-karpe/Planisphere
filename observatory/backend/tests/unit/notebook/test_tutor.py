from datetime import UTC, date, datetime, timedelta

from app.agent.tutor import suggest_next
from app.repositories.log_repo import ProfileRow
from app.services.notebook.learning_profile import build_profile

NOW = datetime(2026, 12, 24, 12, tzinfo=UTC)


def profile(rows):
    return build_profile(rows, {"m42": "deep_sky", "m1": "deep_sky"}, date(2026, 12, 24))


def row(slug, name, eq=None, days_ago=1):
    return ProfileRow(slug, name, eq, NOW - timedelta(days=days_ago))


def ids(rows):
    return [s.id for s in suggest_next(profile(rows), NOW)]


def test_empty_log_starts_with_the_moon():
    out = suggest_next(profile([]), NOW)
    assert out[0].id == "first-light" and "object=moon" in out[0].link


def test_profile_counts():
    p = profile(
        [
            row("jupiter", "Jupiter", "binoculars", days_ago=0),
            row("jupiter", "Jupiter", days_ago=2),
            row("m42", "Orion Nebula", days_ago=1),
        ]
    )
    assert p.total == 3 and p.count("jupiter") == 2 and p.days_observed == 3
    assert p.kinds == {"planet": 1, "deep_sky": 1}
    assert p.equipment == {"binoculars": 1, "unrecorded": 2}
    assert sum(p.activity.values()) == 3


def test_jupiter_three_times_suggests_the_moons():
    assert "galilean-moons" in ids([row("jupiter", "Jupiter", days_ago=i) for i in (1, 2, 3)])


def test_no_deep_sky_suggests_m42():
    assert "first-nebula" in ids([row("moon", "Moon")])


def test_only_naked_eye_suggests_binoculars():
    rows = [row("moon", "Moon", "naked_eye", i) for i in (1, 2, 3)]
    assert "try-binoculars" in ids(rows)


def test_seen_m42_suggests_the_crab():
    assert "crab-nebula" in ids([row("m42", "Orion Nebula", "telescope")] * 1)


def test_long_gap_says_welcome_back_and_limit_holds():
    out = suggest_next(profile([row("moon", "Moon", days_ago=40)]), NOW)
    assert out[0].id == "welcome-back" and len(out) <= 3
    assert all(s.link.startswith("/") and not s.link.startswith("//") for s in out)


def test_free_text_objects_are_counted_without_a_slug():
    p = profile([row(None, "Some Comet"), row(None, "some comet")])
    assert p.objects["name:some comet"][1] == 2 and p.kinds == {"other": 1}
