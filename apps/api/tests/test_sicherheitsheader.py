"""SEC-12: security headers on API responses."""

import pytest

from .conftest import Api

pytestmark = pytest.mark.db


def test_every_answer_has_the_security_headers(api: Api) -> None:
    r = api.client().get("/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer"
    assert r.headers["strict-transport-security"] == "max-age=31536000; includeSubDomains"
    assert r.headers["x-robots-tag"] == "noindex, nofollow"
    assert r.headers["content-security-policy"].startswith("default-src 'none'")
    assert "no-store" not in r.headers.get("cache-control", "")
    fehler = api.client().get("/api/v1/gibt-es-nicht")
    assert fehler.status_code == 404 and fehler.headers["x-content-type-options"] == "nosniff"
    assert fehler.headers["x-robots-tag"] == "noindex, nofollow"


def test_authenticated_answers_are_never_cached(api: Api) -> None:
    a = api.user("anna@example.org")
    r = a.get("/api/v1/auth/ich")
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    token = a.post("/api/v1/tokens", json={"name": "ci"}).json()["token"]
    c = api.client(base_url="https://api.luibui.com")
    r = c.get("/api/v1/projects", headers={"Authorization": f"Bearer {token}"})
    assert r.headers["cache-control"] == "no-store"
    assert r.headers.get_list("cache-control") == ["no-store"]  # not twice
