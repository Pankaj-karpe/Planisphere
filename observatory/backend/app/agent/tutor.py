"""
Next-step suggestions from what the user has actually observed. Plain rules, no LLM, so every
suggestion can be explained ("you have seen Jupiter 3 times, so...") and costs nothing.
Links are built here from constants, never from user text.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta

from app.services.notebook.learning_profile import Profile


@dataclass(frozen=True)
class Suggestion:
    id: str
    title: str
    reason: str
    link: str
    concept_slug: str | None = None


def suggest_next(p: Profile, now: datetime, limit: int = 3) -> list[Suggestion]:
    out: list[Suggestion] = []

    def add(s: Suggestion) -> None:
        if len(out) < limit:
            out.append(s)

    if p.total == 0:
        add(
            Suggestion(
                "first-light",
                "Log your first observation",
                "Start with the Moon: it is easy to find, and the app records its phase and position for you.",      # noqa: E501   
                "/notebook/new?object=moon",
            )
        )
        add(
            Suggestion(
                "see-tonight",
                "See what is up tonight",
                "Pick a target that is well placed.",
                "/tonight",
            )
        )
        return out

    if p.last_at is not None and now - p.last_at > timedelta(days=21):
        add(
            Suggestion(
                "welcome-back",
                "Welcome back",
                "It has been a while since your last observation. See what is up tonight.",
                "/tonight",
            )
        )
    if p.count("jupiter") >= 3:
        add(
            Suggestion(
                "galilean-moons",
                "Measure the orbital period of a Jupiter moon",
                f"You have observed Jupiter {p.count('jupiter')} times. Sketch its moons on several nights, "      # noqa: E501
                "then use the changing positions to estimate one moon's period.",
                "/objects/jupiter",
                "gravity",
            )
        )
    if p.kinds.get("deep_sky", 0) == 0:
        add(
            Suggestion(
                "first-nebula",
                "Find your first nebula: M42",
                "You have not logged a deep-sky object yet. The Orion Nebula is bright and easy in binoculars.",       # noqa: E501
                "/notebook/new?object=m42",
                "star-formation",
            )
        )
    only_naked = set(p.equipment) <= {"naked_eye", "unrecorded"}
    if p.total >= 3 and only_naked:
        add(
            Suggestion(
                "try-binoculars",
                "Try binoculars",
                "All your observations so far are naked-eye. Binoculars reveal the Pleiades cluster and Jupiter's moons.",    # noqa: E501
                "/notebook/new?object=m45",
                "stellar-magnitude",
            )
        )
    if p.seen("m42") and not p.seen("m1"):
        add(
            Suggestion(
                "crab-nebula",
                "Follow a star's life to its end: the Crab Nebula",
                "You have seen a stellar nursery. The Crab is what is left after a star exploded.",
                "/notebook/new?object=m1",
                "crab-pulsar",
            )
        )
    if p.count("moon") >= 2 and not p.seen("saturn"):
        add(
            Suggestion(
                "saturn",
                "Look for Saturn",
                "You have followed the Moon. Saturn's rings show in even a small telescope.",
                "/notebook/new?object=saturn",
            )
        )
    add(
        Suggestion(
            "see-tonight",
            "See what is up tonight",
            "Pick a target that is well placed.",
            "/tonight",
        )
    )
    return out
