"""Cloudflare Workers AI REST client for poster image generation.

Calls the Workers AI REST API directly from Python with no deployed Worker:
POST https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model}

Sarvam remains the sole provider for ad copy, direction, language and voice.
All image requests are user-triggered, one request per click, no auto-retries.
"""

from __future__ import annotations

import base64
import logging
import os
import re
from dataclasses import dataclass

import httpx

from ..config import (
    CLOUDFLARE_IMAGE_MODEL,
    CLOUDFLARE_IMAGE_STEPS,
    CLOUDFLARE_TIMEOUT_SECONDS,
    MAX_AI_POSTER_BYTES,
    get_cloudflare_account_id,
    get_cloudflare_api_token,
)

logger = logging.getLogger("autoad")

CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4"
FLUX_PROMPT_MAX_CHARS = 2048


class CloudflareAIError(Exception):
    """A safe, user-presentable Cloudflare Workers AI failure."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        code: str = "cloudflare_ai_error",
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


@dataclass(frozen=True)
class CloudflareAIConfig:
    account_id: str = ""
    api_token: str = ""
    model: str = CLOUDFLARE_IMAGE_MODEL
    steps: int = CLOUDFLARE_IMAGE_STEPS
    timeout_seconds: float = float(CLOUDFLARE_TIMEOUT_SECONDS)

    @property
    def configured(self) -> bool:
        return bool(self.account_id and self.api_token)


@dataclass
class CloudflareImageResult:
    image_bytes: bytes
    mime_type: str = "image/jpeg"
    route: str = ""
    call_id: str = ""
    cost_micro: int = 0


def get_cloudflare_config() -> CloudflareAIConfig:
    raw_steps = os.getenv("CLOUDFLARE_IMAGE_STEPS", str(CLOUDFLARE_IMAGE_STEPS))
    try:
        steps = max(1, min(8, int(raw_steps)))
    except ValueError:
        steps = CLOUDFLARE_IMAGE_STEPS
    raw_timeout = os.getenv(
        "CLOUDFLARE_TIMEOUT_SECONDS", str(CLOUDFLARE_TIMEOUT_SECONDS)
    )
    try:
        timeout = max(10.0, float(raw_timeout))
    except ValueError:
        timeout = float(CLOUDFLARE_TIMEOUT_SECONDS)
    return CloudflareAIConfig(
        account_id=get_cloudflare_account_id() or "",
        api_token=get_cloudflare_api_token() or "",
        model=(
            os.getenv("CLOUDFLARE_IMAGE_MODEL") or CLOUDFLARE_IMAGE_MODEL
        ).strip(),
        steps=steps,
        timeout_seconds=timeout,
    )


def _detect_mime(data: bytes, content_type: str = "") -> str:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    header = content_type.split(";")[0].strip().lower()
    if header in ("image/png", "image/jpeg", "image/webp"):
        return header
    return "image/jpeg"


def _compact_prompt(prompt: str, max_chars: int = FLUX_PROMPT_MAX_CHARS) -> str:
    cleaned = re.sub(r"\n{3,}", "\n\n", (prompt or "").strip())
    if len(cleaned) <= max_chars:
        return cleaned
    return cleaned[: max_chars - 1].rstrip() + "."


def _error_from_response(response: httpx.Response) -> tuple[str, str]:
    code = "cloudflare_ai_error"
    message = ""
    try:
        payload = response.json()
    except ValueError:
        payload = None
    if isinstance(payload, dict):
        errors = payload.get("errors")
        if isinstance(errors, list) and errors:
            first = errors[0]
            if isinstance(first, dict):
                code = str(first.get("code") or code)
                message = str(first.get("message") or "").strip()
        if not message:
            detail = payload.get("detail") or payload.get("error")
            if isinstance(detail, str):
                message = detail.strip()
    if response.status_code in (401, 403):
        return (
            code,
            "Poster generation credentials were rejected. Check server configuration.",
        )
    if response.status_code == 429:
        return (
            code,
            "Poster generation is busy right now (rate limit reached). Wait a moment and try again.",
        )
    if not message:
        message = f"Poster generation failed ({response.status_code}). Please try again."
    return code, message[:400]


def _decode_image_b64(raw: str) -> tuple[bytes, str]:
    text = (raw or "").strip()
    header_mime = ""
    if text.startswith("data:image/"):
        match = re.match(r"data:(image/[a-zA-Z0-9.+-]+);base64,(.+)", text, re.S)
        if match:
            header_mime = match.group(1).lower()
            text = match.group(2)
    try:
        image_bytes = base64.b64decode(text, validate=False)
    except Exception as exc:
        raise CloudflareAIError(
            "Poster generation returned unreadable image data. Try again.",
            status_code=502,
            code="invalid_image_data",
        ) from exc
    if not image_bytes:
        raise CloudflareAIError(
            "Poster generation returned an empty image. Try again.",
            status_code=502,
            code="empty_image",
        )
    if len(image_bytes) > MAX_AI_POSTER_BYTES:
        raise CloudflareAIError(
            "The generated poster is too large to process.",
            status_code=502,
            code="image_too_large",
        )
    return image_bytes, _detect_mime(image_bytes, header_mime)


class CloudflareAIClient:
    """Synchronous Cloudflare Workers AI image client (1 request per click)."""

    def __init__(
        self,
        config: CloudflareAIConfig | None = None,
        *,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.config = config or get_cloudflare_config()
        self._transport = transport

    def _ensure_configured(self) -> None:
        if not self.config.configured:
            raise CloudflareAIError(
                "AI poster generation is not configured on this server yet.",
                status_code=503,
                code="cloudflare_not_configured",
            )

    def generate_image(
        self,
        prompt: str,
        *,
        model: str = "",
    ) -> CloudflareImageResult:
        self._ensure_configured()
        selected_model = (model or self.config.model or CLOUDFLARE_IMAGE_MODEL).strip()
        url = (
            f"{CLOUDFLARE_API_BASE}/accounts/{self.config.account_id}"
            f"/ai/run/{selected_model}"
        )
        safe_prompt = _compact_prompt(prompt, FLUX_PROMPT_MAX_CHARS)
        body: dict[str, object] = {"prompt": safe_prompt}
        if "schnell" in selected_model.lower():
            body["steps"] = self.config.steps

        try:
            with httpx.Client(
                timeout=httpx.Timeout(self.config.timeout_seconds, connect=15.0),
                transport=self._transport,
            ) as client:
                response = client.post(
                    url,
                    headers={
                        "Authorization": f"Bearer {self.config.api_token}",
                        "Content-Type": "application/json",
                        "Accept": "application/json, image/*",
                    },
                    json=body,
                )
        except httpx.TimeoutException as exc:
            raise CloudflareAIError(
                "Poster generation timed out. Please try again.",
                status_code=504,
                code="cloudflare_timeout",
            ) from exc
        except httpx.HTTPError as exc:
            raise CloudflareAIError(
                "Could not reach the poster generator. Please try again.",
                status_code=502,
                code="cloudflare_network_error",
            ) from exc

        if response.status_code >= 400:
            code, message = _error_from_response(response)
            status = (
                401
                if response.status_code == 401
                else 403
                if response.status_code == 403
                else 429
                if response.status_code == 429
                else 502
            )
            raise CloudflareAIError(message, status_code=status, code=code)

        content_type = (response.headers.get("content-type") or "").lower()
        call_id = (response.headers.get("cf-ray") or "").strip()[:160]

        if content_type.startswith("image/"):
            data = response.content
            if not data:
                raise CloudflareAIError(
                    "Poster generation returned an empty image. Try again.",
                    status_code=502,
                    code="empty_image",
                )
            if len(data) > MAX_AI_POSTER_BYTES:
                raise CloudflareAIError(
                    "The generated poster is too large to process.",
                    status_code=502,
                    code="image_too_large",
                )
            return CloudflareImageResult(
                image_bytes=data,
                mime_type=_detect_mime(data, content_type),
                route=selected_model,
                call_id=call_id,
                cost_micro=0,
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise CloudflareAIError(
                "Poster generation returned an unexpected response. Try again.",
                status_code=502,
                code="invalid_response",
            ) from exc

        if isinstance(payload, dict) and payload.get("success") is False:
            errors = payload.get("errors") or []
            msg = ""
            if isinstance(errors, list) and errors and isinstance(errors[0], dict):
                msg = str(errors[0].get("message") or "").strip()
            raise CloudflareAIError(
                msg or "Poster generation did not finish. Try again.",
                status_code=502,
                code="cloudflare_failed",
            )

        result = payload.get("result") if isinstance(payload, dict) else None
        raw_image = ""
        if isinstance(result, dict):
            for key in ("image", "b64_json", "output"):
                val = result.get(key)
                if isinstance(val, str) and val.strip():
                    raw_image = val
                    break
        elif isinstance(payload, dict):
            val = payload.get("image")
            if isinstance(val, str) and val.strip():
                raw_image = val

        if not raw_image:
            raise CloudflareAIError(
                "Poster generation finished without returning an image. Try again.",
                status_code=502,
                code="cloudflare_no_image",
            )

        image_bytes, mime_type = _decode_image_b64(raw_image)
        return CloudflareImageResult(
            image_bytes=image_bytes,
            mime_type=mime_type,
            route=selected_model,
            call_id=call_id,
            cost_micro=0,
        )
