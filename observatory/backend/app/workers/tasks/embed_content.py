import asyncio
import logging

from openai import AsyncOpenAI

from app.config import get_settings
from app.db.session import create_engine, create_session_factory
from app.repositories import story_repo
from app.services.search.embeddings import embed_texts
from app.workers.celery_app import celery_app

log = logging.getLogger(__name__)
BATCH = 20


async def run_once() -> dict[str, int | str]:
    settings = get_settings()
    key = settings.llm_api_key.get_secret_value() if settings.llm_api_key else ""
    if not key or not settings.embedding_model:
        return {"skipped": "set LLM_API_KEY and EMBEDDING_MODEL to enable embeddings"}
    engine = create_engine(settings)
    factory = create_session_factory(engine)
    llm = AsyncOpenAI(
        api_key=key, base_url=str(settings.llm_base_url).rstrip("/"), timeout=45.0
    )  # 45 sec ke baad client timeout dekar app ko hang hone se bachata hai,
    done = 0  # Abhi is run mein kitni stories embed hui hain, uska counter.
    try:
        async with (
            factory() as session
        ):  # DB session kholta hai aur block khatam hote hi apne aap band kar deta hai.
            pending = [
                (s.id, f"{s.title}. {s.summary}")
                for s in await story_repo.without_embedding(session, BATCH)
            ]  # DB se ek baar mein max 20 (BATCH) pending stories laata hai aur un sabko ek hi LLM batch call mein bhejta h   # noqa: E501
        if not pending:
            return {"embedded": 0}
        vectors = await embed_texts(
            llm, settings.embedding_model, [t for _, t in pending]
        )  # Un saari pending stories ke vectors ki list hold karta hai, sirf ek story ki nahi.   # noqa: E501
        if vectors is None:
            return {"skipped": "provider returned unusable embeddings"}
        for (story_id, _), vec in zip(
            pending, vectors, strict=True
        ):  # Har story ki valid vector DB mein save karke done ek se badha deta hai.
            async with factory() as session:
                await story_repo.set_embedding(session, story_id, vec)
            done += 1
        return {"embedded": done}
    finally:
        await llm.close()
        await engine.dispose()


@celery_app.task(name="stories.embed_content", soft_time_limit=300, time_limit=360)
def embed_content() -> dict[str, int | str]:
    return asyncio.run(run_once())
