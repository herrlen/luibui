"""Worker configuration from environment variables."""

import logging
import socket
from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

log = logging.getLogger(__name__)

MAX_JOB_TIMEOUT_SECONDS = 300
"""Hard upper limit per job (Konzept §8: timeout 5 min), whatever the job row says."""


class WorkerSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="", case_sensitive=False, extra="ignore")

    worker_database_url: SecretStr | None = None
    """Login of the role ``luibui_worker`` (migration 0015, ADR-003): only the tables it needs."""
    database_url: SecretStr | None = None
    """Fallback with the owner's login, until the role is rolled out. Logged as a warning."""
    scratch_root: Path = Path("/scratch")
    worker_id: str = Field(default_factory=socket.gethostname, max_length=100)
    poll_interval_seconds: float = 2.0
    kill_grace_seconds: float = 5.0
    stale_grace_seconds: int = 60
    max_result_bytes: int = 20 * 1024 * 1024
    osv_db: Path = Path("/rules/osv")
    osv_max_age_hours: float = 24.0
    osv_refresh: bool = True
    malware_db: Path = Path("/rules/malware/sha256.bin")
    malware_max_age_hours: float = 24.0
    malware_refresh: bool = True

    @model_validator(mode="after")
    def _eine_datenbank(self) -> "WorkerSettings":
        if self.worker_database_url is None and self.database_url is None:
            raise ValueError("WORKER_DATABASE_URL (oder DATABASE_URL) fehlt")
        return self

    def db_url(self) -> str:
        if self.worker_database_url is not None:
            return self.worker_database_url.get_secret_value()
        if self.database_url is None:
            raise ValueError("WORKER_DATABASE_URL fehlt")
        log.warning("WORKER_DATABASE_URL not set: using DATABASE_URL with all privileges (ADR-003)")
        return self.database_url.get_secret_value()


@lru_cache
def get_settings() -> WorkerSettings:
    return WorkerSettings()  # values come from the environment
