"""
Cheap check for "did the assistant invent sky facts?". It looks at clock times
and degree values in an answer and verifies they appear in the tool results.
It is a tripwire, not a proof: it catches careless numbers, not every error.
"""

import re

_CLOCK = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\b")
_ANGLE = re.compile(r"(-?\d+(?:\.\d+)?)\s*(?:°|degrees)")
_NUMBER = re.compile(r"-?\d+(?:\.\d+)?")


def ungrounded_claims(answer: str, tool_outputs: list[str]) -> list[str]:
    haystack = "\n".join(tool_outputs)
    known = [float(n) for n in _NUMBER.findall(haystack)]
    problems: list[str] = []
    for hour, minute in _CLOCK.findall(answer):
        stamp = f"{int(hour):02d}:{minute}"
        if stamp not in haystack:
            problems.append(f"time {stamp}")
    for raw in _ANGLE.findall(answer):
        value = float(raw)
        if not any(abs(value - n) <= 0.51 for n in known):
            problems.append(f"angle {raw}")
    return problems
