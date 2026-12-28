"""Needs Postgres and Redis (make dev) with migration 0005 applied (make migrate)."""

import asyncio
import os
import uuid

import pytest
import redis
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import get_settings
from app.models import User

PASSWORD = "correct horse battery 42"
ENTRY = {
    "object_name": "Moon",
    "object_slug": "moon",
    "observed_at": "2026-12-20T20:00:00+00:00",
    "lat": 18.52,
    "lon": 73.86,
    "notes": "Craters sharp along the terminator.",
    "seeing": 4,
}


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    r = redis.Redis.from_url(os.environ["REDIS_URL"])
    for key in r.scan_iter("obs:v1:rate:*"):
        r.delete(key)
    r.close()


async def _delete(email: str) -> None:
    engine = create_async_engine(get_settings().database_url.get_secret_value())
    async with engine.begin() as conn:
        await conn.execute(delete(User).where(User.email == email))  # cascades to logs
    await engine.dispose()


def _make_user(client):
    email = f"nb-{uuid.uuid4().hex[:12]}@example.com"
    assert (
        client.post(
            "/api/v1/auth/register", json={"email": email, "password": PASSWORD}
        ).status_code
        == 201
    )
    token = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD}).json()[
        "access_token"
    ]
    return email, {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def users(client):
    made = [_make_user(client), _make_user(client)]
    yield made
    for email, _ in made:
        asyncio.run(_delete(email))


def test_requires_login(client):
    assert client.get("/api/v1/logs").status_code == 401
    assert client.post("/api/v1/logs", json=ENTRY).status_code == 401
    assert client.get("/api/v1/equipment").status_code == 401


def test_create_list_update_delete(client, users):
    _, h = users[0]
    eq = client.post(
        "/api/v1/equipment", json={"name": "10x50", "kind": "binoculars"}, headers=h
    ).json()
    created = client.post("/api/v1/logs", json={**ENTRY, "equipment_id": eq["id"]}, headers=h)
    assert created.status_code == 201
    body = created.json()
    assert body["equipment"]["kind"] == "binoculars" and "conditions" in body
    listed = client.get("/api/v1/logs", headers=h).json()
    assert listed["total"] == 1
    put = client.put(
        f"/api/v1/logs/{body['id']}",
        json={"notes": "edited", "seeing": 5, "equipment_id": None},
        headers=h,
    )
    assert put.json()["notes"] == "edited" and put.json()["equipment"] is None
    profile = client.get("/api/v1/logs/profile", headers=h).json()
    assert profile["total"] == 1 and profile["suggestions"]
    assert client.delete(f"/api/v1/logs/{body['id']}", headers=h).status_code == 204
    assert client.get(f"/api/v1/logs/{body['id']}", headers=h).status_code == 404


def test_users_cannot_see_or_touch_each_others_entries(client, users):
    (_, a), (_, b) = users
    entry = client.post("/api/v1/logs", json=ENTRY, headers=a).json()
    assert client.get("/api/v1/logs", headers=b).json()["total"] == 0
    assert client.get(f"/api/v1/logs/{entry['id']}", headers=b).status_code == 404
    assert (
        client.put(f"/api/v1/logs/{entry['id']}", json={"notes": "x"}, headers=b).status_code == 404
    )
    assert client.delete(f"/api/v1/logs/{entry['id']}", headers=b).status_code == 404
    assert client.get(f"/api/v1/logs/{entry['id']}", headers=a).status_code == 200


def test_cannot_use_someone_elses_equipment(client, users):
    (_, a), (_, b) = users
    eq = client.post(
        "/api/v1/equipment", json={"name": "Mine", "kind": "telescope"}, headers=a
    ).json()
    assert (
        client.post("/api/v1/logs", json={**ENTRY, "equipment_id": eq["id"]}, headers=b).status_code
        == 404
    )
    assert client.delete(f"/api/v1/equipment/{eq['id']}", headers=b).status_code == 404


def test_bad_input_and_duplicates(client, users):
    _, h = users[0]
    assert client.post("/api/v1/logs", json={**ENTRY, "lat": 99}, headers=h).status_code == 422
    assert (
        client.post(
            "/api/v1/logs", json={**ENTRY, "object_slug": "no-such-object-xyz"}, headers=h
        ).status_code
        == 400
    )
    assert client.get("/api/v1/logs/0", headers=h).status_code == 422
    assert client.get("/api/v1/logs/abc", headers=h).status_code == 422
    body = {"name": "Scope", "kind": "telescope"}
    assert client.post("/api/v1/equipment", json=body, headers=h).status_code == 201
    assert client.post("/api/v1/equipment", json=body, headers=h).status_code == 409
