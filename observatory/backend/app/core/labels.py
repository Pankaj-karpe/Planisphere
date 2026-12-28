"""
The honesty labels from docs/labeling-policy.md, defined once.
The API sends the machine value ("approximate"); the frontend shows the text.
"""

from enum import StrEnum


class Label(StrEnum):
    APPROXIMATE = "approximate"  # e.g. Bortle class from a raster
    AI_WRITTEN = "ai_written"  # any LLM-written summary
    UNVETTED = "unvetted"  # Lab candidates from our own screening
    REVIEWED = "reviewed"  # a human checked it against sources


LABEL_TEXT: dict[Label, str] = {
    Label.APPROXIMATE: "Approximate",
    Label.AI_WRITTEN: "AI-written summary",
    Label.UNVETTED: "Candidate, unvetted",
    Label.REVIEWED: "Reviewed against NASA/ESA sources",
}
