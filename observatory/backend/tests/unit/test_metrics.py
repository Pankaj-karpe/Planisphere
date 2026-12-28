from prometheus_client import generate_latest

from app.core.metrics import route_template


class _Route:
    def __init__(self, path: object) -> None:
        self.path = path


def test_route_template_uses_the_pattern_not_the_real_path():
    assert route_template({"route": _Route("/api/v1/stories/{slug}")}) == "/api/v1/stories/{slug}"


def test_unknown_or_hostile_routes_collapse_to_one_label():
    assert route_template({}) == "unmatched"
    assert route_template({"route": _Route(None)}) == "unmatched"
    assert route_template({"route": _Route("x" * 500)}) == "unmatched"


def test_requests_are_counted_without_leaking_real_paths(client):
    client.get("/api/v1/definitely-not-a-route-12345")
    client.get("/api/v1/health")  # health checks are deliberately not counted
    text = generate_latest().decode()
    assert "observatory_http_requests_total" in text
    assert "definitely-not-a-route" not in text  # no unbounded labels
    assert 'route="unmatched"' in text
    assert "/api/v1/health" not in text
