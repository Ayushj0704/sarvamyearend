"""Canva Connect API configuration, OAuth helpers and REST client."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
import time
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import parse_qsl, quote, urlencode, urlparse, urlunparse

import httpx

DEFAULT_CANVA_SCOPES = (
    "asset:read",
    "asset:write",
    "design:content:write",
    "design:meta:read",
)
DEFAULT_VIDEO_FIELD_MAP = {
    "video": "video",
    "headline": "headline",
    "subheadline": "subheadline",
    "cta": "cta",
    "business_name": "business_name",
}
DEFAULT_CANVA_API_BASE = "https://api.canva.com/rest"
DEFAULT_CANVA_AUTHORIZE_URL = "https://www.canva.com/api/oauth/authorize"


@dataclass(frozen=True)
class CanvaConfig:
    client_id: str = ""
    client_secret: str = ""
    redirect_uri: str = ""
    token_secret: str = ""
    api_base: str = DEFAULT_CANVA_API_BASE
    authorize_url: str = DEFAULT_CANVA_AUTHORIZE_URL
    scopes: tuple[str, ...] = DEFAULT_CANVA_SCOPES
    video_template_id: str = ""
    video_field_map: dict[str, str] = field(default_factory=dict)
    poll_attempts: int = 20
    poll_interval_seconds: float = 0.5

    @property
    def missing_fields(self) -> list[str]:
        missing = []
        if not self.client_id:
            missing.append("CANVA_CLIENT_ID")
        if not self.client_secret:
            missing.append("CANVA_CLIENT_SECRET")
        if not self.redirect_uri:
            missing.append("CANVA_REDIRECT_URI")
        if not self.token_secret or len(self.token_secret) < 16:
            missing.append("CANVA_TOKEN_SECRET")
        return missing

    @property
    def configured(self) -> bool:
        return not self.missing_fields

    @property
    def video_template_configured(self) -> bool:
        return bool(self.video_template_id and self.video_field_map.get("video"))


def _parse_scopes(raw: str) -> tuple[str, ...]:
    items = []
    for chunk in raw.replace(",", " ").split():
        item = chunk.strip()
        if item and item not in items:
            items.append(item)
    return tuple(items) or DEFAULT_CANVA_SCOPES


def _parse_field_map(raw: str) -> dict[str, str]:
    if not raw.strip():
        return dict(DEFAULT_VIDEO_FIELD_MAP)
    try:
        parsed = json.loads(raw)
    except ValueError:
        return {}
    if not isinstance(parsed, dict):
        return {}
    cleaned: dict[str, str] = {}
    for key, value in parsed.items():
        if isinstance(key, str) and isinstance(value, str) and key.strip() and value.strip():
            cleaned[key.strip()] = value.strip()
    return cleaned


def get_canva_config() -> CanvaConfig:
    """Read backend-only Canva settings from the environment at call time."""
    scopes_raw = os.getenv("CANVA_SCOPES", " ".join(DEFAULT_CANVA_SCOPES))
    field_map_raw = os.getenv("CANVA_VIDEO_FIELD_MAP", "")

    def _positive_int(name: str, default: int) -> int:
        try:
            value = int(os.getenv(name, str(default)))
        except (TypeError, ValueError):
            return default
        return max(1, value)

    def _positive_float(name: str, default: float) -> float:
        try:
            value = float(os.getenv(name, str(default)))
        except (TypeError, ValueError):
            return default
        return max(0.0, value)

    return CanvaConfig(
        client_id=os.getenv("CANVA_CLIENT_ID", "").strip(),
        client_secret=os.getenv("CANVA_CLIENT_SECRET", "").strip(),
        redirect_uri=os.getenv("CANVA_REDIRECT_URI", "").strip(),
        token_secret=os.getenv("CANVA_TOKEN_SECRET", "").strip(),
        api_base=os.getenv("CANVA_API_BASE", DEFAULT_CANVA_API_BASE).strip().rstrip("/")
        or DEFAULT_CANVA_API_BASE,
        authorize_url=os.getenv("CANVA_AUTHORIZE_URL", DEFAULT_CANVA_AUTHORIZE_URL).strip()
        or DEFAULT_CANVA_AUTHORIZE_URL,
        scopes=_parse_scopes(scopes_raw),
        video_template_id=os.getenv("CANVA_VIDEO_TEMPLATE_ID", "").strip(),
        video_field_map=_parse_field_map(field_map_raw),
        poll_attempts=_positive_int("CANVA_POLL_ATTEMPTS", 20),
        poll_interval_seconds=_positive_float("CANVA_POLL_INTERVAL_SECONDS", 0.5),
    )


class CanvaError(Exception):
    """Backend-safe error representation for Canva API failures."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        code: str = "canva_error",
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = int(status_code)
        self.code = code


