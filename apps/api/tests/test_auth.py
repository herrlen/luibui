"""S2-6: registration, login, sessions, TOTP, API tokens and the owner check."""

import pytest
from sqlalchemy import create_engine, text

from luibui_api.auth import COOKIE
from luibui_api.routes.auth import REGISTRIERT

from .conftest import Api, totp_code

pytestmark = pytest.mark.db

PW = "ein-langes-passwort"


def login(api: Api, email: str, passwort: str = PW, **extra: str):  # type: ignore[no-untyped-def]
    c = api.client()
    return c, c.post("/api/v1/auth/anmelden", json={"email": email, "passwort": passwort, **extra})


# --- registration and login ------------------------------------------------------------------


def test_register_answers_without_a_session_and_login_sets_host_only_cookie(api: Api) -> None:
    c = api.client()
    r = c.post("/api/v1/auth/registrieren", json={"email": " Anna@Example.org ", "passwort": PW})
    assert r.status_code == 202 and "set-cookie" not in r.headers
    assert c.get("/api/v1/auth/ich").status_code == 401
    r = c.post("/api/v1/auth/anmelden", json={"email": "anna@example.org", "passwort": PW})
    assert r.json()["email"] == "anna@example.org"
    cookie = r.headers["set-cookie"]
    assert cookie.startswith(f"{COOKIE}=")
    assert "Domain" not in cookie and "domain" not in cookie
    for attr in ("HttpOnly", "Secure", "Path=/", "SameSite=lax"):
        assert attr in cookie
    assert c.get("/api/v1/auth/ich").json()["email"] == "anna@example.org"


@pytest.mark.parametrize(
    "body",
    [
        {"email": "anna@example.org", "passwort": "kurz"},
        {"email": "kein-at-zeichen", "passwort": PW},
        {"email": "a@b", "passwort": PW},
        {"email": "anna@example.org", "passwort": "x" * 257},
    ],
)
def test_register_validation(api: Api, body: dict[str, str]) -> None:
    assert api.client().post("/api/v1/auth/registrieren", json=body).status_code == 422


def test_registration_does_not_reveal_known_addresses(
    api: Api, monkeypatch: pytest.MonkeyPatch, _migrated: str
) -> None:
    """SEC-11: same answer; the known address gets a mail instead of a second account."""
    from luibui_api.routes import auth

    gesendet: list[str] = []
    monkeypatch.setattr(auth, "schon_registriert_mail", gesendet.append)
    auth.registrierung_limiter.cache_clear()
    api.user("anna@example.org")
    neu = api.client().post(
        "/api/v1/auth/registrieren", json={"email": "bert@example.org", "passwort": PW}
    )
    for _ in range(5):
        alt = api.client().post(
            "/api/v1/auth/registrieren",
            json={"email": "ANNA@example.org", "passwort": "ein-anderes-passwort"},
        )
        assert (alt.status_code, alt.json()) == (neu.status_code, neu.json()) == (202, REGISTRIERT)
        assert "set-cookie" not in alt.headers
    assert gesendet == ["anna@example.org"] * 3  # limited per address
    engine = create_engine(_migrated)
    with engine.connect() as conn:
        anzahl = conn.execute(text("SELECT count(*) FROM users")).scalar_one()
    engine.dispose()
    assert anzahl == 2
    assert login(api, "anna@example.org")[1].status_code == 200  # the old password still works


def test_password_is_stored_as_argon2(api: Api, _migrated: str) -> None:
    api.user("anna@example.org")
    engine = create_engine(_migrated)
    with engine.connect() as conn:
        stored = conn.execute(text("SELECT password_hash FROM users")).scalar_one()
        session_hash = conn.execute(text("SELECT secret_hash FROM sessions")).scalar_one()
    engine.dispose()
    assert stored.startswith("$argon2id$")
    assert PW not in stored
    assert len(session_hash) == 64


def test_login_upgrades_a_hash_with_old_argon2_parameters(api: Api, _migrated: str) -> None:
    from argon2 import PasswordHasher

    api.user("anna@example.org")
    alt = PasswordHasher(time_cost=1, memory_cost=8192, parallelism=1).hash(PW)
    engine = create_engine(_migrated)
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET password_hash = :h"), {"h": alt})
    assert login(api, "anna@example.org")[1].status_code == 200
    with engine.connect() as conn:
        neu = conn.execute(text("SELECT password_hash FROM users")).scalar_one()
    engine.dispose()
    assert neu != alt and neu.startswith("$argon2id$") and "m=65536" in neu
    assert login(api, "anna@example.org")[1].status_code == 200


