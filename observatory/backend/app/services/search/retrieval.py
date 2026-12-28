"""
Concept search. Plain text matching for now (titles and summaries).
Meaning-based search with pgvector arrives with Daily Wonder (Section 13).
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import concept_repo
from app.schemas.graph import SearchHit


async def search_concepts(session: AsyncSession, text: str, limit: int) -> list[SearchHit]:
    rows = await concept_repo.search(session, text, limit)
    return [SearchHit.model_validate(r) for r in rows]
