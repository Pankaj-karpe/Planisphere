"""
The small hand-curated table of ~12 major showers. Showers repeat every year,
so dates are (month, day), not full dates. A shower that spans New Year
(like the Quadrantids' neighbours) has end_month < start_month; the sky
service handles that wrap-around.
"""

from sqlalchemy import CheckConstraint, Float, Integer, SmallInteger, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class MeteorShower(TimestampMixin, Base):
    __tablename__ = "meteor_showers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    iau_code: Mapped[str | None] = mapped_column(String(3), unique=True)  # "PER", "GEM"

    start_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    start_day: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    peak_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    peak_day: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    end_month: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    end_day: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    # Zenithal Hourly Rate: the ideal-sky meteors per hour. Real counts are lower.
    zhr: Mapped[int | None] = mapped_column(SmallInteger)
    radiant_ra_deg: Mapped[float] = mapped_column(Float, nullable=False)
    radiant_dec_deg: Mapped[float] = mapped_column(Float, nullable=False)
    velocity_km_s: Mapped[float | None] = mapped_column(Float)
    parent_body: Mapped[str | None] = mapped_column(String(80))  # e.g. a comet
    notes: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint(
            "start_month BETWEEN 1 AND 12 AND peak_month BETWEEN 1 AND 12 "
            "AND end_month BETWEEN 1 AND 12",
            name="months_valid",
        ),
        CheckConstraint(
            "start_day BETWEEN 1 AND 31 AND peak_day BETWEEN 1 AND 31 AND end_day BETWEEN 1 AND 31",
            name="days_valid",
        ),
        CheckConstraint("zhr IS NULL OR zhr >= 0", name="zhr_non_negative"),
        CheckConstraint(
            "radiant_ra_deg >= 0 AND radiant_ra_deg < 360 "
            "AND radiant_dec_deg >= -90 AND radiant_dec_deg <= 90",
            name="radiant_range",
        ),
    )

    def __repr__(self) -> str:
        return f"<MeteorShower {self.slug!r}>"
