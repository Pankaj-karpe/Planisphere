import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.core.errors import UnauthorizedError
from app.core.security import (
    AUDIENCE,
    ISSUER,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

SECRET = "unit-test-secret-that-is-long-enough-000"


async def test_password_roundtrip():
    stored = await hash_password("correct horse battery")
    assert stored != "correct horse battery"
    assert await verify_password(stored, "correct horse battery")
    assert not await verify_password(stored, "wrong password!!")


async def test_missing_user_never_verifies():
    assert not await verify_password(None, "anything at all")


def test_token_roundtrip():
    user_id = uuid.uuid4()
    assert decode_access_token(create_access_token(user_id, SECRET, 5), SECRET) == user_id


def _claims(**overrides):
    now = datetime.now(UTC)
    claims = {
        "sub": str(uuid.uuid4()),
        "iat": now,
        "exp": now + timedelta(minutes=5),
        "iss": ISSUER,
        "aud": AUDIENCE,
    }
    claims.update(overrides)
    return claims


@pytest.mark.parametrize(
    "token",
    [
        "garbage",
        "",
        jwt.encode(_claims(), "another-secret-that-is-long-enough-1", algorithm="HS256"),
        jwt.encode(
            _claims(exp=datetime.now(UTC) - timedelta(minutes=5)), SECRET, algorithm="HS256"
        ),
        jwt.encode(_claims(aud="someone-else"), SECRET, algorithm="HS256"),
        jwt.encode(_claims(iss="evil"), SECRET, algorithm="HS256"),
        jwt.encode(_claims(sub="not-a-uuid"), SECRET, algorithm="HS256"),
        jwt.encode(_claims(), None, algorithm="none"),  # the "alg: none" trick
        "x" * 5000,
    ],
)
def test_bad_tokens_rejected(token):
    with pytest.raises(UnauthorizedError):
        decode_access_token(token, SECRET)
