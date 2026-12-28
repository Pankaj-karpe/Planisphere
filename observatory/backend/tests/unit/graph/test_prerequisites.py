import pytest

from app.services.graph.prerequisites import (
    find_cycle,
    is_unlocked,
    topological_order,
    transitive_prerequisites,
    unlocked_ids,
)


def test_no_cycle_in_a_chain():
    assert find_cycle([1, 2, 3], [(2, 1), (3, 2)]) is None


def test_detects_a_loop():
    cycle = find_cycle([1, 2, 3], [(1, 2), (2, 3), (3, 1)])
    assert cycle is not None
    assert cycle[0] == cycle[-1]


def test_detects_self_loop():
    assert find_cycle([1], [(1, 1)]) == [1, 1]


def test_prerequisites_come_first():
    order = topological_order([1, 2, 3, 4], [(2, 1), (3, 2), (4, 2)])
    assert order.index(1) < order.index(2) < order.index(3)
    assert order.index(2) < order.index(4)


def test_rank_breaks_ties():
    assert topological_order([1, 2, 3], [(2, 1), (3, 1)], rank={2: 5, 3: 1}) == [1, 3, 2]


def test_topological_order_rejects_a_loop():
    with pytest.raises(ValueError):
        topological_order([1, 2], [(1, 2), (2, 1)])


def test_transitive_prerequisites():
    assert transitive_prerequisites(4, [(4, 3), (3, 2), (2, 1), (9, 8)]) == {1, 2, 3}


def test_unlock_rules():
    requires = [(3, 1), (3, 2)]
    assert is_unlocked(3, {1, 2}, requires)
    assert not is_unlocked(3, {1}, requires)
    assert unlocked_ids([1, 2, 3], {1}, requires) == {2}
    assert unlocked_ids([1, 2, 3], {1, 2}, requires) == {3}
