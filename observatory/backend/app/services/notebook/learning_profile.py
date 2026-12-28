"""What the user has observed, derived from their log. Pure maths in build_profile()."""

import uuid
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.units import utc_now
from app.repositories import log_repo
from app.repositories.log_repo import ProfileRow
from app.services.notebook.conditions_snapshot import PLANET_KEYS

ACTIVITY_DAYS = 120


@dataclass(frozen=True)
class Profile:
    total: int
    days_observed: int
    last_at: datetime | None
    objects: dict[str, tuple[str, int]]  # key -> (display name, times observed)
    kinds: dict[str, int]  # kind -> number of DISTINCT objects
    equipment: dict[str, int]  # equipment kind (or "unrecorded") -> observations
    activity: dict[str, int]  # ISO date (UTC) -> observations, last 120 days

    def count(self, slug: str) -> int:
        return self.objects.get(slug, ("", 0))[1]

    def seen(self, slug: str) -> bool:
        return self.count(slug) > 0


def kind_for(slug: str | None, db_kinds: Mapping[str, str]) -> str:
    if slug is None:
        return "other"
    if slug == "moon":
        return "moon"
    if slug in PLANET_KEYS:
        return "planet"
    return db_kinds.get(slug, "other")


def build_profile(rows: Sequence[ProfileRow], db_kinds: Mapping[str, str], today: date) -> Profile:
    objects: dict[str, tuple[str, int]] = {}
    kind_of_key: dict[str, str] = {}
    equipment: Counter[str] = Counter()
    activity: Counter[str] = Counter()
    days: set[date] = set()
    last: datetime | None = None
    for r in rows:
        key = r.slug or f"name:{r.name.lower()[:80]}"
        name, count = objects.get(key, (r.name, 0))
        objects[key] = (name, count + 1)
        kind_of_key[key] = kind_for(r.slug, db_kinds)
        equipment[r.equipment_kind or "unrecorded"] += 1
        day = r.observed_at.date()
        days.add(day)
        if 0 <= (today - day).days <= ACTIVITY_DAYS:
            activity[day.isoformat()] += 1
        if last is None or r.observed_at > last:
            last = r.observed_at
    return Profile(
        total=len(rows),
        days_observed=len(days),
        last_at=last,
        objects=objects,
        kinds=dict(Counter(kind_of_key.values())),
        equipment=dict(equipment),
        activity=dict(activity),
    )


async def load_profile(session: AsyncSession, user_id: uuid.UUID) -> Profile:
    rows = await log_repo.profile_rows(session, user_id)
    slugs = {r.slug for r in rows if r.slug and r.slug != "moon" and r.slug not in PLANET_KEYS}
    kinds = await log_repo.object_kinds(session, slugs)
    return build_profile(rows, kinds, utc_now().date())
