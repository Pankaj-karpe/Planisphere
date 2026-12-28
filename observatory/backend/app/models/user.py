"""
User accounts (login arrives in Section 9; the table is created now).

Security design:
  * We NEVER store passwords. `password_hash` will hold an Argon2 hash.
  * UUID primary keys, not 1, 2, 3...: attackers can't guess other users' ids.
  * Emails are stored lowercase (enforced by the database) so "A@x.com" and
    "a@x.com" can't become two accounts.
  * __repr__ never prints the hash.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin
from app.db.types import TIMESTAMPTZ


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()")
    )
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, server_default="user")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    last_login_at: Mapped[datetime | None] = mapped_column(TIMESTAMPTZ)

    __table_args__ = (
        CheckConstraint("email = lower(email)", name="email_lowercase"),
        CheckConstraint("role IN ('user', 'admin')", name="role_valid"),
    )

    def __repr__(self) -> str:
        return f"<User {self.id}>"  # no email, no hash