def generate_pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
        .rstrip(b"=")
        .decode("ascii")
    )
    return verifier, challenge


def generate_state() -> str:
    return secrets.token_urlsafe(48)


def build_authorize_url(config: CanvaConfig, *, state: str, challenge: str) -> str:
    params = {
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "scope": " ".join(config.scopes),
        "response_type": "code",
        "client_id": config.client_id,
        "state": state,
        "redirect_uri": config.redirect_uri,
    }
    return f"{config.authorize_url}?{urlencode(params, quote_via=quote)}"


def is_loopback_host(hostname: str | None) -> bool:
    host = (hostname or "").strip().lower().strip("[]")
    if host.startswith("127.") or host in ("localhost", "::1", "0.0.0.0"):
        return True
    return False


def is_loopback_url(url: str | None) -> bool:
    if not url:
        return False
    parsed = urlparse(url)
    return is_loopback_host(parsed.hostname)


def build_oauth_start_url(config: CanvaConfig, return_to: str = "") -> str:
    """Return a start URL on the same origin as the configured callback.

    The OAuth state cookie is host-only. Starting the browser flow from the
    callback origin guarantees the cookie reaches the callback even when the
    app is opened on a different hostname, such as localhost versus 127.0.0.1.
    """
    parsed = urlparse(config.redirect_uri)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return ""
    callback_path = parsed.path.rstrip("/")
    suffix = "/oauth/callback"
    if not callback_path.endswith(suffix):
        return ""
    start_path = callback_path[: -len(suffix)] + "/oauth/start"
    query = urlencode(
        {"return_to": sanitize_return_to(return_to)},
        quote_via=quote,
    )
    return urlunparse((parsed.scheme, parsed.netloc, start_path, "", query, ""))


def sanitize_return_to(value: str | None, default: str = "/projects") -> str:
    cleaned = str(value or "").strip()
    if not cleaned or len(cleaned) > 500:
        return default
    if not cleaned.startswith("/") or cleaned.startswith("//"):
        return default
    if "\\" in cleaned or any(ord(ch) < 32 for ch in cleaned):
        return default
    parsed = urlparse(cleaned)
    if parsed.scheme or parsed.netloc:
        return default
    if parsed.path.startswith("/api/"):
        return default
    return cleaned


def append_query(url: str, **params: str) -> str:
    parsed = urlparse(url)
    existing = [
        (key, value)
        for key, value in parse_qsl(parsed.query, keep_blank_values=True)
        if key not in ("canva", "canva_message") and key not in params
    ]
    existing.extend(
        (key, value) for key, value in params.items() if value is not None
    )
    return parsed._replace(query=urlencode(existing)).geturl()


def _short_title(value: str, limit: int = 50) -> str:
    cleaned = " ".join(str(value or "").split()).strip() or "AutoAd design"
    return cleaned[:limit]


def _error_message(response: httpx.Response) -> tuple[str, str]:
    try:
        payload = response.json()
    except ValueError:
        payload = {}
    code = str(payload.get("code") or "canva_error")
    message = str(payload.get("message") or "").strip()
    if not message:
        if response.status_code == 429:
            message = "Canva is busy right now. Try again in a moment."
        elif response.status_code in (401, 403):
            message = "Canva did not authorize this request. Reconnect Canva and try again."
        else:
            message = "Canva could not complete that request. Try again."
    return code, message


