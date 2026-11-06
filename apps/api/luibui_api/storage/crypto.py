"""AES-256-GCM for project files and stored secrets (CLAUDE.md rule 10, SECURITY.md).

Key hierarchy: ``MASTER_KEY`` (ENV) is the key-encryption key. It never encrypts anything itself:
HKDF-SHA256 derives one key per purpose from it (``derive_key``). The ``felder`` key encrypts
small secrets (one data key per project or package, TOTP secrets, webhook secrets) in the
format ``v1:<keyId>:<base64url(nonce || ciphertext || tag)>``; the data key encrypts the
project's files. Files are encrypted in 1 MiB chunks so large files never sit in memory at once.
Each chunk has its own nonce (random prefix + counter + last-chunk flag), which makes reordering,
dropping or truncating chunks fail authentication.

Rotation: ``MASTER_KEY_ID`` names the current key, ``MASTER_KEYS_ALT`` keeps older ones for
decrypting only, and ``python -m luibui_api.schluessel_migration`` re-encrypts stored values to
the current key. Files never need re-encrypting: only their wrapped data keys do.
The format before ``v1`` (``LBK1 || nonce || ciphertext``, raw master key) is still read.
"""

import base64
import binascii
import os
import re
from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from functools import lru_cache
from typing import IO

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

KEY_BYTES = 32
CHUNK = 1024 * 1024
_TAG = 16
_NONCE = 12
_KEY_MAGIC = b"LBK1"
"""Legacy format of wrapped values (before v1): read, never written."""
_FILE_MAGIC = b"LBF1"
_PREFIX = 7
_V1 = b"v1"
KEY_ID = re.compile(r"[a-z0-9]{1,16}")


class DecryptionError(Exception):
    """Wrong key, tampered or truncated data. The message never contains plaintext."""


@dataclass(frozen=True, slots=True)
class Keyring:
    """The current master key (``current_id``) and older ones that may only decrypt."""

    current_id: str
    keys: Mapping[str, bytes]

    def __post_init__(self) -> None:
        if self.current_id not in self.keys:
            raise ValueError("der aktuelle Schlüssel fehlt im Schlüsselbund")
        for key_id, key in self.keys.items():
            if not KEY_ID.fullmatch(key_id) or len(key) != KEY_BYTES:
                raise ValueError("ungültiger Schlüssel im Schlüsselbund")

    @property
    def current(self) -> bytes:
        return self.keys[self.current_id]


@lru_cache(maxsize=64)
def derive_key(master_key: bytes, purpose: str) -> bytes:
    """A 256-bit key for one purpose (``felder``, ``geraet`` …), HKDF-SHA256 from the master key."""
    return HKDF(
        algorithm=SHA256(), length=KEY_BYTES, salt=None, info=f"luibui/{purpose}/v1".encode()
    ).derive(master_key)


def new_data_key() -> bytes:
    return AESGCM.generate_key(bit_length=256)


def _aad(kind: bytes, context: str) -> bytes:
    return kind + b":" + context.encode()


def wrap_key(keyring: Keyring, data_key: bytes, context: str) -> bytes:
    """Encrypt a data key or secret with the current master key, bound to ``context``.

    ``context`` names the record it belongs to (project ID, ``totp:<user ID>`` …): a value copied
    to another record or column does not decrypt there.
    """
    key_id = keyring.current_id.encode()
    nonce = os.urandom(_NONCE)
    aead = AESGCM(derive_key(keyring.current, "felder"))
    sealed = aead.encrypt(nonce, data_key, _V1 + b":" + key_id + b":" + context.encode())
    return _V1 + b":" + key_id + b":" + base64.urlsafe_b64encode(nonce + sealed).rstrip(b"=")


def _unwrap_legacy(keyring: Keyring, wrapped: bytes, context: str) -> bytes:
    nonce, ciphertext = wrapped[4:16], wrapped[16:]
    for key in (keyring.current, *(k for k in keyring.keys.values() if k != keyring.current)):
        try:
            return AESGCM(key).decrypt(nonce, ciphertext, _aad(b"dk", context))
        except InvalidTag:
            continue
    raise DecryptionError("Schlüssel passt nicht")


def unwrap_key(keyring: Keyring, wrapped: bytes, context: str) -> bytes:
    if wrapped.startswith(_KEY_MAGIC):
        return _unwrap_legacy(keyring, wrapped, context)
    teile = wrapped.split(b":", 2)
    if len(teile) != 3 or teile[0] != _V1:
        raise DecryptionError("unbekanntes Schlüsselformat")
    key = keyring.keys.get(teile[1].decode("ascii", errors="replace"))
    if key is None:
        raise DecryptionError("unbekannte Schlüssel-ID")
    try:
        roh = base64.urlsafe_b64decode(teile[2] + b"=" * (-len(teile[2]) % 4))
    except (binascii.Error, ValueError):
        raise DecryptionError("Daten verändert") from None
    if len(roh) < _NONCE + _TAG:
        raise DecryptionError("Daten abgeschnitten")
    try:
        return AESGCM(derive_key(key, "felder")).decrypt(
            roh[:_NONCE], roh[_NONCE:], teile[0] + b":" + teile[1] + b":" + context.encode()
        )
    except InvalidTag:
        raise DecryptionError("Schlüssel passt nicht") from None


def needs_rewrap(keyring: Keyring, wrapped: bytes) -> bool:
    """True for the legacy format and for values encrypted with a key other than the current."""
    return not wrapped.startswith(_V1 + b":" + keyring.current_id.encode() + b":")


def _nonce(prefix: bytes, counter: int, last: bool) -> bytes:
    return prefix + counter.to_bytes(4, "big") + (b"\x01" if last else b"\x00")


def encrypt_stream(data_key: bytes, src: IO[bytes], context: str) -> Iterator[bytes]:
    """Yield the encrypted form of ``src``. ``context`` (the storage key) binds blob to record."""
    aead = AESGCM(data_key)
    prefix = os.urandom(_PREFIX)
    aad = _aad(b"file", context)
    yield _FILE_MAGIC + prefix
    counter = 0
    current = src.read(CHUNK)
    while True:
        following = src.read(CHUNK) if current else b""
        last = not following
        yield aead.encrypt(_nonce(prefix, counter, last), current, aad)
        if last:
            return
        counter += 1
        current = following


def decrypt_stream(data_key: bytes, src: IO[bytes], context: str) -> Iterator[bytes]:
    """Yield plaintext chunks. Raises ``DecryptionError`` on any tampering, even at the end."""
    header = src.read(len(_FILE_MAGIC) + _PREFIX)
    if len(header) != len(_FILE_MAGIC) + _PREFIX or not header.startswith(_FILE_MAGIC):
        raise DecryptionError("unbekanntes Dateiformat")
    prefix = header[len(_FILE_MAGIC) :]
    aead = AESGCM(data_key)
    aad = _aad(b"file", context)
    counter = 0
    current = src.read(CHUNK + _TAG)
    if not current:
        raise DecryptionError("Datei abgeschnitten")
    while True:
        following = src.read(CHUNK + _TAG)
        last = not following
        try:
            yield aead.decrypt(_nonce(prefix, counter, last), current, aad)
        except InvalidTag:
            raise DecryptionError("Daten verändert oder abgeschnitten") from None
        if last:
            return
        counter += 1
        current = following
