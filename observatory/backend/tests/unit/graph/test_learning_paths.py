from app.services.graph.learning_paths import path_to, remaining_steps

REQUIRES = [(2, 1), (3, 1), (4, 2), (4, 3), (6, 5)]


def test_path_contains_only_what_is_needed_in_order():
    path = path_to(4, REQUIRES, rank={1: 1, 2: 2, 3: 3, 4: 4})
    assert path == [1, 2, 3, 4]
    assert 5 not in path and 6 not in path


def test_a_concept_without_prerequisites_is_its_own_path():
    assert path_to(1, REQUIRES, rank={}) == [1]


def test_remaining_steps_skips_finished_ones():
    assert remaining_steps([1, 2, 3, 4], {1, 2}) == [3, 4]