class CanvaClient:
    """Minimal Canva Connect REST client using backend credentials only."""

    def __init__(
        self,
        config: CanvaConfig,
        *,
        transport: httpx.BaseTransport | None = None,
        timeout: float = 30.0,
    ) -> None:
        self.config = config
        self._http = httpx.Client(
            timeout=timeout,
            transport=transport,
            follow_redirects=False,
        )

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> "CanvaClient":
        return self

    def __exit__(self, *args) -> None:
        self.close()

    def _url(self, path: str) -> str:
        return f"{self.config.api_base}{path}"

    def _request(self, method: str, path: str, **kwargs) -> dict[str, Any]:
        try:
            response = self._http.request(method, self._url(path), **kwargs)
        except httpx.HTTPError:
            raise CanvaError(
                "Could not reach Canva. Check your connection and try again.",
                status_code=502,
                code="network_error",
            ) from None
        try:
            payload = response.json()
        except ValueError:
            payload = None
        if response.status_code >= 400 or not isinstance(payload, dict):
            code, message = _error_message(response)
            status = 401 if response.status_code == 401 else (
                403 if response.status_code == 403 else (
                    429 if response.status_code == 429 else 502
                )
            )
            raise CanvaError(message, status_code=status, code=code)
        return payload

    def _token_request(self, data: dict[str, str]) -> dict[str, Any]:
        if not self.config.client_id or not self.config.client_secret:
            raise CanvaError(
                "Canva is not configured on this server yet.",
                status_code=503,
                code="canva_not_configured",
            )
        return self._request(
            "POST",
            "/v1/oauth/token",
            data=data,
            auth=(self.config.client_id, self.config.client_secret),
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )

    def exchange_code(self, code: str, code_verifier: str) -> dict[str, Any]:
        return self._token_request(
            {
                "grant_type": "authorization_code",
                "code": code,
                "code_verifier": code_verifier,
                "redirect_uri": self.config.redirect_uri,
            }
        )

    def refresh_token(self, refresh_token: str) -> dict[str, Any]:
        return self._token_request(
            {
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
            }
        )

    def _auth_headers(self, access_token: str, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {"Authorization": f"Bearer {access_token}"}
        if extra:
            headers.update(extra)
        return headers

    def _poll_job(self, path: str, access_token: str) -> dict[str, Any]:
        attempts = max(1, self.config.poll_attempts)
        interval = max(0.0, self.config.poll_interval_seconds)
        for attempt in range(attempts):
            payload = self._request(
                "GET",
                path,
                headers=self._auth_headers(access_token),
            )
            job = payload.get("job") or {}
            status = str(job.get("status") or "")
            if status == "success":
                return job
            if status == "failed":
                error = job.get("error") or {}
                raise CanvaError(
                    str(error.get("message") or "Canva could not complete that job."),
                    status_code=422,
                    code=str(error.get("code") or "job_failed"),
                )
            if attempt < attempts - 1 and interval > 0:
                time.sleep(interval)
        raise CanvaError(
            "Canva took too long to finish that job. Try again in a moment.",
            status_code=504,
            code="job_timeout",
        )

    @staticmethod
    def _extract_design(design: dict[str, Any]) -> dict[str, str]:
        urls = design.get("urls") if isinstance(design.get("urls"), dict) else {}
        edit_url = str(urls.get("edit_url") or design.get("edit_url") or "")
        view_url = str(urls.get("view_url") or design.get("view_url") or "")
        url = str(design.get("url") or "")
        if not edit_url:
            edit_url = url
        return {
            "id": str(design.get("id") or ""),
            "title": str(design.get("title") or ""),
            "edit_url": edit_url,
            "view_url": view_url or url,
            "url": url,
        }

    def upload_asset(
        self,
        access_token: str,
        data: bytes,
        *,
        name: str,
    ) -> dict[str, Any]:
        if not data:
            raise CanvaError(
                "The file for Canva is empty. Create it again and retry.",
                status_code=400,
                code="empty_file",
            )
        name_base64 = base64.b64encode(_short_title(name, 50).encode("utf-8")).decode(
            "ascii"
        )
        metadata = json.dumps({"name_base64": name_base64}, separators=(",", ":"))
        payload = self._request(
            "POST",
            "/v1/asset-uploads",
            headers=self._auth_headers(
                access_token,
                {
                    "Content-Type": "application/octet-stream",
                    "Asset-Upload-Metadata": metadata,
                },
            ),
            content=data,
        )
        job = payload.get("job") or {}
        status = str(job.get("status") or "")
        if status == "in_progress":
            job = self._poll_job(
                f"/v1/asset-uploads/{job.get('id', '')}",
                access_token,
            )
        elif status == "failed":
            error = job.get("error") or {}
            raise CanvaError(
                str(error.get("message") or "Canva could not upload that file."),
                status_code=422,
                code=str(error.get("code") or "upload_failed"),
            )
        asset = job.get("asset") or {}
        if not asset.get("id"):
            raise CanvaError(
                "Canva did not return the uploaded asset. Try again.",
                status_code=502,
                code="missing_asset",
            )
        return asset

    def create_design_from_asset(
        self,
        access_token: str,
        *,
        asset_id: str,
        title: str,
        width: int = 1080,
        height: int = 1080,
    ) -> dict[str, str]:
        payload = self._request(
            "POST",
            "/v1/designs",
            headers=self._auth_headers(access_token),
            json={
                "type": "type_and_asset",
                "design_type": {
                    "type": "custom",
                    "width": int(width),
                    "height": int(height),
                },
                "asset_id": asset_id,
                "title": _short_title(title, 120),
            },
        )
        design = payload.get("design")
        if not isinstance(design, dict) or not design.get("id"):
            raise CanvaError(
                "Canva did not return the new design. Try again.",
                status_code=502,
                code="missing_design",
            )
        return self._extract_design(design)

    def import_design(
        self,
        access_token: str,
        data: bytes,
        *,
        title: str,
        mime_type: str,
    ) -> dict[str, str]:
        short_title = _short_title(title, 50)
        title_base64 = base64.b64encode(short_title.encode("utf-8")).decode("ascii")
        metadata = json.dumps(
            {"title_base64": title_base64, "mime_type": mime_type},
            separators=(",", ":"),
        )
        payload = self._request(
            "POST",
            "/v1/imports",
            headers=self._auth_headers(
                access_token,
                {
                    "Content-Type": "application/octet-stream",
                    "Import-Metadata": metadata,
                },
            ),
            content=data,
        )
        job = payload.get("job") or {}
        if job.get("status") == "in_progress":
            job = self._poll_job(f"/v1/imports/{job.get('id', '')}", access_token)
        elif job.get("status") == "failed":
            error = job.get("error") or {}
            raise CanvaError(
                str(error.get("message") or "Canva could not import that design."),
                status_code=422,
                code=str(error.get("code") or "import_failed"),
            )
        designs = (job.get("result") or {}).get("designs") or []
        if not isinstance(designs, list) or not designs:
            raise CanvaError(
                "Canva did not return an editable design. Try again.",
                status_code=502,
                code="missing_design",
            )
        return self._extract_design(designs[0])

    def create_autofill(
        self,
        access_token: str,
        *,
        template_id: str,
        title: str,
        data: dict[str, dict[str, str]],
    ) -> dict[str, str]:
        payload = self._request(
            "POST",
            "/v1/autofills",
            headers=self._auth_headers(access_token),
            json={
                "type": "create_from_brand_template",
                "brand_template_id": template_id,
                "title": _short_title(title, 120),
                "data": data,
            },
        )
        job = payload.get("job") or {}
        if job.get("status") == "in_progress":
            job = self._poll_job(f"/v1/autofills/{job.get('id', '')}", access_token)
        elif job.get("status") == "failed":
            error = job.get("error") or {}
            raise CanvaError(
                str(error.get("message") or "Canva could not autofill that template."),
                status_code=422,
                code=str(error.get("code") or "autofill_failed"),
            )
        result = job.get("result") or {}
        design = result.get("design") if isinstance(result, dict) else None
        if not isinstance(design, dict) or not design.get("id"):
            raise CanvaError(
                "Canva did not return the autofilled design. Try again.",
                status_code=502,
                code="missing_design",
            )
        return self._extract_design(design)
