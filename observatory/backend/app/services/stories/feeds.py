"""
Fetching and parsing NASA/ESA RSS and arXiv Atom feeds.

Safety:
  * Feed addresses are constants in this file. No user input ever chooses a URL.
  * https only, an allowlist of hosts (also re-checked on every redirect), a 2 MB cap.
  * XML is parsed with defusedxml (blocks entity-expansion and external-entity attacks).
  * Every item link must be https and on the source's own domain, so a feed cannot
    smuggle in a link to somewhere else.
  * Text is stripped of tags and control characters. We keep only a short excerpt, in memory,
    to give the rewriter something to work from.
"""

import html
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlsplit

import httpx
from defusedxml import ElementTree
from defusedxml.common import DefusedXmlException

ALLOWED_HOSTS = frozenset({"www.nasa.gov", "www.esa.int", "export.arxiv.org"})
MAX_BYTES = 2_000_000
MAX_REDIRECTS = 4
EXCERPT_CHARS = 1500


class FeedError(Exception):
    pass


@dataclass(frozen=True)
class FeedSource:
    kind: str  # nasa | esa | arxiv
    name: str
    url: str
    link_suffixes: tuple[str, ...]  # an item link must end its host with one of these


# Check these in a browser if a source returns nothing; sites move their feeds sometimes.
FEEDS: tuple[FeedSource, ...] = (
    FeedSource("nasa", "NASA", "https://www.nasa.gov/news-release/feed/", ("nasa.gov",)),
    FeedSource(
        "esa", "ESA", "https://www.esa.int/rssfeed/Our_Activities/Space_Science", ("esa.int",)
    ),
)


@dataclass(frozen=True)
class RawItem:
    kind: str
    source_name: str
    title: str
    url: str
    text: str
    published: datetime


_TAG = re.compile(r"<[^>]*>")
_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
_SPACE = re.compile(r"\s+")


# HTML tags, control characters, and entities are stripped, whitespace is collapsed, and the result is trimmed to limit characters.   # noqa: E501
def clean_text(raw: str | None, limit: int) -> str:
    text = html.unescape(_TAG.sub(" ", raw or ""))
    return _SPACE.sub(" ", _CTRL.sub(" ", text)).strip()[:limit]


# Checks that url uses https and its hostname is in ALLOWED_HOSTS.
def _host_ok(url: str) -> bool:
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname in ALLOWED_HOSTS


# It checks the starting URL and re-checks every redirect target up to MAX_REDIRECTS hops, returning only the final page's text—not intermediate redirect bodies—and downloads the full response (capped at MAX_BYTES) rather than filtering to what the user asked for.    # noqa: E501
async def fetch_text(client: httpx.AsyncClient, url: str, params: dict | None = None) -> str:
    """GET with manual, allowlisted redirects and a hard size cap."""
    current, current_params = url, params
    for _ in range(MAX_REDIRECTS + 1):
        if not _host_ok(current):
            raise FeedError("Host is not allowed.")
        async with client.stream(
            "GET", current, params=current_params, follow_redirects=False
        ) as response:
            if response.is_redirect:
                location = response.headers.get("location")
                if not location:
                    raise FeedError("Bad redirect.")
                current, current_params = urljoin(current, location), None
                continue
            response.raise_for_status()
            body = bytearray()
            async for chunk in response.aiter_bytes():
                body.extend(chunk)
                if len(body) > MAX_BYTES:
                    raise FeedError("Feed is too large.")
            return body.decode("utf-8", errors="replace")
    raise FeedError("Too many redirects.")


# Strips the XML namespace prefix from a tag string and returns its local name (or "" if not a string).   # noqa: E501
def _local(tag: object) -> str:
    return tag.rsplit("}", 1)[-1] if isinstance(tag, str) else ""


# Returns the first direct child element matching name ignoring namespaces, or None.
def _child(el, name: str):
    return next((c for c in el if _local(c.tag) == name), None)


# Returns the text of the first matching child element, or "" if missing or empty.
def _child_text(el, name: str) -> str:
    c = _child(el, name)
    return (c.text or "") if c is not None else ""


# Parses RFC-2822 or ISO-8601 timestamps into UTC, falling back to fallback if missing or invalid.
def parse_date(text: str | None, fallback: datetime) -> datetime:
    if not text:
        return fallback
    value = text.strip()
    try:
        dt = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return fallback
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


# Normalizes http:// to https:// and returns the URL only if it is valid, under 501 chars, spaceless, and matches source.link_suffixes    # noqa: E501
def _good_link(url: str, source: FeedSource) -> str | None:
    url = url.strip()
    if url.startswith("http://"):
        url = "https://" + url[7:]
    parts = urlsplit(url)
    host = parts.hostname or ""
    ok = (
        parts.scheme == "https"
        and len(url) <= 500
        and " " not in url
        and any(host == s or host.endswith("." + s) for s in source.link_suffixes)
    )
    return url if ok else None


# Returns the entry's alternate/default <link href> attribute, or falls back to its <id> text.
def _atom_link(entry) -> str:
    for c in entry:
        if _local(c.tag) == "link" and c.attrib.get("rel") in (None, "alternate"):
            href = c.attrib.get("href")
            if href:
                return href
    return _child_text(entry, "id")


# parse_feed safely parses RSS or Atom XML with defusedxml (raising FeedError on bad or unsafe input), caps processing at 40 entries, and returns normalized RawItem records with cleaned titles/excerpts, allowlisted URLs, and UTC dates clamped to now—skipping any entry missing a valid link or title.   # noqa: E501
def parse_feed(xml_text: str, source: FeedSource, now: datetime | None = None) -> list[RawItem]:
    now = now or datetime.now(UTC)
    try:
        root = ElementTree.fromstring(xml_text.encode("utf-8"))
    except (ElementTree.ParseError, DefusedXmlException, ValueError) as exc:
        raise FeedError("Feed is not valid, safe XML.") from exc

    entries = [e for e in root.iter() if _local(e.tag) in ("item", "entry")]
    items: list[RawItem] = []
    for entry in entries[:40]:
        is_atom = _local(entry.tag) == "entry"
        link = _atom_link(entry) if is_atom else _child_text(entry, "link")
        url = _good_link(link, source)
        title = clean_text(_child_text(entry, "title"), 300)
        if not url or not title:
            continue
        body = _child_text(entry, "summary" if is_atom else "description")
        date = _child_text(entry, "published" if is_atom else "pubDate") or _child_text(
            entry, "updated"
        )
        published = min(parse_date(date, now), now)
        items.append(
            RawItem(
                source.kind, source.name, title, url, clean_text(body, EXCERPT_CHARS), published
            )
        )
    return items
