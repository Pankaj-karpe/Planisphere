"""
Passwords and login tokens.

Passwords
  * Argon2id (the current recommended algorithm). Never stored in plain text.
  * Hashing is slow ON PURPOSE, so it runs in a thread and at most 3 at once.
    Otherwise a flood of logins could use up the CPU and memory.
  * If the email doesn't exist we still verify against a dummy hash, so the
    response time doesn't reveal which emails have accounts.

Tokens (JWT)
  * Signed with HS256 using JWT_SECRET. We accept ONLY HS256 (this blocks the
    classic "alg: none" trick) and require exp, iat, sub, iss and aud.
  * The user is re-loaded from the database on every request, so disabling an
    account takes effect immediately, not when the token expires.
"""

import asyncio
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select

from app.core.errors import UnauthorizedError
from app.models import User

ISSUER = "observatory"
AUDIENCE = "observatory-api"
ALGORITHM = "HS256"
MAX_TOKEN_CHARS = 2048

_hasher = PasswordHasher()
_DUMMY_HASH = _hasher.hash("a-dummy-password-used-only-for-timing")
_HASH_SLOTS = asyncio.Semaphore(3)


async def hash_password(password: str) -> str:
    async with _HASH_SLOTS:
        return await asyncio.to_thread(_hasher.hash, password)


async def verify_password(stored_hash: str | None, password: str) -> bool:
    """Always does the same amount of work, even when there is no stored hash."""
    target = stored_hash or _DUMMY_HASH
    async with _HASH_SLOTS:
        try:
            matches = await asyncio.to_thread(_hasher.verify, target, password)
        except (VerificationError, InvalidHashError):
            matches = False
    return matches and stored_hash is not None


def needs_rehash(stored_hash: str) -> bool:
    return _hasher.check_needs_rehash(stored_hash)


def create_access_token(user_id: uuid.UUID, secret: str, minutes: int) -> str:
    now = datetime.now(UTC)
    claims = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
        "iss": ISSUER,
        "aud": AUDIENCE,
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(claims, secret, algorithm=ALGORITHM)


def decode_access_token(token: str, secret: str) -> uuid.UUID:
    """Returns the user id, or raises one generic error for ANY problem."""
    if len(token) > MAX_TOKEN_CHARS:
        raise UnauthorizedError("Invalid or expired token.")
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=[ALGORITHM],
            audience=AUDIENCE,
            issuer=ISSUER,
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
            leeway=10,
        )
        return uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError, KeyError, TypeError) as exc:
        raise UnauthorizedError("Invalid or expired token.") from exc


@dataclass(frozen=True)
class CurrentUser:
    id: uuid.UUID
    email: str
    role: str


_bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError()
    settings = request.app.state.settings
    user_id = decode_access_token(credentials.credentials, settings.jwt_secret.get_secret_value())
    # Own short session (not a yield-dependency): streaming responses stay safe.
    async with request.app.state.session_factory() as session:
        row = (
            await session.execute(
                select(User.id, User.email, User.role, User.is_active).where(User.id == user_id)
            )
        ).one_or_none()
    if row is None or not row.is_active:
        raise UnauthorizedError("Invalid or expired token.")
    return CurrentUser(id=row.id, email=row.email, role=row.role)


CurrentUserDep = Annotated[CurrentUser, Depends(get_current_user)]
