"""Learning paths: the shortest sensible reading order for a goal concept."""

from collections.abc import Iterable, Mapping

from app.services.graph.prerequisites import topological_order, transitive_prerequisites


def path_to(target: int, requires: Iterable[tuple[int, int]], rank: Mapping[int, int]) -> list[int]:
    """Every prerequisite of `target`, in a valid order, ending with `target`."""
    edges = list(requires)
    needed = transitive_prerequisites(target, edges) | {target}
    inside = [(a, b) for a, b in edges if a in needed and b in needed]
    return topological_order(needed, inside, rank)


def remaining_steps(path: list[int], completed: set[int]) -> list[int]:
    return [n for n in path if n not in completed]
