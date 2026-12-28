import asyncio
import logging

import httpx
from openai import AsyncOpenAI

from app.config import get_settings
from app.core.cache import Cache, build_key
from app.db.session import create_engine, create_session_factory
from app.services.stories.ingest import run_ingest
from app.workers.celery_app import celery_app

log = logging.getLogger(__name__)
UA = "ObservatoryApp/0.1 (personal learning project)"


# Ye user-facing reader nahi hai; ye background ingestion job hai jo feeds collect, dedupe, rewrite, tag aur DB mein store karta hai.   # noqa: E501
async def run_once() -> dict[str, int | str]:
    settings = get_settings()
    key = settings.llm_api_key.get_secret_value() if settings.llm_api_key else ""
    if not key:
        return {"skipped": "LLM_API_KEY is not set"}
    engine = create_engine(settings)
    cache = Cache()
    await cache.connect(settings.redis_url.get_secret_value())
    llm = AsyncOpenAI(api_key=key, base_url=str(settings.llm_base_url).rstrip("/"), timeout=45.0)
    lock = build_key(
        "wonder-lock"
    )  # ye Redis key ko namespaced/prefixed key banata hai (jaise <prefix>:wonder-lock) taaki collisions na hon.   # noqa: E501
    try:
        if await cache.set_if_absent(lock, 1200) is not True:
            return {"skipped": "another run is active"}
        try:
            async with httpx.AsyncClient(timeout=20.0, headers={"User-Agent": UA}) as http:
                # run_ingest : pehle collect + dedupe (fresh) hota hai aur phir bachi hui daily quota (room) ke hisaab se hi rewrite chalta hai.   # noqa: E501
                result = await run_ingest(
                    settings=settings, factory=create_session_factory(engine), llm=llm, http=http
                )
            log.info("daily_wonder_done", extra=result)
            return dict(
                result
            )  # Isse story content nahi balki ingestion run ke counters (fetched, new, created, skipped) milte hain.   # noqa: E501
        finally:
            await cache.delete(lock)
    finally:
        await llm.close()
        await cache.close()
        await engine.dispose()


# Ye result Celery backend/logs mein jaata hai;
@celery_app.task(name="stories.daily_wonder", soft_time_limit=900, time_limit=960)
def daily_wonder() -> dict[str, int | str]:
    return asyncio.run(run_once())
