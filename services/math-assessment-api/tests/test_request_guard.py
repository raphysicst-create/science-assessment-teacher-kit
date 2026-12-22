"""Check that limits follow the visitor and that only good answers are cached."""

import uuid

import pytest
from fastapi.testclient import TestClient

from app import main
from app.main import app
from app.request_guard import BUCKET_LIMITS, SlidingWindowLimiter, request_bucket


@pytest.fixture
def limits(monkeypatch):
    monkeypatch.setattr(main, "limiter", SlidingWindowLimiter())
    monkeypatch.setitem(BUCKET_LIMITS, "detail", 5)
    return BUCKET_LIMITS


def visitor(address: str) -> TestClient:
    return TestClient(app, headers={"x-forwarded-for": address})


def test_reading_many_different_items_uses_one_allowance(science_demo, limits) -> None:
    client = visitor("203.0.113.7")

    codes = [client.get(f"/api/v1/assessment-items/{n:028x}").status_code for n in range(8)]

    assert codes == [404] * 5 + [429] * 3
    blocked = client.get(f"/api/v1/cases/{1:024x}/detail")
    assert blocked.status_code == 429
    assert blocked.headers["retry-after"] == "60"
    assert blocked.headers["cache-control"] == "no-store"
    # Searching stays open, and so does everything for the next visitor.
    assert client.get("/api/v1/references").status_code == 200
    assert visitor("203.0.113.8").get(f"/api/v1/assessment-items/{1:028x}").status_code == 404


def test_every_public_route_has_a_limit() -> None:
    paths = {route.path for route in app.routes if route.path.startswith("/api/v1/")}

    assert {request_bucket(path) for path in paths} == set(BUCKET_LIMITS)


def test_limiter_forgets_addresses_after_the_window(monkeypatch) -> None:
    now = [1000.0]
    monkeypatch.setattr("app.request_guard.time.monotonic", lambda: now[0])
    guard = SlidingWindowLimiter()
    for number in range(50):
        assert guard.allow(f"visitor-{number}", limit=1)
    assert not guard.allow("visitor-0", limit=1)

    now[0] += 61
    assert guard.allow("visitor-0", limit=1)
    assert set(guard._entries) == {"visitor-0"}


def test_deployed_answers_are_cached_and_errors_are_not(science_demo, monkeypatch) -> None:
    client = visitor(str(uuid.uuid4()))
    assert client.get("/api/v1/meta").headers["cache-control"] == "no-store"

    monkeypatch.setenv("VERCEL", "1")
    good = client.get("/api/v1/references", params={"limit": 1})
    assert good.headers["cache-control"] == "public, max-age=300"
    assert "max-age=86400" in good.headers["vercel-cdn-cache-control"]
    for response in (
        client.get(f"/api/v1/assessment-items/{1:028x}"),
        client.get("/api/v1/references", params={"unit": "99"}),
        client.post("/api/v1/visitors"),
        client.get("/api/health"),
    ):
        assert response.headers["cache-control"] == "no-store"
        assert "vercel-cdn-cache-control" not in response.headers
