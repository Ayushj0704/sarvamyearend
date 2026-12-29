"""Signed workspace cookie helpers for lightweight anonymous workspaces."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import uuid

from fastapi import Request, Response

from ..config import APP_SESSION_SECRET, WORKSPACE_COOKIE, WORKSPACE_COOKIE_MAX_AGE

_fallback_secret = secrets.token_hex(32)


def _secret() -> bytes:
    raw = (
        os.getenv("APP_SESSION_SECRET")
        or APP_SESSION_SECRET
        or os.getenv("CANVA_TOKEN_SECRET")
        or _fallback_secret
    )
    return hashlib.sha256(raw.encode("utf-8")).digest()


def _sign(workspace_id: str) -> str:
    return hmac.new(_secret(), workspace_id.encode("ascii"), hashlib.sha256).hexdigest()


def new_workspace_id() -> str:
    return str(uuid.uuid4())


def encode_workspace_cookie(workspace_id: str) -> str:
    return f"{workspace_id}.{_sign(workspace_id)}"


def decode_workspace_cookie(value: str | None) -> str | None:
    if not value or "." not in value:
        return None
    workspace_id, _, signature = value.partition(".")
    try:
        parsed = str(uuid.UUID(workspace_id))
    except Exception:
        return None
    expected = _sign(parsed)
    if not hmac.compare_digest(expected, signature):
        return None
    return parsed


def workspace_from_request(request: Request) -> tuple[str, bool]:
    """Return (workspace_id, is_new) based on the signed cookie."""
    existing = decode_workspace_cookie(request.cookies.get(WORKSPACE_COOKIE))
    if existing:
        return existing, False
    return new_workspace_id(), True


def set_workspace_cookie(response: Response, workspace_id: str, request: Request | None = None) -> None:
    secure = False
    if request is not None:
        forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
        secure = request.url.scheme == "https" or forwarded == "https"
    response.set_cookie(
        key=WORKSPACE_COOKIE,
        value=encode_workspace_cookie(workspace_id),
        max_age=WORKSPACE_COOKIE_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=secure,
        path="/",
    )
