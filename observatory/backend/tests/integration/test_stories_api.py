"""Needs Postgres with migration 0004 applied (make migrate)."""

import pytest


def test_list_shape(client):
    body = client.get("/api/v1/stories?limit=3").json()
    assert set(body) == {"items", "total", "limit", "offset"}
    for item in body["items"]:
        assert item["source_url"].startswith("https://")
        assert "ai_written" in item["labels"]


@pytest.mark.parametrize("query", ["limit=0", "limit=99", "offset=-1", "kind=reddit"])
def test_bad_parameters_are_rejected(client, query):
    assert client.get(f"/api/v1/stories?{query}").status_code == 422


def test_unknown_story_is_404(client):
    assert client.get("/api/v1/stories/does-not-exist").status_code == 404


@pytest.mark.parametrize("slug", ["Bad_Slug", "x--y", "a" * 81])
def test_bad_slugs_are_rejected(client, slug):
    assert client.get(f"/api/v1/stories/{slug}").status_code == 422
