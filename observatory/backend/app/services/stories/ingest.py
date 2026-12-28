"""
The Daily Wonder pipeline: fetch -> dedupe -> rewrite -> tag -> store.

Limits: at most `wonder_max_per_day` stories per UTC day, at most a few model attempts beyond
that, and a pause between model calls so a free tier is not exhausted.
"""

import asyncio
import logging
import re
from collections import deque
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any

import httpx
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import Settings
from app.core.units import utc_now
from app.repositories import concept_repo, story_repo
from app.services.stories.arxiv_client import fetch_arxiv
from app.services.stories.dedupe import is_near_duplicate, url_hash
from app.services.stories.feeds import FEEDS, RawItem, fetch_text, parse_feed
from app.services.stories.rewriter import RewriteOut, rewrite
from app.services.stories.tagger import build_matchers, find_concepts, object_candidates

log = logging.getLogger(__name__)
PER_SOURCE = 6


# each source ke separate queue banti hai of RawItem -> round robin se her queue se ek-ek RawItem nikalta hai -> un RawItem ki mixed list banti hai -> this list is used next for dedupe -> rewrite -> tag -> store    # noqa: E501
def interleave(batches: list[list[RawItem]], per_source: int = PER_SOURCE) -> list[RawItem]:
    """Newest first within each source, then take turns so no single source dominates."""
    queues = [
        deque(sorted(b, key=lambda i: i.published, reverse=True)[:per_source]) for b in batches
    ]
    out: list[RawItem] = []
    while any(queues):
        for q in queues:
            if q:
                out.append(q.popleft())
    return out


# list[RawItem] = 1 source ke items.  list[list[RawItem]] = sab sources ke alag-alag dabbe i.e a batch     # noqa: E501
# collect har source (NASA, ESA, arXiv wagaira) se alag-alag list[RawItem] dabbe fetch karke batches (list[list[RawItem]]) mein rakhta hai—aur agar koi ek source fail ho jaye to warning log karke baaki sources ko bachaye rakhta hai—taaki interleave un dabbon ko alag-alag pehchan sake, har ek ko newest-first trim kare, aur round-robin tareeke se nikaal kar unhe flatten karke ek single mixed list[RawItem] ([NASA_1, ESA_1, arXiv_1, ...]) return kare jo aage dedupe -> rewrite -> tag -> store mein jaati hai.    # noqa: E501
async def collect(http: httpx.AsyncClient) -> list[RawItem]:
    batches: list[list[RawItem]] = []
    for source in FEEDS:
        try:
            batches.append(parse_feed(await fetch_text(http, source.url), source))
        except Exception as exc:
            log.warning(
                "feed_failed", extra={"source": source.kind, "error_type": type(exc).__name__}
            )
    try:
        batches.append(await fetch_arxiv(http))
    except Exception as exc:
        log.warning("feed_failed", extra={"source": "arxiv", "error_type": type(exc).__name__})
    return interleave(batches)


def make_slug(title: str, digest: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60].strip("-") or "story"
    return f"{base}-{digest[:6]}"


def to_values(item: RawItem, out: RewriteOut, digest: str) -> dict[str, Any]:
    return {
        "slug": make_slug(out.title, digest),
        "title": out.title,
        "summary": out.summary,
        "known": out.known,
        "speculated": out.speculated,
        "source_kind": item.kind,
        "source_name": item.source_name,
        "source_url": item.url,
        "url_hash": digest,
        "original_title": item.title[:300],
        "published_at": item.published,
        "ai_written": True,
        "status": "published",
    }


# interleave saare sources ke items ko mix karta hai aur dedupe purane hashes/near-duplicates ko chhaant kar fresh list banata hai (sort nahi), phir loop bachi hui daily quota (room = wonder_max_per_day - count_today) ke hisaab se fresh stories ko LLM rewrite ke liye bhejta hai—jabki fetched, new, created, aur skipped story tags nahi balki run counters hain (seen key nahi hoti), aur asli tags DB mein find_concepts aur existing_object_slugs se save hote hain.    # noqa: E501
async def run_ingest(
    *,
    settings: Settings,
    factory: async_sessionmaker[AsyncSession],
    llm: Any,
    http: httpx.AsyncClient,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    now: datetime | None = None,
) -> dict[str, int]:
    _ = now or utc_now()
    stats = {"fetched": 0, "new": 0, "created": 0, "skipped": 0}
    items = await collect(http)
    stats["fetched"] = len(items)

    async with factory() as session:
        room = settings.wonder_max_per_day - await story_repo.count_today(session)
        known = await story_repo.existing_hashes(session, [url_hash(i.url) for i in items])
        seen_titles = await story_repo.recent_titles(session)
        concepts = await concept_repo.list_concepts(session)
    matchers = build_matchers((c.slug, c.title) for c in concepts)

    fresh: list[RawItem] = []
    for item in items:
        if url_hash(item.url) in known or is_near_duplicate(item.title, seen_titles):
            continue
        seen_titles.append(item.title)
        fresh.append(item)
    stats["new"] = len(fresh)
    if room <= 0:
        return stats

    for attempts, item in enumerate(fresh):
        if stats["created"] >= room or attempts >= room * 2 + 2:
            break

        out = await rewrite(llm, settings.llm_model, item)
        if out is None:
            stats["skipped"] += 1
        else:
            blob = f"{item.title} {item.text} {out.summary}"
            digest = url_hash(item.url)
            async with factory() as session:
                objects = await story_repo.existing_object_slugs(session, object_candidates(blob))
                saved = await story_repo.insert_story(
                    session, to_values(item, out, digest), find_concepts(blob, matchers), objects
                )
            stats["created" if saved else "skipped"] += 1
        await sleep(settings.wonder_llm_delay_seconds)
    return stats
