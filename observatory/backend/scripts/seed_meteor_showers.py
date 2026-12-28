"""
Loads data/seed/meteor_showers.json into the `meteor_showers` table.
Every entry is validated first (real calendar dates, sane coordinates).
Idempotent: upserts by slug.

Run:  make seed
"""

import asyncio
import calendar
import json
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert

from app.config import get_settings
from app.db.session import create_engine, create_session_factory
from app.models import MeteorShower
from scripts._common import DATA_DIR, log, setup_script_logging

SEED_FILE = DATA_DIR / "seed" / "meteor_showers.json"


class ShowerSeed(BaseModel):
    model_config = ConfigDict(extra="forbid")  # a typo'd field name is an error, not ignored

    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=64)
    name: str = Field(min_length=1, max_length=80)
    iau_code: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    start_month: int = Field(ge=1, le=12)
    start_day: int = Field(ge=1, le=31)
    peak_month: int = Field(ge=1, le=12)
    peak_day: int = Field(ge=1, le=31)
    end_month: int = Field(ge=1, le=12)
    end_day: int = Field(ge=1, le=31)
    zhr: int | None = Field(default=None, ge=0)
    radiant_ra_deg: float = Field(ge=0, lt=360)
    radiant_dec_deg: float = Field(ge=-90, le=90)
    velocity_km_s: float | None = Field(default=None, gt=0, lt=100)
    parent_body: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _real_dates(self) -> Self:
        # 2024 is a leap year, so Feb 29 is accepted; Feb 30 or Apr 31 are not.
        for prefix in ("start", "peak", "end"):
            month, day = getattr(self, f"{prefix}_month"), getattr(self, f"{prefix}_day")
            if day > calendar.monthrange(2024, month)[1]:
                raise ValueError(f"{self.slug}: {prefix} date {month}/{day} does not exist")
        return self


def load_showers() -> list[ShowerSeed]:
    data = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    showers = [ShowerSeed.model_validate(item) for item in data["showers"]]
    slugs = [s.slug for s in showers]
    if len(slugs) != len(set(slugs)):
        raise ValueError("Duplicate slug in meteor_showers.json")
    return showers


async def store(showers: list[ShowerSeed]) -> None:
    engine = create_engine(get_settings())
    factory = create_session_factory(engine)
    try:
        async with factory() as session:
            rows = [s.model_dump() for s in showers]
            stmt = insert(MeteorShower).values(rows)
            stmt = stmt.on_conflict_do_update(
                index_elements=[MeteorShower.slug],
                set_={col: stmt.excluded[col] for col in rows[0] if col != "slug"}
                | {"updated_at": func.now()},
            )
            await session.execute(stmt)
            await session.commit()
    finally:
        await engine.dispose()


def main() -> None:
    setup_script_logging()
    showers = load_showers()
    asyncio.run(store(showers))
    log.info("Seeded %d meteor showers.", len(showers))


if __name__ == "__main__":
    main()
