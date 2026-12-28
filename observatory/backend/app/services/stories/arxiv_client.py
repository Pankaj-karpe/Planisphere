"""arXiv astro-ph Atom feed. One request per run (arXiv asks for at most one every 3 seconds)."""
# This module makes one filtered, newest-first API request to arXiv for up to 15 metadata entries across four astrophysics categories, respecting a 3-second cooldown between calls (enforced by the caller, not a 3-second download duration) rather than downloading PDFs. parse_feed then converts that XML bundle into in-memory RawItem records for the ingestion layer to deduplicate, rewrite, or store.    # noqa: E501

import httpx

from app.services.stories.feeds import FeedSource, RawItem, fetch_text, parse_feed

ARXIV = FeedSource("arxiv", "arXiv astro-ph", "https://export.arxiv.org/api/query", ("arxiv.org",))
_QUERY = {
    "search_query": "cat:astro-ph.HE OR cat:astro-ph.SR OR cat:astro-ph.GA OR cat:astro-ph.EP",
    "sortBy": "submittedDate",
    "sortOrder": "descending",
    "max_results": "15",
}


async def fetch_arxiv(client: httpx.AsyncClient) -> list[RawItem]:
    return parse_feed(await fetch_text(client, ARXIV.url, _QUERY), ARXIV)
