"""The only way project files are written or read (CLAUDE.md rule 10).

AES-256-GCM with one data key per project, encrypted with a key derived from ``MASTER_KEY``.
Never plaintext on the volume, never file contents in logs.
"""

import base64
import binascii
import uuid
from functools import lru_cache

from luibui_api.settings import get_settings
from luibui_api.storage.blobs import BlobStore, new_storage_key
from luibui_api.storage.crypto import (
    KEY_BYTES,
    KEY_ID,
    DecryptionError,
    Keyring,
    derive_key,
    new_data_key,
    unwrap_key,
    wrap_key,
)

__all__ = [
    "BlobStore",
    "DecryptionError",
    "Keyring",
    "blob_store",
    "hmac_key",
    "keyring",
    "master_key",
    "new_storage_key",
    "parse_old_keys",
    "project_data_key",
]


def parse_master_key(value: str) -> bytes:
    """``MASTER_KEY`` is 32 random bytes, base64-encoded (``openssl rand -base64 32``)."""
    try:
        key = base64.b64decode(value, validate=True)
    except binascii.Error:
        raise ValueError("MASTER_KEY ist kein gültiges Base64") from None
    if len(key) != KEY_BYTES:
        raise ValueError(f"MASTER_KEY muss {KEY_BYTES} Byte lang sein")
    return key


def master_key() -> bytes:
    secret = get_settings().master_key
    if secret is None:
        raise RuntimeError("MASTER_KEY ist nicht gesetzt")
    return parse_master_key(secret.get_secret_value())


def parse_old_keys(value: str) -> dict[str, bytes]:
    """``MASTER_KEYS_ALT``: older master keys as ``<keyId>:<base64>``, comma-separated."""
    keys: dict[str, bytes] = {}
    for eintrag in filter(None, (e.strip() for e in value.split(","))):
        key_id, _, wert = eintrag.partition(":")
        if not KEY_ID.fullmatch(key_id) or key_id in keys:
            raise ValueError("MASTER_KEYS_ALT: ungültige oder doppelte Schlüssel-ID")
        keys[key_id] = parse_master_key(wert)
    return keys


def keyring() -> Keyring:
    """The current master key (``MASTER_KEY``, ID ``MASTER_KEY_ID``) and the older ones."""
    s = get_settings()
    current_id = s.master_key_id or "k1"
    if not KEY_ID.fullmatch(current_id):
        raise ValueError("MASTER_KEY_ID: nur a-z und 0-9, höchstens 16 Zeichen")
    alt = s.master_keys_alt.get_secret_value() if s.master_keys_alt is not None else ""
    keys = parse_old_keys(alt)
    keys.pop(current_id, None)
    return Keyring(current_id, {current_id: master_key(), **keys})


def hmac_key(purpose: str) -> bytes:
    """Key for an HMAC (e.g. ``geraet``), derived from the current master key."""
    return derive_key(master_key(), purpose)


@lru_cache
def blob_store() -> BlobStore:
    return BlobStore(get_settings().storage_root)


def project_data_key(project_id: uuid.UUID, data_key_enc: bytes | None) -> tuple[bytes, bytes]:
    """Return ``(data_key, data_key_enc)``, creating the key if the project has none yet.

    The caller stores ``data_key_enc`` on the project when it was newly created.
    """
    if data_key_enc is not None:
        return unwrap_key(keyring(), data_key_enc, str(project_id)), data_key_enc
    data_key = new_data_key()
    return data_key, wrap_key(keyring(), data_key, str(project_id))
