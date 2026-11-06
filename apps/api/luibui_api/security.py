"""Password hashing, random secrets and TOTP.

Passwords: Argon2id. Session and API tokens: 256-bit random, stored as SHA-256 (decided with Len
on 2026-09-26 — Argon2 on every request would let a few bad requests exhaust the API's memory).
"""

import hashlib
import hmac
import secrets
import time
import uuid

import pyotp
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from luibui_api.storage import keyring
from luibui_api.storage.crypto import DecryptionError, unwrap_key, wrap_key

PASSWORD_MIN = 12
PASSWORD_MAX = 256
TOKEN_PREFIX = "lb_"  # noqa: S105 - public marker in front of every API token, not a secret

_hasher = PasswordHasher()
# Verified against when the e-mail is unknown, so both cases take the same time.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    """True when the hash was made with other (older, weaker) Argon2 parameters than today's."""
    try:
        return _hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


def new_secret() -> str:
    """256 random bits, URL-safe."""
    return secrets.token_urlsafe(32)


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def new_api_token() -> str:
    return TOKEN_PREFIX + new_secret()


# --- TOTP ------------------------------------------------------------------------------------


def new_totp_secret() -> str:
    return pyotp.random_base32()


def totp_context(user_id: uuid.UUID) -> str:
    return f"totp:{user_id}"


def encrypt_totp_secret(user_id: uuid.UUID, secret: str) -> bytes:
    return wrap_key(keyring(), secret.encode(), totp_context(user_id))


def decrypt_totp_secret(user_id: uuid.UUID, encrypted: bytes) -> str | None:
    try:
        return unwrap_key(keyring(), encrypted, totp_context(user_id)).decode()
    except DecryptionError:
        return None


def totp_uri(secret: str, email: str) -> str:
    return pyotp.TOTP(secret).provisioning_uri(name=email, issuer_name="luibui")


def _jetzt() -> float:
    """Seconds since the epoch; tests replace it with their own clock."""
    return time.time()


def totp_schritt(secret: str, code: str, nach: int | None = None) -> int | None:
    """The 30-second step whose code ``code`` is (now, one before, one after), or None.

    Steps up to and including ``nach`` (the last accepted one) do not count: each code works
    once, and no older code after a newer one (SEC-6).
    """
    code = code.strip().replace(" ", "")
    if len(code) != 6 or not code.isdigit():
        return None
    totp = pyotp.TOTP(secret)
    jetzt = int(_jetzt() // totp.interval)
    for schritt in (jetzt, jetzt - 1, jetzt + 1):
        if nach is not None and schritt <= nach:
            continue
        if hmac.compare_digest(totp.generate_otp(schritt), code):
            return schritt
    return None
