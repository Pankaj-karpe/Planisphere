"""
Links a story to Rabbit Hole concepts and catalog objects. Deterministic keyword matching
(no LLM), so tags are explainable and free.
"""

import re
from collections import Counter
from collections.abc import Iterable

ALIASES: dict[str, tuple[str, ...]] = {
    "light-and-spectra": ("spectrum", "spectra", "spectroscopy"),
    "stellar-magnitude": ("magnitude", "apparent brightness"),
    "gas-clouds": ("molecular cloud", "interstellar medium", "interstellar gas"),
    "nuclear-fusion": ("fusion",),
    "planetary-nebula": ("planetary nebula", "planetary nebulae"),
    "white-dwarf": ("white dwarf",),
    "neutron-star": ("neutron star",),
    "black-hole": ("black hole",),
    "supernova": ("supernova", "supernovae"),
    "supernova-remnant": ("supernova remnant",),
    "gravitational-waves": ("gravitational wave", "gravitational-wave"),
    "binary-systems": ("binary star", "binary system"),
    "accretion-disk": ("accretion disk", "accretion disc"),
    "general-relativity": ("general relativity",),
    "red-giant": ("red giant",),
    "massive-stars": ("massive star",),
    "interferometry": ("interferometer", "interferometry"),
}
_OBJECT = re.compile(r"\b(M|NGC|IC)\s?(\d{1,4})\b")
Matcher = tuple[str, re.Pattern[str]]


def _phrase(text: str) -> str:
    text = re.sub(r"^the\s+", "", text.lower().strip())
    return r"\b" + re.escape(text.rstrip("s")) + r"s?\b"


# Har concept (aur uske ALIASES) ke liye pehle se case-insensitive regex rules banata hai taaki baar-baar text scan karte waqt rules dobara na banane padein.    # noqa: E501
def build_matchers(concepts: Iterable[tuple[str, str]]) -> list[Matcher]:
    """`concepts` is (slug, title) pairs."""
    out: list[Matcher] = []
    for slug, title in concepts:
        phrases = [_phrase(title)] + [_phrase(a) for a in ALIASES.get(slug, ())]
        out.append((slug, re.compile("|".join(phrases), re.IGNORECASE)))
    return out


# Wonder/story ke text mein un rules ko chala kar hits ginta hai aur sabse zyada baar aane wale top limit concept slugs (ranking ke order mein) return karta hai.   # noqa: E501
def find_concepts(text: str, matchers: list[Matcher], limit: int = 4) -> list[str]:
    counts: Counter[str] = Counter()
    for slug, pattern in matchers:
        hits = len(pattern.findall(text))
        if hits:
            counts[slug] = hits
    return [slug for slug, _ in counts.most_common(limit)]


# Wonder ya story ke text mein se M31, NGC 1976, IC 434 jaise catalog object names nikalta hai, unhe ek clean format (m31, ngc1976, ic434) mein normalize karta hai, duplicates hatata hai, aur pehle 6 candidates aage bhejta hai taaki caller check kare ki wo asli catalog mein hain ya nahi.    # noqa: E501
def object_candidates(text: str, limit: int = 6) -> list[str]:
    """Slugs like m31 / ngc1976 / ic434. The caller checks they exist in the catalog."""
    seen: list[str] = []
    for prefix, number in _OBJECT.findall(text):
        slug = f"{prefix.lower()}{int(number)}"
        if slug not in seen:
            seen.append(slug)
    return seen[:limit]