def test_login_logout(api: Api) -> None:
    api.user("anna@example.org")
    c, r = login(api, "ANNA@example.org")
    assert r.status_code == 200
    assert c.get("/api/v1/auth/ich").status_code == 200
    assert c.post("/api/v1/auth/abmelden").status_code == 204
    assert c.get("/api/v1/auth/ich").status_code == 401


def test_logout_invalidates_the_session_server_side(api: Api) -> None:
    c = api.user("anna@example.org")
    secret = c.cookies[COOKIE]
    c.post("/api/v1/auth/abmelden")
    replay = api.client()
    replay.cookies.set(COOKIE, secret)
    assert replay.get("/api/v1/auth/ich").status_code == 401


def test_wrong_password_and_unknown_email_look_the_same(api: Api) -> None:
    api.user("anna@example.org")
    _, wrong = login(api, "anna@example.org", "falsches-passwort")
    _, unknown = login(api, "niemand@example.org")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_login_rate_limit(api: Api, monkeypatch: pytest.MonkeyPatch) -> None:
    api.user("anna@example.org")
    for _ in range(10):
        assert login(api, "anna@example.org", "falsches-passwort")[1].status_code == 401
    assert login(api, "anna@example.org")[1].status_code == 429


def test_no_session_no_access(api: Api) -> None:
    assert api.client().get("/api/v1/auth/ich").status_code == 401


def test_forged_cookie(api: Api) -> None:
    c = api.client()
    c.cookies.set(COOKIE, "ausgedacht")
    assert c.get("/api/v1/auth/ich").status_code == 401


# --- CSRF and hosts --------------------------------------------------------------------------


