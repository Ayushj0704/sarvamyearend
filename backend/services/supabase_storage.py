"""Private Supabase Storage adapter for AutoAd generated media.

The media bucket is private. Files are uploaded with the backend-only secret
key and served to the browser through short-lived signed URLs or inline data.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Any

import httpx

from ..config import (
    SUPABASE_MEDIA_BUCKET,
    SUPABASE_SIGNED_URL_TTL_SECONDS,
    SUPABASE_URL,
    get_supabase_secret_key,
)

logger = logging.getLogger("autoad")


class StorageError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class StoredMedia:
    path: str
    bucket: str
    mime_type: str
    size_bytes: int
    signed_url: str = ""


def _config() -> tuple[str, str, str]:
    base = (SUPABASE_URL or "").rstrip("/")
    key = get_supabase_secret_key() or ""
    bucket = re.sub(r"[^a-zA-Z0-9._-]", "", SUPABASE_MEDIA_BUCKET or "autoad-media")
    return base, key, bucket


def storage_configured() -> bool:
    base, key, bucket = _config()
    return bool(base and key and bucket)


def _safe_path(path: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._/-]", "-", (path or "").strip().lstrip("/"))
    cleaned = re.sub(r"/+", "/", cleaned)
    if not cleaned or ".." in cleaned.split("/"):
        raise StorageError("Invalid media path.", status_code=400)
    return cleaned


def _headers(key: str, mime_type: str = "") -> dict[str, str]:
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }
    if mime_type:
        headers["Content-Type"] = mime_type
    return headers


def _signed_url(base: str, key: str, bucket: str, path: str) -> str:
    try:
        with httpx.Client(timeout=30) as client:
            response = client.post(
                f"{base}/storage/v1/object/sign/{bucket}/{path}",
                headers=_headers(key),
                json={"expiresIn": SUPABASE_SIGNED_URL_TTL_SECONDS},
            )
        if response.status_code >= 400:
            return ""
        payload = response.json()
        signed = payload.get("signedURL") or payload.get("signedUrl") or ""
        if not signed:
            return ""
        if signed.startswith("http"):
            return signed
        if not signed.startswith("/storage/v1"):
            signed = f"/storage/v1{signed}"
        return f"{base}{signed}"
    except Exception:  # pragma: no cover - signing is best effort
        return ""


def upload_media(
    data: bytes,
    *,
    path: str,
    mime_type: str,
    with_signed_url: bool = False,
) -> StoredMedia:
    base, key, bucket = _config()
    if not (base and key and bucket):
        raise StorageError(
            "Supabase media storage is not configured on this server.", status_code=503
        )
    safe = _safe_path(path)
    try:
        with httpx.Client(timeout=60) as client:
            response = client.post(
                f"{base}/storage/v1/object/{bucket}/{safe}",
                headers={**_headers(key, mime_type), "x-upsert": "true"},
                content=data,
            )
    except httpx.HTTPError as exc:
        raise StorageError(
            "Could not reach private media storage. Try again.", status_code=502
        ) from exc
    if response.status_code >= 400:
        logger.warning("Supabase upload failed with status %s", response.status_code)
        raise StorageError(
            "The generated file could not be saved to private storage.",
            status_code=502,
        )
    signed = _signed_url(base, key, bucket, safe) if with_signed_url else ""
    return StoredMedia(
        path=safe,
        bucket=bucket,
        mime_type=mime_type,
        size_bytes=len(data),
        signed_url=signed,
    )


def delete_media(path: str) -> bool:
    base, key, bucket = _config()
    if not (base and key and bucket) or not path:
        return False
    try:
        safe = _safe_path(path)
    except StorageError:
        return False
    try:
        with httpx.Client(timeout=30) as client:
            response = client.request(
                "DELETE",
                f"{base}/storage/v1/object/{bucket}",
                headers={**_headers(key), "Content-Type": "application/json"},
                json={"prefixes": [safe]},
            )
        return response.status_code < 400
    except httpx.HTTPError:
        return False


def signed_media_url(path: str) -> str:
    base, key, bucket = _config()
    if not (base and key and bucket) or not path:
        return ""
    try:
        safe = _safe_path(path)
    except StorageError:
        return ""
    return _signed_url(base, key, bucket, safe)


def bucket_is_private() -> bool:
    base, key, bucket = _config()
    if not (base and key and bucket):
        return False
    try:
        with httpx.Client(timeout=20) as client:
            response = client.get(f"{base}/storage/v1/bucket/{bucket}", headers=_headers(key))
        if response.status_code >= 400:
            return False
        payload: Any = response.json()
        return isinstance(payload, dict) and payload.get("public") is False
    except Exception:
        return False
