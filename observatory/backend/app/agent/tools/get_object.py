"""Tool: look up one catalog object (star, nebula, galaxy...) by name or designation."""

import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.agent.tools.base import Tool, ToolContext
from app.models import AstroObject
from app.repositories import object_repo

_DESIGNATION = re.compile(r"^(m|ngc|ic|hip)\s*0*(\d{1,6}[a-z]?)$", re.IGNORECASE)


class GetObjectInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: str = Field(
        pattern=r"^[A-Za-z0-9 .'-]{2,50}$",
        description="Name or catalog number, e.g. 'Sirius', 'M31', 'NGC 1976', 'Orion Nebula'.",
    )


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:80]


def _short(value: Any, limit: int) -> str:
    return str(value)[:limit]


def _object(o: AstroObject) -> dict[str, Any]:
    attrs = o.attributes or {}
    extra: dict[str, Any] = {}
    # Only whitelisted fields, length-capped: catalog text is third-party data.
    if isinstance(attrs.get("spectral_type"), str):
        extra["spectral_type"] = _short(attrs["spectral_type"], 16)
    if isinstance(attrs.get("distance_parsecs"), int | float):
        extra["distance_parsecs"] = attrs["distance_parsecs"]
    if isinstance(attrs.get("common_names"), list):
        extra["common_names"] = [_short(n, 60) for n in attrs["common_names"][:5]]
    return {
        "slug": o.slug,
        "name": o.name,
        "type": o.object_type,
        "ra_deg": round(o.ra_deg, 4) if o.ra_deg is not None else None,
        "dec_deg": round(o.dec_deg, 4) if o.dec_deg is not None else None,
        "magnitude": o.magnitude,
        "constellation": o.constellation,
        "size_major_arcmin": o.size_major_arcmin,
        "catalog_source": o.source,
        **extra,
    }


async def _handle(ctx: ToolContext, args: GetObjectInput) -> dict[str, Any]:
    query = args.query.strip()
    found: list[AstroObject] = []
    async with ctx.session_factory() as session:
        match = _DESIGNATION.match(query)
        if match:
            hit = await object_repo.by_designation(session, match[1].upper(), match[2].upper())
            found = [hit] if hit else []
        if not found and (slug := _slugify(query)):
            hit = await object_repo.get_by_slug(session, slug)
            found = [hit] if hit else list(await object_repo.search(session, query, 5))
        objects = [_object(o) for o in found]
    if not objects:
        return {
            "found": False,
            "hint": "Not in the catalog. Planets are not catalog objects: use get_sky for them.",
        }
    return {"found": True, "objects": objects}


GET_OBJECT = Tool(
    name="get_object",
    description=(
        "Looks up a star, nebula, galaxy or cluster in the catalog (about 13,000 objects) and "
        "returns its coordinates, brightness, constellation and type. It does not say whether the "
        "object is visible tonight: use get_sky for that."
    ),
    input_model=GetObjectInput,
    handler=_handle,
    describe=lambda args: f"Looking up '{args.query}' in the catalog",
    source="OpenNGC + HYG catalogs",
    cache_ttl=3600,  # the catalog barely changes
)