def test_cookie_post_from_foreign_origin_is_refused(api: Api) -> None:
    c = api.user("anna@example.org")
    r = c.post("/api/v1/tokens", json={"name": "x"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_cookie_post_without_origin_needs_same_origin_fetch(api: Api) -> None:
    c = api.user("anna@example.org")
    del c.headers["Origin"]
    assert c.post("/api/v1/tokens", json={"name": "x"}).status_code == 403
    r = c.post("/api/v1/tokens", json={"name": "x"}, headers={"Sec-Fetch-Site": "same-origin"})
    assert r.status_code == 201


def test_api_host_ignores_cookies(api: Api) -> None:
    c = api.user("anna@example.org")
    same = api.client()
    same.cookies.set(COOKIE, c.cookies[COOKIE])
    assert same.get("/api/v1/auth/ich").status_code == 200  # the cookie itself is valid
    other = api.client("https://api.luibui.com")
    other.cookies.set(COOKIE, c.cookies[COOKIE])
    assert other.get("/api/v1/auth/ich").status_code == 401


# --- API tokens ------------------------------------------------------------------------------


def new_token(c, name: str = "ci") -> dict[str, str]:  # type: ignore[no-untyped-def]
    r = c.post("/api/v1/tokens", json={"name": name, "gueltig_tage": 30})
    assert r.status_code == 201, r.text
    return r.json()  # type: ignore[no-any-return]


def test_token_works_on_api_host(api: Api) -> None:
    c = api.user("anna@example.org")
    tok = new_token(c)
    assert tok["token"].startswith("lb_") and tok["prefix"] == tok["token"][:11]
    cli = api.client("https://api.luibui.com")
    r = cli.get("/api/v1/auth/ich", headers={"Authorization": f"Bearer {tok['token']}"})
    assert r.status_code == 200
    assert r.json()["email"] == "anna@example.org"


def test_token_is_shown_once_and_stored_hashed(api: Api, _migrated: str) -> None:
    c = api.user("anna@example.org")
    tok = new_token(c)
    assert "token" not in c.get("/api/v1/tokens").json()[0]
    engine = create_engine(_migrated)
    with engine.connect() as conn:
        stored = conn.execute(text("SELECT token_hash FROM tokens")).scalar_one()
    engine.dispose()
    assert tok["token"] not in stored and len(stored) == 64


def test_revoked_and_expired_tokens(api: Api, _migrated: str) -> None:
    c = api.user("anna@example.org")
    a, b = new_token(c, "a"), new_token(c, "b")
    assert c.delete(f"/api/v1/tokens/{a['id']}").status_code == 204
    engine = create_engine(_migrated)
    with engine.begin() as conn:
        conn.execute(text("UPDATE tokens SET expires_at = now() - interval '1 second'"))
    engine.dispose()
    cli = api.client("https://api.luibui.com")
    for t in (a, b):
        r = cli.get("/api/v1/auth/ich", headers={"Authorization": f"Bearer {t['token']}"})
        assert r.status_code == 401


@pytest.mark.parametrize("header", ["Bearer lb_ausgedacht", "Bearer ", "Basic abc", "lb_x"])
def test_bad_authorization_header(api: Api, header: str) -> None:
    c = api.user("anna@example.org")
    assert c.get("/api/v1/auth/ich", headers={"Authorization": header}).status_code == 401


def test_token_cannot_manage_tokens(api: Api) -> None:
    tok = new_token(api.user("anna@example.org"))
    cli = api.client("https://api.luibui.com")
    headers = {"Authorization": f"Bearer {tok['token']}"}
    assert cli.post("/api/v1/tokens", json={"name": "x"}, headers=headers).status_code == 403
    assert cli.get("/api/v1/tokens", headers=headers).status_code == 403


# --- rule 9: user B never reaches user A's data ----------------------------------------------


def test_b_cannot_see_or_revoke_a_tokens(api: Api) -> None:
    a = api.user("anna@example.org")
    b = api.user("bert@example.org")
    tok = new_token(a)
    assert b.get("/api/v1/tokens").json() == []
    assert b.delete(f"/api/v1/tokens/{tok['id']}").status_code == 404
    assert len(a.get("/api/v1/tokens").json()) == 1
    cli = api.client("https://api.luibui.com")
    r = cli.get("/api/v1/auth/ich", headers={"Authorization": f"Bearer {tok['token']}"})
    assert r.json()["email"] == "anna@example.org"


def test_unknown_id_is_404_too(api: Api) -> None:
    c = api.user("anna@example.org")
    assert c.delete("/api/v1/tokens/00000000-0000-4000-8000-000000000000").status_code == 404
    assert c.delete("/api/v1/tokens/keine-uuid").status_code == 422


# --- TOTP ------------------------------------------------------------------------------------


def enable_totp(c) -> str:  # type: ignore[no-untyped-def]
    setup = c.post("/api/v1/auth/totp/einrichten").json()
    assert setup["uri"].startswith("otpauth://totp/luibui:")
    code = totp_code(setup["secret"])
    assert c.post("/api/v1/auth/totp/bestaetigen", json={"code": code}).json()["totp_aktiv"]
    return setup["secret"]  # type: ignore[no-any-return]


def test_totp_login(api: Api) -> None:
    secret = enable_totp(api.user("anna@example.org"))
    _, r = login(api, "anna@example.org")
    assert r.status_code == 401 and r.json()["detail"]["code"] == "totp_erforderlich"
    _, r = login(api, "anna@example.org", totp="000000")
    assert r.status_code == 401
    c, r = login(api, "anna@example.org", totp=totp_code(secret))
    assert r.status_code == 200
    assert c.get("/api/v1/auth/ich").json()["totp_aktiv"]


def test_totp_needs_confirmation(api: Api) -> None:
    c = api.user("anna@example.org")
    c.post("/api/v1/auth/totp/einrichten")
    assert c.post("/api/v1/auth/totp/bestaetigen", json={"code": "123456"}).status_code == 400
    _, r = login(api, "anna@example.org")
    assert r.status_code == 200  # setup not confirmed, so no second factor yet


def test_totp_secret_is_encrypted(api: Api, _migrated: str) -> None:
    secret = enable_totp(api.user("anna@example.org"))
    engine = create_engine(_migrated)
    with engine.connect() as conn:
        stored = conn.execute(text("SELECT totp_secret_enc FROM users")).scalar_one()
    engine.dispose()
    assert secret.encode() not in bytes(stored)


def test_totp_disable_needs_password_and_code(api: Api) -> None:
    c = api.user("anna@example.org")
    secret = enable_totp(c)
    code = totp_code(secret)
    bad = c.post("/api/v1/auth/totp/deaktivieren", json={"passwort": "falsch", "code": code})
    assert bad.status_code == 400
    ok = c.post("/api/v1/auth/totp/deaktivieren", json={"passwort": PW, "code": code})
    assert ok.status_code == 200 and not ok.json()["totp_aktiv"]


def test_audit_log_has_no_secrets(api: Api, _migrated: str) -> None:
    c = api.user("anna@example.org")
    tok = new_token(c)
    engine = create_engine(_migrated)
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT action, meta::text FROM audit_log")).all()
    engine.dispose()
    actions = {r[0] for r in rows}
    assert {"konto.registriert", "token.erstellt"} <= actions
    dump = repr(rows)
    assert tok["token"] not in dump and PW not in dump


def test_intake_is_closed_by_default(api: Api, monkeypatch: pytest.MonkeyPatch) -> None:
    """Until the worker is isolated, nothing new may come in — but existing accounts work."""
    c = api.user("anna@example.org")
    pid = c.post("/api/v1/projects", json={"name": "p", "typ": "skill"}).json()["id"]
    monkeypatch.delenv("ANNAHME_OFFEN")
    from luibui_api.settings import get_settings

    get_settings.cache_clear()
    new = api.client().post(
        "/api/v1/auth/registrieren", json={"email": "neu@example.org", "passwort": PW}
    )
    assert new.status_code == 503
    upload = c.post(
        f"/api/v1/projects/{pid}/scans", data={"art": "text", "text": "x"}, files={"x": ("", b"")}
    )
    assert upload.status_code == 503
    quick = api.client().post("/api/v1/quickscans", json={"git_url": "https://github.com/a/b"})
    assert quick.status_code == 503
    assert login(api, "anna@example.org")[1].status_code == 200
    assert c.get("/api/v1/auth/ich").status_code == 200


def test_error_format_is_uniform_and_never_echoes_input(api: Api) -> None:
    c = api.client()
    wrong = c.post(
        "/api/v1/auth/anmelden", json={"email": "x@example.org", "passwort": "geheim-123"}
    )
    assert wrong.json() == {
        "detail": {"code": "anmeldung_falsch", "text": "E-Mail-Adresse oder Passwort stimmt nicht"}
    }
    invalid = c.post("/api/v1/auth/registrieren", json={"email": "x", "passwort": "kurz-geheim"})
    assert invalid.status_code == 422
    body = invalid.json()["detail"]
    assert body["code"] == "ungueltige_eingabe" and set(body["felder"]) == {"email", "passwort"}
    assert "kurz-geheim" not in invalid.text
    assert c.get("/api/v1/auth/ich").json()["detail"]["code"] == "nicht_angemeldet"
    assert c.get("/api/auth/ich").status_code == 404  # only /api/v1 exists


def test_local_http_cookie_has_no_host_prefix(api: Api, monkeypatch: pytest.MonkeyPatch) -> None:
    """Browsers drop __Host- cookies without Secure; local http uses a plain name instead."""
    monkeypatch.setenv("SESSION_COOKIE_SECURE", "false")
    from luibui_api.settings import get_settings

    get_settings.cache_clear()
    c = api.client("http://app.localhost:3000")
    c.post("/api/v1/auth/registrieren", json={"email": "lokal@example.org", "passwort": PW})
    r = c.post("/api/v1/auth/anmelden", json={"email": "lokal@example.org", "passwort": PW})
    cookie = r.headers["set-cookie"]
    assert cookie.startswith("luibui_session=") and "Secure" not in cookie
    assert c.get("/api/v1/auth/ich").status_code == 200


# --- SEC-6: each code once, growing waits, a warning mail ---------------------------------------


def test_a_totp_code_works_only_once(api: Api) -> None:
    secret = enable_totp(api.user("anna@example.org"))
    code = totp_code(secret)
    assert login(api, "anna@example.org", totp=code)[1].status_code == 200
    _, wieder = login(api, "anna@example.org", totp=code)
    assert wieder.status_code == 401 and wieder.json()["detail"]["code"] == "totp_falsch"


def test_an_older_code_after_a_newer_one_is_refused(api: Api) -> None:
    import pyotp

    from .conftest import Uhr

    secret = enable_totp(api.user("anna@example.org"))
    Uhr.t += 300
    aelter = pyotp.TOTP(secret).at(Uhr.t - 30)  # still in the window of ±1 step
    neuer = pyotp.TOTP(secret).at(Uhr.t)
    assert login(api, "anna@example.org", totp=neuer)[1].status_code == 200
    assert login(api, "anna@example.org", totp=aelter)[1].status_code == 401


def test_wrong_codes_bring_growing_waits_and_a_mail(
    api: Api, monkeypatch: pytest.MonkeyPatch
) -> None:
    from luibui_api import zweifaktor

    gewarnt: list[int] = []
    monkeypatch.setattr(zweifaktor, "_warnung", lambda user, anzahl: gewarnt.append(anzahl))
    secret = enable_totp(api.user("anna@example.org"))
    for _ in range(zweifaktor.FREI):
        assert login(api, "anna@example.org", totp="000000")[1].status_code == 401
    assert gewarnt == [5]
    _, gesperrt = login(api, "anna@example.org", totp=totp_code(secret))
    assert gesperrt.status_code == 429  # even the right code waits
    assert zweifaktor.wartezeit(6) == 2 * zweifaktor.wartezeit(5)  # type: ignore[operator]
    assert zweifaktor.wartezeit(40).total_seconds() == zweifaktor.MAX_WARTEN_SEKUNDEN  # type: ignore[union-attr]


def test_the_wait_ends_and_the_right_code_resets_the_count(
    api: Api, monkeypatch: pytest.MonkeyPatch, _migrated: str
) -> None:
    from luibui_api import zweifaktor

    monkeypatch.setattr(zweifaktor, "_warnung", lambda user, anzahl: None)
    secret = enable_totp(api.user("anna@example.org"))
    for _ in range(zweifaktor.FREI):
        login(api, "anna@example.org", totp="000000")
    engine = create_engine(_migrated)
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET totp_gesperrt_bis = now() - interval '1 second'"))
    assert login(api, "anna@example.org", totp=totp_code(secret))[1].status_code == 200
    with engine.connect() as conn:
        row = conn.execute(text("SELECT totp_fehlversuche, totp_gesperrt_bis FROM users")).one()
    engine.dispose()
    assert tuple(row) == (0, None)


# --- SEC-7: strangers cannot lock an account out of its known devices --------------------------


def _anmelden(c, passwort: str = PW):  # type: ignore[no-untyped-def]
    return c.post("/api/v1/auth/anmelden", json={"email": "anna@example.org", "passwort": passwort})


def test_failed_logins_of_others_do_not_lock_a_known_device(api: Api) -> None:
    anna = api.user("anna@example.org")  # logged in once: the browser is known now
    assert "luibui_geraet" in anna.cookies
    for i in range(12):  # an attacker from many addresses
        _anmelden(api.client(ip=f"203.0.113.{i}"), "falsches-passwort")
    fremd = api.client(ip="198.51.100.7")
    assert _anmelden(fremd).status_code == 429  # an unknown device waits
    assert _anmelden(anna).status_code == 200  # the known one does not


def test_a_known_device_still_has_its_own_limit_and_a_forged_one_counts_as_unknown(
    api: Api,
) -> None:
    anna = api.user("anna@example.org")
    for _ in range(10):
        assert _anmelden(anna, "falsches-passwort").status_code == 401
    assert _anmelden(anna).status_code == 429
    gefaelscht = api.client(ip="198.51.100.8")
    wert = anna.cookies["luibui_geraet"]
    gefaelscht.cookies.set("luibui_geraet", wert[:-4] + "0000", path="/api/v1/auth")
    for i in range(10):
        _anmelden(api.client(ip=f"203.0.113.{i}"), "falsches-passwort")
    assert _anmelden(gefaelscht).status_code == 429


def test_device_cookie_is_scoped_and_strict(api: Api) -> None:
    api.user("anna@example.org")
    _, r = login(api, "anna@example.org")
    geraet = next(h for h in r.headers.get_list("set-cookie") if h.startswith("luibui_geraet="))
    for attr in ("HttpOnly", "Secure", "Path=/api/v1/auth", "SameSite=strict"):
        assert attr in geraet
