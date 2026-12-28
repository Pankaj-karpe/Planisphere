"""Login and account shapes. Responses never contain password hashes."""

import uuid
from datetime import date
from typing import Literal, Self

from pydantic import ConfigDict, EmailStr, Field, field_validator, model_validator

from app.schemas.common import RequestModel, ResponseModel

# Unlike other requests we do NOT strip whitespace: a password may contain spaces.
_PASSWORD_CONFIG = ConfigDict(extra="forbid", str_strip_whitespace=False)


def _clean_email(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 254:
        raise ValueError("Email is too long.")
    return value


class RegisterRequest(RequestModel):
    model_config = _PASSWORD_CONFIG
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)

    _email = field_validator("email")(_clean_email)

    @model_validator(mode="after")
    def _password_quality(self) -> Self:
        if len(set(self.password)) < 5:
            raise ValueError("Password is too repetitive.")
        if self.password.lower() == self.email.split("@")[0]:
            raise ValueError("Password must not match your email.")
        return self


class LoginRequest(RequestModel):
    model_config = _PASSWORD_CONFIG
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    _email = field_validator("email")(_clean_email)


class TokenResponse(ResponseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"  # noqa: S105
    expires_in: int  # seconds


class UserOut(ResponseModel):
    id: uuid.UUID
    email: str
    role: str


class UsageOut(ResponseModel):
    day: date
    used_tokens: int
    limit_tokens: int
    remaining_tokens: int
