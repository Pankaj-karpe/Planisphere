"""
Loads the concept graph from data/seed/graph_*.yaml and data/content/**/*.md.

  * Everything is validated BEFORE the database is touched: known slugs, https sources,
    no prerequisite loops, and an arc order that never puts a concept before its prerequisites.
  * Idempotent: run it as often as you like. Content you wrote in data/content/ overwrites
    the database copy. A concept with no content file keeps whatever text it already has.
  * A page is 'reviewed' only if its front matter says `reviewed: true` AND it has text.
  * Markdown containing HTML tags or javascript: is refused.

Run:  make graph-seed          (add --prune to delete concepts that left the YAML)
"""

import argparse
import asyncio
import re
from typing import Literal, NamedTuple

import yaml
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select

from app.config import get_settings
from app.core.units import utc_now
from app.db.session import create_engine, create_session_factory
from app.models import AstroObject, Concept, ConceptEdge, ConceptSource
from app.models.edge import EDGE_TYPES
from app.services.graph.prerequisites import find_cycle
from scripts._common import DATA_DIR, log, setup_script_logging

SEED_DIR = DATA_DIR / "seed"
CONTENT_DIR = DATA_DIR / "content"
SLUG = r"^[a-z0-9]+(-[a-z0-9]+)*$"
MAX_BODY = 20_000
_UNSAFE = re.compile(
    r"<\s*/?\s*(script|iframe|object|embed|style|link|img|svg|form|meta)\b|javascript:",
    re.IGNORECASE,
)

Folder = Literal[
    "stars", "supernovae", "neutron_stars", "pulsars", "black_holes", "gravitational_waves"
]


class SourceSeed(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=3, max_length=200)
    publisher: str = Field(min_length=2, max_length=80)
    url: str = Field(pattern=r"^https://\S+$", max_length=500)


class NodeSeed(BaseModel):
    model_config = ConfigDict(extra="forbid")  # a typo'd field name is an error
    slug: str = Field(pattern=SLUG, max_length=80)
    title: str = Field(min_length=2, max_length=120)
    kind: Literal["concept", "object", "event"]
    level: int = Field(ge=1, le=3)
    arc_order: int | None = Field(default=None, ge=1)
    folder: Folder
    summary: str = Field(min_length=10, max_length=400)
    sources: list[str] = Field(min_length=2)
    object_slug: str | None = Field(default=None, pattern=SLUG, max_length=80)


class EdgeSeed(NamedTuple):
    frm: str
    to: str
    type: str


def unsafe_markdown(text: str) -> bool:
    return bool(_UNSAFE.search(text))


