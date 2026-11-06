"""Configuration from environment variables only. Secrets are SecretStr so they never show up in
repr(), logs or error pages."""

from enum import StrEnum
from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Environment(StrEnum):
    DEV = "dev"
    TEST = "test"
    PROD = "prod"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="", case_sensitive=False, extra="ignore")

    luibui_env: Environment = Environment.DEV
    database_url: SecretStr
    """postgresql+psycopg://user:password@host:5432/db"""
    db_pool_size: int = 5
    health_db_timeout_seconds: float = 2.0
    master_key: SecretStr | None = None
    """32 random bytes, base64. HKDF derives the key that encrypts the per-project data keys and
    other stored secrets (S2-7). Never replace it without the rotation in SECURITY.md: every
    stored file would become unreadable."""
    master_key_id: str = "k1"
    """ID of MASTER_KEY in stored ciphertexts (``v1:<keyId>:…``). Rotation: new MASTER_KEY with a
    new ID, the old one into MASTER_KEYS_ALT, then ``python -m luibui_api.schluessel_migration``."""
    master_keys_alt: SecretStr | None = None
    """Older master keys that may only decrypt, ``<keyId>:<base64>`` comma-separated."""
    register_signing_key: SecretStr | None = None
    nachpruefung: bool = True
    """Nightly re-check of published versions (S4-7); off in tests, which call it directly."""
    """Ed25519 private key (32-byte seed, base64) that signs published versions (S4-2). Like
    MASTER_KEY it must be kept in a second place: without it no new version can be signed with
    the key that installed packages trust."""
    storage_root: Path = Path("/projects")
    scratch_root: Path = Path("/scratch")
    """Shared with the worker: uploads are unpacked to ``<scratch_root>/<job-id>`` for the scan."""
    upload_max_bytes: int = 60 * 1024 * 1024
    """Request body limit for uploads (ZIP 50 MB or selection 50 MB plus multipart overhead)."""
    account_quota_bytes: int = 500 * 1024 * 1024
    versions_per_project: int = 10
    quickscans_per_ip_and_day: int = 3
    quickscan_queue_max: int = 20
    """Waiting quick scans; beyond that new ones get 503 instead of piling up (threat model T20)."""

    annahme_offen: bool = False
    """Registration, uploads and quick scans. Stays off in production until the worker has no
    internet access and client IPs behind the proxy are trusted (docs/log.md, 2026-09-27)."""
    app_origin: str = "https://app.luibui.com"
    api_origin: str = "https://api.luibui.com"
    """Where webhooks are sent (S5-8)."""
    """The only origin whose cookie-authenticated, state-changing requests are accepted (CSRF)."""
    bearer_only_hosts: frozenset[str] = frozenset({"api.luibui.com"})
    """Hosts that accept only Bearer tokens; session cookies are ignored there (rule 11)."""
    smtp_host: str = "mail.agenturserver.de"
    smtp_port: int = 587
    smtp_user: str = "noreply@luibui.com"
    smtp_password: SecretStr | None = None
    """Without it the contact form answers 503 and names the e-mail address instead."""
    kontakt_an: str = "hallo@luibui.com"
    email_bestaetigung_pflicht: bool = True
    """Checks in the developer area need a confirmed e-mail (the quick scan does not)."""
    paypal_client_id: str | None = None
    paypal_secret: SecretStr | None = None
    paypal_modus: str = "live"
    """live or sandbox; a key pair only works for one of them."""
    paypal_webhook_id: str | None = None
    kontakt_pro_ip_und_stunde: int = 5
    session_days: int = 14
    session_cookie_secure: bool = True
    login_max_attempts: int = 10
    """Failed logins per e-mail address and per client within ``login_window_seconds``."""
    login_window_seconds: int = 900

    @property
    def is_prod(self) -> bool:
        return self.luibui_env is Environment.PROD


@lru_cache
def get_settings() -> Settings:
    return Settings()  # values come from the environment
