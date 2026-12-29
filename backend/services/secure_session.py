"""Encrypted, signed cookie payloads for backend-only OAuth sessions."""

from __future__ import annotations

import base64
import hashlib
import json
from typing import Any

from cryptography.fernet import Fernet, InvalidToken


class SessionCipherError(ValueError):
    """Raised when an encrypted session payload cannot be opened."""


def _fernet(secret: str) -> Fernet:
    cleaned = str(secret or "").strip()
    if len(cleaned) < 16:
        raise SessionCipherError("Session secret is not configured.")
    key = base64.urlsafe_b64encode(hashlib.sha256(cleaned.encode("utf-8")).digest())
    return Fernet(key)


def encrypt_json(payload: dict[str, Any], secret: str) -> str:
    """Encrypt a JSON object for an HttpOnly cookie value."""
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode(
        "utf-8"
    )
    return _fernet(secret).encrypt(raw).decode("ascii")


def decrypt_json(token: str, secret: str) -> dict[str, Any]:
    """Decrypt a cookie value, raising SessionCipherError when invalid."""
    if not isinstance(token, str) or not token.strip():
        raise SessionCipherError("Session cookie is empty.")
    try:
        raw = _fernet(secret).decrypt(token.strip().encode("ascii"))
    except (InvalidToken, ValueError, TypeError):
        raise SessionCipherError("Session cookie is invalid or expired.") from None
    try:
        payload = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        raise SessionCipherError("Session cookie is invalid.") from None
    if not isinstance(payload, dict):
        raise SessionCipherError("Session cookie is invalid.")
    return payload