def _load_yaml(name: str) -> dict:
    data = yaml.safe_load((SEED_DIR / name).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{name}: expected a mapping at the top level")
    return data


def load_nodes() -> list[NodeSeed]:
    return [NodeSeed.model_validate(item) for item in _load_yaml("graph_nodes.yaml")["nodes"]]


def load_sources() -> dict[str, SourceSeed]:
    raw = _load_yaml("graph_sources.yaml")["sources"]
    return {key: SourceSeed.model_validate(value) for key, value in raw.items()}


def load_edges() -> list[EdgeSeed]:
    edges: list[EdgeSeed] = []
    for item in _load_yaml("graph_edges.yaml")["edges"]:
        if not (
            isinstance(item, list) and len(item) == 3 and all(isinstance(x, str) for x in item)
        ):
            raise ValueError(f"Bad edge entry: {item!r}")
        edges.append(EdgeSeed(*item))
    return edges


def validate(nodes: list[NodeSeed], edges: list[EdgeSeed], sources: dict[str, SourceSeed]) -> None:
    slugs = [n.slug for n in nodes]
    if len(set(slugs)) != len(slugs):
        raise ValueError("Duplicate node slug")
    known = set(slugs)
    orders = [n.arc_order for n in nodes if n.arc_order is not None]
    if len(set(orders)) != len(orders):
        raise ValueError("Duplicate arc_order")
    for n in nodes:
        if len(set(n.sources)) < 2:
            raise ValueError(f"{n.slug}: needs at least two different sources")
        for sid in n.sources:
            if sid not in sources:
                raise ValueError(f"{n.slug}: unknown source {sid!r}")

    seen: set[EdgeSeed] = set()
    for e in edges:
        if e.type not in EDGE_TYPES:
            raise ValueError(f"Unknown edge type {e.type!r}")
        if e.frm not in known or e.to not in known:
            raise ValueError(f"Edge uses an unknown concept: {e.frm} -> {e.to}")
        if e.frm == e.to:
            raise ValueError(f"Self-loop on {e.frm}")
        if e in seen:
            raise ValueError(f"Duplicate edge {e}")
        seen.add(e)

    requires = [(e.frm, e.to) for e in edges if e.type == "requires"]
    cycle = find_cycle(known, requires)
    if cycle:
        raise ValueError("Prerequisite loop: " + " -> ".join(cycle))
    arc = {n.slug: n.arc_order for n in nodes}
    for a, b in requires:
        ao, bo = arc[a], arc[b]
        if ao is not None and bo is not None and bo >= ao:
            raise ValueError(f"{a} is placed before its prerequisite {b} in the arc")


def read_content(node: NodeSeed) -> tuple[str, bool, bool] | None:
    """Returns (body, reviewed, ai_drafted), or None if the node has no content file."""
    path = CONTENT_DIR / node.folder / f"{node.slug}.md"
    if not path.is_file():
        return None
    raw = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    meta: dict = {}
    body = raw
    if raw.startswith("---\n"):
        end = raw.find("\n---\n", 4)
        if end == -1:
            raise ValueError(f"{path.name}: front matter is not closed")
        loaded = yaml.safe_load(raw[4:end]) or {}
        if not isinstance(loaded, dict):
            raise ValueError(f"{path.name}: front matter must be a mapping")
        meta, body = loaded, raw[end + 5 :]
    body = body.strip()
    if len(body) > MAX_BODY:
        raise ValueError(f"{path.name}: page is too long")
    if unsafe_markdown(body):
        raise ValueError(f"{path.name}: contains HTML or script-like content")
    reviewed = meta.get("reviewed") is True and bool(body)
    ai_drafted = meta.get("ai_drafted", True) is not False
    return body, reviewed, ai_drafted


async def store(
    nodes: list[NodeSeed],
    edges: list[EdgeSeed],
    sources: dict[str, SourceSeed],
    prune: bool,
) -> None:
    engine = create_engine(get_settings())
    factory = create_session_factory(engine)
    try:
        async with factory() as session:
            existing = {c.slug: c for c in (await session.scalars(select(Concept))).all()}
            wanted = [n.object_slug for n in nodes if n.object_slug]
            rows = await session.execute(
                select(AstroObject.slug, AstroObject.id).where(AstroObject.slug.in_(wanted))
            )
            object_ids = {row.slug: row.id for row in rows}
            for n in nodes:
                if n.object_slug and n.object_slug not in object_ids:
                    log.warning(
                        "%s: object %r not in the catalog, link skipped", n.slug, n.object_slug
                    )

            concepts: dict[str, Concept] = {}
            for n in nodes:
                c = existing.get(n.slug) or Concept(slug=n.slug)
                c.title, c.kind, c.level = n.title, n.kind, n.level
                c.summary, c.arc_order = n.summary, n.arc_order
                c.object_id = object_ids.get(n.object_slug) if n.object_slug else None
                content = read_content(n)
                if content is not None:
                    body, reviewed, ai_drafted = content
                    c.body_md, c.ai_drafted = body, ai_drafted
                    if reviewed and c.status != "reviewed":
                        c.reviewed_at = utc_now()
                    if not reviewed:
                        c.reviewed_at = None
                    c.status = "reviewed" if reviewed else "draft"
                elif n.slug not in existing:
                    c.body_md, c.status, c.ai_drafted = "", "draft", True
                session.add(c)
                concepts[n.slug] = c
            await session.flush()
            ids = {slug: c.id for slug, c in concepts.items()}

            await session.execute(
                delete(ConceptSource).where(ConceptSource.concept_id.in_(list(ids.values())))
            )
            for n in nodes:
                for sid in dict.fromkeys(n.sources):
                    s = sources[sid]
                    session.add(
                        ConceptSource(
                            concept_id=ids[n.slug], title=s.title, publisher=s.publisher, url=s.url
                        )
                    )
            await session.execute(delete(ConceptEdge))  # the YAML defines every edge
            for e in edges:
                session.add(ConceptEdge(from_id=ids[e.frm], to_id=ids[e.to], edge_type=e.type))
            if prune:
                await session.execute(delete(Concept).where(Concept.slug.not_in(list(ids))))
            await session.commit()
    finally:
        await engine.dispose()
    log.info("Seeded %d concepts and %d edges.", len(nodes), len(edges))


def main() -> None:
    setup_script_logging()
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--prune", action="store_true", help="delete concepts missing from the YAML"
    )
    args = parser.parse_args()
    nodes, edges, sources = load_nodes(), load_edges(), load_sources()
    validate(nodes, edges, sources)
    asyncio.run(store(nodes, edges, sources, args.prune))


if __name__ == "__main__":
    main()
