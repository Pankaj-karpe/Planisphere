from app.services.stories.tagger import build_matchers, find_concepts, object_candidates

MATCHERS = build_matchers(
    [("pulsar", "Pulsars"), ("black-hole", "Black Holes"), ("gravity", "Gravity")]
)


def test_plural_and_alias_matching():
    text = "A pulsar near a black hole, and another pulsar. Gravity matters."
    assert find_concepts(text, MATCHERS) == ["pulsar", "black-hole", "gravity"]


def test_no_false_hits_inside_words():
    assert find_concepts("The pulsating star was bright", MATCHERS) == []


def test_limit_is_respected():
    assert len(find_concepts("pulsar black hole gravity", MATCHERS, limit=2)) == 2


def test_object_candidates():
    assert object_candidates("Images of M31, M 42 and NGC 1976 (also M31).") == [
        "m31",
        "m42",
        "ngc1976",
    ]
    assert object_candidates("Mars 2020 and IM-1") == []
