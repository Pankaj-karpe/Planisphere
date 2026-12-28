from app.agent.grounding import ungrounded_claims

TOOL = '{"best_time_utc":"2026-12-21T14:35:00+00:00","altitude_deg":47.2}'


def test_grounded_answer_passes():
    assert ungrounded_claims("Jupiter peaks at 14:35 UTC, about 47° up.", [TOOL]) == []


def test_invented_numbers_are_flagged():
    problems = ungrounded_claims("Jupiter peaks at 21:10 UTC, about 80° up.", [TOOL])
    assert "time 21:10" in problems
    assert "angle 80" in problems
