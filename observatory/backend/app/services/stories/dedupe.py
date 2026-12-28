"""Stops the same story being stored twice (same link, or nearly the same headline)."""

import hashlib
import re
from urllib.parse import urlsplit

_WORD = re.compile(r"[a-z0-9]+")


def normalize_url(url: str) -> str:
    p = urlsplit(url.strip())
    return f"{(p.hostname or '').lower()}{p.path.rstrip('/')}"


def url_hash(url: str) -> str:
    return hashlib.sha256(normalize_url(url).encode()).hexdigest()


def _words(title: str) -> set[str]:
    return set(_WORD.findall(title.lower()))


def is_near_duplicate(title: str, seen: list[str], threshold: float = 0.8) -> bool:
    a = _words(title)
    if not a:
        return False
    for other in seen:
        b = _words(other)
        if b and len(a & b) / len(a | b) >= threshold:
            return True
    return False
