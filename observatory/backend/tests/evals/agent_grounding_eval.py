"""
Live evaluation: asks the REAL model a few sky questions and checks that the
times and angles in its answers appear in the tool results. It spends tokens.

Run:  docker compose -f docker-compose.yml -f docker-compose.dev.yml --profile app \
        run --rm backend -m tests.evals.agent_grounding_eval
Needs GEMINI_API_KEY in .env and `make data-ephemeris` done.
"""

import asyncio

from openai import AsyncOpenAI

from app.agent.grounding import ungrounded_claims
from app.agent.orchestrator import run_agent
from app.agent.tools.base import ToolContext
from app.config import get_settings
from app.core.cache import Cache
from app.db.session import create_engine, create_session_factory

QUESTIONS = [
    "What planets can I see tonight and when is the best time to look?",
    "When does the Moon rise tonight and how bright is it?",
    "Is the Orion Nebula worth looking at tonight? Where is it in the sky?",
]
PUNE = (18.5, 73.9)


async def _noop(tin: int, tout: int) -> None:
    return None


async def main() -> None:
    settings = get_settings()
    key = settings.llm_api_key.get_secret_value() if settings.llm_api_key else ""
    if not key:
        raise SystemExit("Set llm_api_key first.")
    client = AsyncOpenAI(api_key=key, base_url=str(settings.llm_base_url).rstrip("/"))
    engine = create_engine(settings)
    cache = Cache()
    await cache.connect(settings.redis_url.get_secret_value())
    ctx = ToolContext(create_session_factory(engine), cache, PUNE)

    failures = 0
    for question in QUESTIONS:
        answer, tool_outputs = "", []
        async for event in run_agent(
            client=client,
            model=settings.llm_model,
            max_tokens=settings.agent_max_output_tokens,
            ctx=ctx,
            messages=[{"role": "user", "content": question}],
            usage_recorder=_noop,
            tool_sink=tool_outputs,
        ):
            if event.name == "text":
                answer += event.data["delta"]
        problems = ungrounded_claims(answer, tool_outputs)
        used_tools = bool(tool_outputs)
        failures += bool(problems) or not used_tools
        print(
            f"\nQ: {question}\nTools used: {used_tools}\nUngrounded: {problems or 'none'}\n{answer}"
        )

    await cache.close()
    await engine.dispose()
    await client.close()
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
