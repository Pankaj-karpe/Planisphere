"""Needs Postgres (make dev) with migration 0003 applied (make migrate)."""

import pytest


def test_graph_shape(client):
    body = client.get("/api/v1/graph").json()
    assert set(body) == {"nodes", "edges"}


def test_scale_tool(client):
    items = client.get("/api/v1/graph/scale").json()["items"]
    vy = next(i for i in items if i["slug"] == "vy-canis-majoris")
    assert vy["approximate"] is True and vy["label"] == "approximate"


def test_unknown_concept_is_404(client):
    assert client.get("/api/v1/graph/concepts/does-not-exist").status_code == 404


@pytest.mark.parametrize("slug", ["Bad_Slug", "a" * 81, "x--y"])
def test_bad_slugs_are_rejected(client, slug):
    assert client.get(f"/api/v1/graph/concepts/{slug}").status_code == 422


def test_progress_requires_login(client):
    assert client.get("/api/v1/graph/progress").status_code == 401
    assert client.put("/api/v1/graph/progress/gravity", json={"status": "seen"}).status_code == 401


def test_search_input_is_validated(client):
    assert client.get("/api/v1/graph/search?q=a").status_code == 422
    assert client.get("/api/v1/graph/search?q=%27%3B%20DROP%20TABLE").status_code == 422
