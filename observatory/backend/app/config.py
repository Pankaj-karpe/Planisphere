"""
All settings in one place, read from environment variables (your .env file).

Why this matters for security:
  * Secrets are SecretStr, so printing/logging a Settings object shows
    "**********" instead of the real value.
  * The app REFUSES TO START with unsafe configuration (placeholder secret,
    CORS "*", http origins in production) instead of running insecurely.
"""

from functools import lru_cache
from typing import Literal, Self

from pydantic import Field, HttpUrl, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# If the production secret contains any of these, someone forgot to change it.
_PLACEHOLDER_MARKERS = ("replace_with", "change_me", "changeme")


def _split_csv(value: str) -> list[str]:
    """'a, b ,c' -> ['a', 'b', 'c'] (ignores empty pieces)."""
    return [item.strip() for item in value.split(",") if item.strip()]


class Settings(BaseSettings):
    # extra="ignore": .env also holds POSTGRES_* and VITE_* variables that the
    # backend doesn't need. Without this, pydantic would raise an error.
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ---------- General ----------
    app_env: Literal["development", "test", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # ---------- Connections (no default for the DB on purpose: fail fast) ----------
    database_url: SecretStr
    redis_url: SecretStr = SecretStr("redis://localhost:6379/0")

    # Optional separate login for migrations (it needs permission to CREATE/ALTER
    # tables; the running API should NOT). In dev, leave it unset: same user for both.
    migration_database_url: SecretStr | None = None

    # ---------- Auth (used from Section 9) ----------
    jwt_secret: SecretStr
    jwt_expire_minutes: int = Field(default=60, ge=5, le=1440)

    # ---------- Web security ----------
    # Stored as plain comma-separated text (matches .env.example) and split
    # by the properties below.
    cors_origins: str = "http://localhost:3000,http://localhost:5173"
    # Hosts the API will answer to. Blocks "Host header" attacks.
    allowed_hosts: str = "localhost,127.0.0.1,backend"
    # Reject request bodies bigger than this (stops memory-exhaustion attacks).
    # Raise it later for photo uploads (Section 14), on that route only if possible.
    max_request_body_bytes: int = Field(default=1_000_000, ge=1_024, le=10_000_000)

    # ---------- OpenAi API (Section 9) ----------
    llm_api_key: SecretStr | None = None
    llm_base_url: HttpUrl = HttpUrl("https://generativelanguage.googleapis.com/v1beta/openai")
    llm_model: str = Field(default="gemini-2.5-flash", pattern=r"^[A-Za-z0-9._:/\-]{1,100}$")
    agent_daily_token_limit: int = Field(default=50_000, ge=0)
    agent_max_output_tokens: int = Field(default=1024, ge=64, le=4096)

    embedding_model: str = Field(default="", pattern=r"^[A-Za-z0-9._:/\-]{0,100}$")
    wonder_max_per_day: int = Field(default=8, ge=1, le=10)
    wonder_llm_delay_seconds: float = Field(default=4.0, ge=0, le=60)

    # ---------- External data sources (must be https, checked below) ----------
    open_meteo_url: HttpUrl = HttpUrl("https://api.open-meteo.com/v1/forecast")
    celestrak_url: HttpUrl = HttpUrl("https://celestrak.org/NORAD/elements/gp.php")
    noaa_kp_url: HttpUrl = HttpUrl(
        "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"
    )

    # ---------- Metrics (Prometheus) ----------
    # Served on a SEPARATE port from the API. The ingress only routes the API port, so
    # /metrics can never be reached from the internet. Prometheus scrapes it inside the cluster.
    metrics_enabled: bool = True
    metrics_host: str = "0.0.0.0"  # noqa: S104  (inside a container; a NetworkPolicy limits who can reach it)
    metrics_port: int = Field(default=9102, ge=1024, le=65535)

    # ---------- Helpers ----------
    @field_validator("log_level", mode="before")
    @classmethod
    def _upper_log_level(cls, value: object) -> object:
        return value.upper() if isinstance(value, str) else value

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        # Browsers send origins without a trailing slash, so strip it.
        return [o.rstrip("/") for o in _split_csv(self.cors_origins)]

    @property
    def allowed_host_list(self) -> list[str]:
        return _split_csv(self.allowed_hosts)

    # ---------- Safety checks that run at startup ----------
    @model_validator(mode="after")
    def _check_security(self) -> Self:

        # We only support the psycopg3 driver. Failing early beats a confusing
        # error from deep inside SQLAlchemy.
        if not self.database_url.get_secret_value().startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL must start with postgresql+psycopg://")

        origins = self.cors_origin_list
        for origin in origins:
            if not origin.startswith(("http://", "https://")) or "*" in origin:
                raise ValueError("CORS_ORIGINS must be explicit http(s) origins, never '*'.")

        hosts = self.allowed_host_list
        if not hosts or any("*" in h for h in hosts):
            raise ValueError("ALLOWED_HOSTS must list explicit hostnames, never '*'.")

        # Stops a bad env var from pointing our server-side requests at
        # internal/plain-http addresses.
        for name in ("open_meteo_url", "celestrak_url", "noaa_kp_url", "llm_base_url"):
            if getattr(self, name).scheme != "https":
                raise ValueError(f"{name.upper()} must use https.")

        if self.is_production:
            secret = self.jwt_secret.get_secret_value()
            if len(secret) < 32 or any(m in secret.lower() for m in _PLACEHOLDER_MARKERS):
                raise ValueError("JWT_SECRET is too short or still a placeholder.")
            if any(not o.startswith("https://") for o in origins):
                raise ValueError("In production, every CORS origin must be https.")
        return self


@lru_cache
def get_settings() -> Settings:
    """Build Settings once and reuse it (reading env vars every call is wasteful)."""
    return Settings()
