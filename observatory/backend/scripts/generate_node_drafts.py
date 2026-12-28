"""
Asks the LLM to DRAFT concept pages for a human to review. It never publishes anything:
every file is written with `reviewed: false`, so the app labels it "AI-written".

  * Only nodes without a content file are drafted; existing files are never overwritten.
  * Output is checked (length, no HTML) before it is saved.
  * --limit and --delay keep you inside a free tier's rate limits.

Review loop: read the draft, compare it with the sources, fix it, then change the
front matter to `reviewed: true` and run `make graph-seed`.

Run:  make graph-drafts
"""

import argparse
import asyncio

from openai import AsyncOpenAI

from app.config import get_settings
from scripts._common import log, setup_script_logging
from scripts.seed_graph import (
    CONTENT_DIR,
    EdgeSeed,
    NodeSeed,
    load_edges,
    load_nodes,
    load_sources,
    unsafe_markdown,
    validate,
)

FRONT = "---\nreviewed: false\nai_drafted: true\n---\n\n"
LEVELS = {1: "beginner", 2: "curious reader", 3: "advanced beginner"}
SYSTEM = (
    "You write short, accurate astronomy explainers for a learning app. "
    "You only state well-established facts, use round numbers, and leave out anything "
    "you are unsure about. You never invent sources, quotes, names or dates."
)


def build_prompt(node: NodeSeed, learned: list[str]) -> str:
    known = ", ".join(learned) if learned else "nothing yet"
    return (
        "Write a concept page for an astronomy learning app.\n"
        f"Title: {node.title}\n"
        f"One-line summary: {node.summary}\n"
        f"Audience: {LEVELS[node.level]}.\n"
        f"The reader has already learned: {known}.\n\n"
        "Format: Markdown only. No HTML, no links, no images. Use exactly these headings:\n"
        "## In one line\n## What it is\n## Why it matters\n## Known vs. speculated\n\n"
        "Under 'Known vs. speculated' write two short bullet lists, 'Known' (measured or "
        "directly observed) and 'Speculated' (still debated or predicted). If a list would "
        "be empty, write 'Nothing major'.\n"
        "Length: 250 to 400 words. Short sentences. Define jargon the first time you use it."
    )


def clean(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):  # some models wrap the answer in a code fence
        lines = text.split("\n")[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


async def main_async(limit: int, delay: float) -> None:
    settings = get_settings()
    key = settings.llm_api_key.get_secret_value() if settings.llm_api_key else ""
    if not key:
        raise SystemExit("Set LLM_API_KEY in .env first.")
    nodes, edges, sources = load_nodes(), load_edges(), load_sources()
    validate(nodes, edges, sources)

    title_of = {n.slug: n.title for n in nodes}
    needs: dict[str, list[str]] = {}
    for e in edges:
        if isinstance(e, EdgeSeed) and e.type == "requires":
            needs.setdefault(e.frm, []).append(title_of[e.to])

    pending = [n for n in nodes if not (CONTENT_DIR / n.folder / f"{n.slug}.md").exists()]
    log.info("%d concepts have no page yet. Drafting up to %d.", len(pending), limit)

    client = AsyncOpenAI(api_key=key, base_url=str(settings.llm_base_url).rstrip("/"))
    failures = 0
    written = 0
    try:
        for node in pending[:limit]:
            if failures >= 2:
                log.warning("Two failures in a row: stopping (rate limit?). Try again later.")
                break
            try:
                response = await client.chat.completions.create(
                    model=settings.llm_model,
                    max_tokens=900,
                    temperature=0.3,
                    messages=[
                        {"role": "system", "content": SYSTEM},
                        {"role": "user", "content": build_prompt(node, needs.get(node.slug, []))},
                    ],
                )
                text = clean(response.choices[0].message.content or "")
            except Exception as exc:
                failures += 1
                log.warning("%s: model call failed (%s)", node.slug, type(exc).__name__)
                continue
            if not 400 <= len(text) <= 6000 or unsafe_markdown(text):
                failures += 1
                log.warning("%s: draft rejected (bad length or unsafe content)", node.slug)
                continue
            failures = 0
            path = CONTENT_DIR / node.folder / f"{node.slug}.md"
            path.parent.mkdir(parents=True, exist_ok=True)
            try:
                with path.open("x", encoding="utf-8") as handle:  # "x": never overwrite
                    handle.write(FRONT + text + "\n")
            except FileExistsError:
                continue
            written += 1
            log.info("Drafted %s", path.relative_to(CONTENT_DIR))
            await asyncio.sleep(delay)
    finally:
        await client.close()
    log.info("Wrote %d draft(s). Review them before setting reviewed: true.", written)


def main() -> None:
    setup_script_logging()
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--delay", type=float, default=4.0, help="seconds between calls")
    args = parser.parse_args()
    asyncio.run(main_async(max(1, min(args.limit, 50)), max(0.0, args.delay)))


if __name__ == "__main__":
    main()
