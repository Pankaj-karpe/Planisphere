"""Embeds stories that have no vector yet. Run: make wonder-embed"""

import asyncio

from app.workers.tasks.embed_content import run_once
from scripts._common import log, setup_script_logging

if __name__ == "__main__":
    setup_script_logging()
    log.info("Result: %s", asyncio.run(run_once()))
