import pytest

from app.services.sky.ephemeris import EPHEMERIS_PATH


@pytest.mark.skipif(not EPHEMERIS_PATH.is_file(), reason="no ephemeris")
def test_tonight_endpoint(client):
    response = client.get("/api/v1/sky/tonight?lat=18.52&lon=73.86&date=2026-12-21")
    assert response.status_code == 200
    body = response.json()
    assert body["location"] == {"lat": 18.5, "lon": 73.9}
    times = [item["time"] for item in body["timeline"]]
    assert times == sorted(times)


@pytest.mark.parametrize("query", ["lat=91&lon=0", "lat=nan&lon=0", "lat=0&lon=inf", "lat=0"])
def test_tonight_rejects_bad_input(client, query):
    assert client.get(f"/api/v1/sky/tonight?{query}").status_code == 422
