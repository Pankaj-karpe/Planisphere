"""
Register and log in.

  * Login errors are identical for "no such email" and "wrong password".
  * Per-IP and per-email limits, failing closed if Redis is down.
"""

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.errors import ConflictError, UnauthorizedError
from app.core.rate_limit import enforce_limit, rate_limit
from app.core.security import (
    create_access_token,
    hash_password,
    needs_rehash,
    verify_password,
)
from app.core.units import utc_now
from app.dependencies import CacheDep, SettingsDep
from app.models import User
from app.schemas.user import LoginRequest, RegisterRequest, TokenResponse, UserOut

router = APIRouter()


@router.post(
    "/register",
    status_code=201,
    response_model=UserOut,
    dependencies=[Depends(rate_limit("register", 5, 3600, fail_closed=True))],
)
async def register(body: RegisterRequest, request: Request) -> UserOut:
    password_hash = await hash_password(body.password)
    async with request.app.state.session_factory() as session:
        user = User(email=body.email, password_hash=password_hash)
        session.add(user)
        try:
            await session.commit()
        except IntegrityError as exc:
            await session.rollback()
            raise ConflictError("Could not create this account.") from exc
        return UserOut.model_validate(user)


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit("login-ip", 20, 900, fail_closed=True))],
)
async def login(
    body: LoginRequest, request: Request, cache: CacheDep, settings: SettingsDep
) -> TokenResponse:
    await enforce_limit(cache, "login-email", body.email, 8, 900, fail_closed=True)

    async with request.app.state.session_factory() as session:
        user = await session.scalar(select(User).where(User.email == body.email))
        stored = user.password_hash if user is not None and user.is_active else None
        if not await verify_password(stored, body.password) or user is None:
            raise UnauthorizedError("Incorrect email or password.")

        user.last_login_at = utc_now()
        if needs_rehash(user.password_hash):
            user.password_hash = await hash_password(body.password)
        await session.commit()
        user_id = user.id

    token = create_access_token(
        user_id, settings.jwt_secret.get_secret_value(), settings.jwt_expire_minutes
    )
    return TokenResponse(access_token=token, expires_in=settings.jwt_expire_minutes * 60)
