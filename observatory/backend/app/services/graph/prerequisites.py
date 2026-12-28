"""
Pure graph math (no database), so it is easy to test.

An edge (a, b) means "a requires b" (b is a prerequisite of a).
"""

import heapq
from collections import defaultdict
from collections.abc import Iterable, Mapping
from typing import TypeVar

T = TypeVar("T", int, str)
_BIG = 10**9


# This helper builds a clean lookup table of what each topic needs before it. First, it gives every node in nodes an empty set of prerequisites (mapping[n] = set()), then loops over each (a, b) pair meaning "a requires b" and adds b to a's set—ignoring any edge that mentions a node not in nodes so bad or leftover links don't break the graph.    # noqa: E501
def _prereq_map(nodes: Iterable[T], requires: Iterable[tuple[T, T]]) -> dict[T, set[T]]:
    mapping: dict[T, set[T]] = {n: set() for n in nodes}
    for a, b in requires:
        if a in mapping and b in mapping:
            mapping[a].add(b)
    return mapping


# This function walks the prerequisite graph using an iterative depth-first search to check for circular dependencies—like A needing B, B needing C, and C needing A. It tracks each node's state (0 unvisited, 1 currently on the active chain, 2 completely checked) along with a path stack, so if it jumps to a prerequisite already marked 1, it slices out the exact loop (e.g. ["A", "B", "C", "A"]) and returns it; if all branches finish cleanly, it returns None.  # noqa: E501
def find_cycle(nodes: Iterable[T], requires: Iterable[tuple[T, T]]) -> list[T] | None:
    """Returns a loop like [a, b, c, a] if one exists, otherwise None."""
    prereqs = _prereq_map(nodes, requires)
    color = dict.fromkeys(prereqs, 0)  # 0 unvisited, 1 on the current path, 2 finished
    for start in sorted(prereqs):
        if color[start] != 0:
            continue
        color[start] = 1
        path = [start]
        stack = [(start, iter(sorted(prereqs[start])))]
        while stack:
            node, children = stack[-1]
            for nxt in children:
                if color[nxt] == 1:
                    return [*path[path.index(nxt) :], nxt]
                if color[nxt] == 0:
                    color[nxt] = 1
                    path.append(nxt)
                    stack.append((nxt, iter(sorted(prereqs[nxt]))))
                    break
            else:
                color[node] = 2
                path.pop()
                stack.pop()
    return None


# topological_order bas ek safe study order banata hai jisme pehle prerequisites aate hain aur phir unse unlock hone wale topics. Ye har topic ke bache hue prerequisites (waiting) count karta hai, aur reverse map (dependents) se dekhta hai ki kaun sa topic finish hone par aage kya khulega. Jo topics ready hote hain unhe ek min-heap mein daal kar rank (chhota number pehle, warna naam) ke hisaab se pick karta hai, aur agar end mein saare topics order mein nahi aaye toh samajh lo loop/cycle hai aur error throw kar deta hai—bas dhyan rakhna rank mein None value na aaye warna comparison crash karega.  # noqa: E501
def topological_order(
    nodes: Iterable[T],
    requires: Iterable[tuple[T, T]],
    rank: Mapping[T, int] | None = None,
) -> list[T]:
    """Prerequisites first. `rank` breaks ties (lower rank comes earlier)."""
    prereqs = _prereq_map(nodes, requires)
    dependents: dict[T, set[T]] = defaultdict(set)
    for node, needed in prereqs.items():
        for p in needed:
            dependents[p].add(node)
    waiting = {n: len(ps) for n, ps in prereqs.items()}

    def key(n: T) -> tuple[int, T]:
        return (rank.get(n, _BIG) if rank else _BIG, n)

    ready = [key(n) for n, count in waiting.items() if count == 0]
    heapq.heapify(ready)
    order: list[T] = []
    while ready:
        _, node = heapq.heappop(ready)
        order.append(node)
        for dep in dependents.get(node, ()):
            waiting[dep] -= 1
            if waiting[dep] == 0:
                heapq.heappush(ready, key(dep))
    if len(order) != len(prereqs):
        raise ValueError("The prerequisites contain a cycle.")
    return order


# transitive_prerequisites kisi target topic ke saare direct + indirect prerequisites nikaal kar deta hai (par khud target ko result mein nahi rakhta). Ye pehle requires pairs se direct map banata hai (a -> {b, ...} jahan a ko b chahiye), phir ek stack + seen set se DFS karke peeche-peeche saare purane topics collect karta hai, aur aakhir mein seen.discard(target) se ensure karta hai ki loop ho tab bhi target return na ho.  # noqa: E501
def transitive_prerequisites(target: T, requires: Iterable[tuple[T, T]]) -> set[T]:
    """Everything that must be learned before `target` (not including `target`)."""
    direct: dict[T, set[T]] = defaultdict(set)
    for a, b in requires:
        direct[a].add(b)
    seen: set[T] = set()
    stack = [target]
    while stack:
        current = stack.pop()
        for p in direct.get(current, ()):
            if p not in seen:
                seen.add(p)
                stack.append(p)
    seen.discard(target)
    return seen


def is_unlocked(concept: T, completed: set[T], requires: Iterable[tuple[T, T]]) -> bool:
    return all(b in completed for a, b in requires if a == concept)


def unlocked_ids(nodes: Iterable[T], completed: set[T], requires: Iterable[tuple[T, T]]) -> set[T]:
    """Concepts not finished yet whose prerequisites are all finished."""
    prereqs = _prereq_map(nodes, requires)
    return {n for n, needed in prereqs.items() if n not in completed and needed <= completed}
