import pytest
from pydantic import ValidationError

from app.config import Settings


def test_liveness_ok(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_security_headers_present(client):
    response = client.get("/api/v1/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["cache-control"] == "no-store"
    assert "x-request-id" in response.headers
    assert "server" not in response.headers


def test_unknown_route_returns_generic_error(client):
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "http_404"
    assert "request_id" in error


def test_bad_host_header_rejected(client):
    response = client.get("/api/v1/health", headers={"host": "evil.example"})
    assert response.status_code == 400


def test_oversized_body_rejected(client):
    too_big = b"x" * 1_000_001  # default limit is 1,000,000 bytes
    response = client.post("/api/v1/health", content=too_big)
    assert response.status_code == 413


def test_hostile_request_id_is_replaced(client):
    response = client.get("/api/v1/health", headers={"X-Request-ID": "bad id\r\nX: y"})
    assert response.headers["x-request-id"] != "bad id\r\nX: y"


def _prod_settings(**overrides):
    values = {
        "app_env": "production",
        "database_url": "postgresql+psycopg://a:b@db:5432/x",
        "jwt_secret": "k3J9xQ2mV8pL5nR7tY1wZ4cB6dF0gH3sA9uE2iO5",
        "cors_origins": "https://observatory.example.com",
        "allowed_hosts": "observatory.example.com",
        "_env_file": None,
    }
    values.update(overrides)
    return Settings(**values)


def test_production_accepts_good_config():
    assert _prod_settings().is_production


def test_production_rejects_placeholder_secret():
    with pytest.raises(ValidationError):
        _prod_settings(jwt_secret="replace_with_a_long_random_string_xxxxxx")


def test_cors_wildcard_rejected():
    with pytest.raises(ValidationError):
        _prod_settings(cors_origins="*")


def test_production_requires_https_origins():
    with pytest.raises(ValidationError):
        _prod_settings(cors_origins="http://observatory.example.com")


def test_ready_reports_database(client):
    body = client.get("/api/v1/health/ready").json()
    assert body["checks"]["database"] == "ok"
