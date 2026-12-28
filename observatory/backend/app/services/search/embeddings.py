"""Turns text into vectors through the same OpenAI-compatible provider."""

import logging
import math
from typing import Any

from app.models.story import EMBEDDING_DIM

log = logging.getLogger(__name__)


# uardrail check that a returned vector is a list of length EMBEDDING_DIM containing only finite numbers   # noqa: E501
def _valid(vec: object) -> bool:
    return (
        isinstance(vec, list)
        and len(vec) == EMBEDDING_DIM
        and all(isinstance(x, int | float) and math.isfinite(x) for x in vec)
    )


# embed_texts sends each input string as-is (without parsing numbers or physics values inside the text) to an OpenAI-compatible embeddings endpoint—first requesting dimensions=EMBEDDING_DIM and falling back once to provider defaults if that call fails—converts the returned embeddings into Python list[list[float]], and validates both alignment (len(vectors) == len(texts)) and vector integrity (_valid, checking exact EMBEDDING_DIM length and finite numeric values) before returning the vectors, or logging a warning and returning None so the pipeline can degrade safely when the output is unusable.    # noqa: E501
async def embed_texts(client: Any, model: str, texts: list[str]) -> list[list[float]] | None:
    """Returns one vector per text, or None if the provider's answer is not usable."""
    for kwargs in ({"dimensions": EMBEDDING_DIM}, {}):
        try:
            resp = await client.embeddings.create(model=model, input=texts, **kwargs)
        except Exception as exc:  # some providers reject 'dimensions'
            log.warning("embed_failed", extra={"error_type": type(exc).__name__})
            continue
        vectors = [list(d.embedding) for d in resp.data]
        if len(vectors) == len(texts) and all(_valid(v) for v in vectors):
            return vectors
        log.warning("embed_bad_shape")
    return None
