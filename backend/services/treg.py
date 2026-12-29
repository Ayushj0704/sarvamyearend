"""Treg hosted model gateway client.

Treg is used for AI image generation and optional public-page context only.
Sarvam remains the single provider for copy, direction, language and voice.
All calls are user triggered, carry a cost cap and never auto-retry on error.
"""

from __future__ import annotations

import base64
import hashlib
import ipaddress
import json
import logging
import os
import re
import time
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlparse

import httpx

from ..config import (
    MAX_AI_POSTER_BYTES,
    TREG_API_BASE,
    TREG_CONTEXT_MODEL,
    TREG_IMAGE_MODEL,
    TREG_IMAGE_RETRY_ALT_MODEL,
    TREG_IMAGE_RETRY_MODEL,
    TREG_POLL_INTERVAL_SECONDS,
    TREG_POLL_TIMEOUT_SECONDS,
    TREG_RETRY_ALT_MAX_COST_USD,
    TREG_RETRY_MAX_COST_USD,
    TREG_ROUTE_MAX_COST_USD,
    get_treg_token,
)

logger = logging.getLogger("autoad")

REAPI_MODEL = "gemini-3-pro-image-preview"
REAPI_IMAGE_ROUTE = "reapi.image-gen.gemini-3-pro-image"
REAPI_TASK_ROUTE = "reapi.tasks.get"
REPLICATE_POLL_ROUTE = "replicate.predictions.get"


class TregError(Exception):
    """A safe, user-presentable Treg failure."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 502,
        code: str = "treg_error",
        call_id: str = "",
        cost_micro: int = 0,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.call_id = call_id
        self.cost_micro = cost_micro


@dataclass(frozen=True)
class TregConfig:
    token: str = ""
    api_base: str = TREG_API_BASE
    max_cost_usd: str = TREG_ROUTE_MAX_COST_USD
    retry_max_cost_usd: str = TREG_RETRY_MAX_COST_USD
    retry_alt_max_cost_usd: str = TREG_RETRY_ALT_MAX_COST_USD

    @property
    def configured(self) -> bool:
        return bool(self.token and self.api_base)

    def max_cost_for_route(self, route: str) -> str:
        primary, retry, retry_alt = configured_image_routes()
        selected = (route or primary).strip()
        if selected == retry:
            return self.retry_max_cost_usd
        if selected == retry_alt:
            return self.retry_alt_max_cost_usd
        return self.max_cost_usd


@dataclass
class TregImageResult:
    image_bytes: bytes
    mime_type: str = "image/png"
    route: str = ""
    call_id: str = ""
    cost_micro: int = 0
    raw: dict[str, Any] = field(default_factory=dict)


def get_treg_config() -> TregConfig:
    return TregConfig(
        token=get_treg_token() or "",
        api_base=(os.getenv("TREG_API_BASE") or TREG_API_BASE).rstrip("/"),
        max_cost_usd=os.getenv("TREG_ROUTE_MAX_COST_USD")
        or TREG_ROUTE_MAX_COST_USD,
        retry_max_cost_usd=os.getenv("TREG_RETRY_MAX_COST_USD")
        or TREG_RETRY_MAX_COST_USD,
        retry_alt_max_cost_usd=os.getenv("TREG_RETRY_ALT_MAX_COST_USD")
        or TREG_RETRY_ALT_MAX_COST_USD,
    )


def configured_image_routes() -> tuple[str, str, str]:
    return (
        os.getenv("TREG_IMAGE_MODEL") or TREG_IMAGE_MODEL,
        os.getenv("TREG_IMAGE_RETRY_MODEL") or TREG_IMAGE_RETRY_MODEL,
        os.getenv("TREG_IMAGE_RETRY_ALT_MODEL") or TREG_IMAGE_RETRY_ALT_MODEL,
    )


def configured_route_max_costs() -> tuple[str, str, str]:
    config = get_treg_config()
    primary, retry, retry_alt = configured_image_routes()
    return (
        config.max_cost_for_route(primary),
        config.max_cost_for_route(retry),
        config.max_cost_for_route(retry_alt),
    )


def safe_meta(feature: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_.:-]", "", feature or "app") or "app"
    return f"app=autoad, feature={clean}"


def safe_idempotency_key(value: str, fallback_seed: str) -> str:
    raw = re.sub(r"[^a-zA-Z0-9_.:-]", "", value or "")
    if len(raw) >= 12:
        return raw[:120]
    digest = hashlib.sha256(fallback_seed.encode("utf-8")).hexdigest()[:32]
    return f"autoad-{digest}"


def _header_int(headers: httpx.Headers, name: str) -> int:
    try:
        return int(str(headers.get(name) or "0").strip())
    except ValueError:
        return 0


def _pick_call_id(headers: httpx.Headers, payload: Any) -> str:
    from_header = (headers.get("x-treg-call-id") or "").strip()
    if from_header:
        return from_header
    if isinstance(payload, dict):
        for key in ("call_id", "callId", "id"):
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()[:160]
    return ""


def _pick_cost_micro(headers: httpx.Headers, payload: Any) -> int:
    from_header = _header_int(headers, "x-treg-cost-micro")
    if from_header:
        return max(0, from_header)
    if isinstance(payload, dict):
        for key in ("cost_micro", "costMicro"):
            value = payload.get(key)
            if isinstance(value, (int, float)):
                return max(0, int(value))
        cost = payload.get("cost")
        if isinstance(cost, (int, float)):
            return max(0, int(float(cost) * 1_000_000))
    return 0


def _error_detail(response: httpx.Response) -> tuple[str, str]:
    code = "treg_error"
    message = ""
    try:
        payload = response.json()
    except ValueError:
        payload = None
    if isinstance(payload, dict):
        detail = payload.get("detail") or payload.get("error") or payload
        if isinstance(detail, str):
            message = detail
        elif isinstance(detail, dict):
            message = str(
                detail.get("message")
                or detail.get("error")
                or detail.get("detail")
                or ""
            )
            code = str(detail.get("code") or detail.get("type") or code)
        elif isinstance(detail, list) and detail:
            first = detail[0]
            if isinstance(first, dict):
                message = str(first.get("msg") or "")
                code = str(first.get("type") or code)
    if not message:
        message = response.text[:240].strip()
    if not message:
        if response.status_code == 401:
            message = "Treg rejected the server token. Check TREG_TOKEN on the backend."
        elif response.status_code == 402:
            message = "Treg workspace balance is too low for this generation."
        elif response.status_code == 429:
            message = "Treg rate limit reached. Wait a moment, then retry."
        else:
            message = f"Treg request failed ({response.status_code})."
    return code, message[:500]


def _extract_string_list(value: Any) -> list[str]:
    found: list[str] = []
    if isinstance(value, str):
        found.append(value)
    elif isinstance(value, list):
        for item in value:
            found.extend(_extract_string_list(item))
    elif isinstance(value, dict):
        for key in (
            "url",
            "image_url",
            "output_url",
            "b64_json",
            "base64",
            "image_base64",
        ):
            item = value.get(key)
            if isinstance(item, str):
                found.append(item)
        for key in ("output", "outputs", "images", "data", "result", "artifacts"):
            if key in value:
                found.extend(_extract_string_list(value[key]))
    return found


def _looks_like_image_url(text: str) -> bool:
    if text.startswith("data:image/"):
        return True
    if not text.startswith(("http://", "https://")):
        return False
    parsed = urlparse(text)
    path = parsed.path.lower()
    if path.endswith((".png", ".jpg", ".jpeg", ".webp")):
        return True
    return any(
        token in parsed.netloc.lower() or token in parsed.query.lower()
        for token in ("image", "blob", "replicate.delivery", "fal.media", "oaiusercontent")
    )


def _find_image_candidate(value: Any) -> tuple[str, str]:
    """Return ('url'|'base64', value) from a Treg payload, if present."""
    for text in _extract_string_list(value):
        clean = text.strip()
        if clean.startswith("data:image/"):
            match = re.match(r"data:(image/[a-zA-Z0-9.+-]+);base64,(.+)", clean, re.S)
            if match:
                return "base64", f"{match.group(1)}|{match.group(2)}"
        if _looks_like_image_url(clean):
            return "url", clean
        if len(clean) > 256 and re.fullmatch(r"[A-Za-z0-9+/=\s]+", clean):
            return "base64", f"image/png|{clean}"
    return "", ""


def _task_status(payload: Any) -> str:
    if isinstance(payload, dict):
        for key in ("status", "state"):
            value = payload.get(key)
            if isinstance(value, str):
                return value.lower()
        result = payload.get("result")
        if isinstance(result, dict):
            return _task_status(result)
    return ""


def _unwrap(payload: Any) -> Any:
    if isinstance(payload, dict):
        for key in ("result", "data", "response"):
            inner = payload.get(key)
            if isinstance(inner, (dict, list)):
                return inner
    return payload


def _decode_base64_image(mime_and_data: str) -> tuple[bytes, str]:
    mime_type, _, raw = mime_and_data.partition("|")
    try:
        data = base64.b64decode(raw, validate=False)
    except Exception as exc:  # pragma: no cover - defensive
        raise TregError("Treg returned an unreadable image.", status_code=502) from exc
    if not data:
        raise TregError("Treg returned an empty image.", status_code=502)
    if len(data) > MAX_AI_POSTER_BYTES:
        raise TregError("The generated image is too large to process.", status_code=502)
    return data, mime_type or "image/png"


def _mime_from_bytes(data: bytes, header: str = "") -> str:
    header = header.split(";")[0].strip().lower()
    if header in ("image/png", "image/jpeg", "image/webp"):
        return header
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return ""


def _image_request_body(
    route: str,
    prompt: str,
    *,
    size: str = "1:1",
    resolution: str = "1K",
    reference_image_url: str = "",
) -> dict[str, Any]:
    if route.startswith("reapi."):
        body: dict[str, Any] = {
            "model": REAPI_MODEL,
            "prompt": prompt,
            "size": size,
            "resolution": resolution,
        }
        if reference_image_url:
            body["image_urls"] = [reference_image_url]
        return body
    if "flux" in route:
        payload: dict[str, Any] = {
            "prompt": prompt,
            "aspect_ratio": size,
            "output_format": "png",
        }
        if reference_image_url:
            payload["image"] = reference_image_url
        return payload
    payload = {
        "prompt": prompt,
        "aspect_ratio": size,
        "resolution": resolution,
        "output_format": "png",
    }
    if reference_image_url:
        payload["image_input"] = [reference_image_url]
    return payload


class TregClient:
    """Small synchronous client with one request per user action."""

    def __init__(
        self,
        config: TregConfig | None = None,
        *,
        transport: httpx.BaseTransport | None = None,
        sleep=time.sleep,
    ) -> None:
        self.config = config or get_treg_config()
        self._transport = transport
        self._sleep = sleep

    def _ensure_configured(self) -> None:
        if not self.config.configured:
            raise TregError(
                "AI visual generation is not configured on this server yet. "
                "Add TREG_TOKEN on the backend.",
                status_code=503,
                code="treg_not_configured",
            )

    def _client(self, *, follow_redirects: bool = True) -> httpx.Client:
        return httpx.Client(
            timeout=httpx.Timeout(120.0, connect=15.0),
            transport=self._transport,
            follow_redirects=follow_redirects,
        )

    def _headers(
        self,
        *,
        feature: str,
        idempotency_key: str = "",
        max_cost_usd: str | None = None,
    ) -> dict[str, str]:
        headers = {
            "X-Treg-Token": self.config.token,
            "X-Treg-Meta": safe_meta(feature),
            "X-Treg-Route-Max-Cost": max_cost_usd or self.config.max_cost_usd,
            "Accept": "application/json",
        }
        # Idempotency-Key scopes the original POST body. Reusing it on the
        # follow-up poll GET makes Treg treat that poll as a conflicting
        # request, so only send it on the request that creates the job.
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        return headers

    def _call(
        self,
        method: str,
        route: str,
        *,
        feature: str,
        idempotency_key: str = "",
        json_body: dict[str, Any] | None = None,
        params: dict[str, Any] | None = None,
        max_cost_usd: str | None = None,
    ) -> tuple[Any, httpx.Headers]:
        self._ensure_configured()
        url = f"{self.config.api_base}/call/{route.strip('/')}"
        try:
            with self._client() as client:
                response = client.request(
                    method,
                    url,
                    headers=self._headers(
                        feature=feature,
                        idempotency_key=idempotency_key,
                        max_cost_usd=max_cost_usd,
                    ),
                    json=json_body,
                    params=params,
                )
        except httpx.TimeoutException as exc:
            raise TregError(
                "Treg timed out before responding. Try again once.",
                status_code=504,
                code="treg_timeout",
            ) from exc
        except httpx.HTTPError as exc:
            raise TregError(
                "Could not reach Treg. Check the backend connection and try again.",
                status_code=502,
                code="treg_network_error",
            ) from exc

        if response.status_code >= 400:
            code, message = _error_detail(response)
            status = (
                401
                if response.status_code == 401
                else 402
                if response.status_code == 402
                else 429
                if response.status_code == 429
                else 502
            )
            raise TregError(
                message,
                status_code=status,
                code=code,
                call_id=_pick_call_id(response.headers, None),
                cost_micro=_pick_cost_micro(response.headers, None),
            )
        try:
            payload = response.json()
        except ValueError:
            payload = {"text": response.text}
        return payload, response.headers

    def _poll_task(
        self,
        route: str,
        task_id: str,
        *,
        feature: str,
    ) -> tuple[Any, httpx.Headers]:
        poll_route = (
            REAPI_TASK_ROUTE
            if route.startswith("reapi.")
            else REPLICATE_POLL_ROUTE
        )
        deadline = time.monotonic() + max(5, TREG_POLL_TIMEOUT_SECONDS)
        while time.monotonic() < deadline:
            payload, headers = self._call(
                "GET",
                poll_route,
                feature=f"{feature}-poll",
                params={"id": task_id},
                max_cost_usd="0",
            )
            status = _task_status(payload)
            if status in ("succeeded", "success", "completed", "complete", "done"):
                return payload, headers
            if status in ("failed", "error", "canceled", "cancelled", "expired"):
                message = _error_detail_from_payload(payload)
                raise TregError(
                    message or "Treg could not finish the image. Try again.",
                    status_code=502,
                    code="treg_task_failed",
                    call_id=_pick_call_id(headers, payload),
                    cost_micro=_pick_cost_micro(headers, payload),
                )
            self._sleep(max(0.2, TREG_POLL_INTERVAL_SECONDS))
        raise TregError(
            "Treg is still generating this image. Wait a moment and try again.",
            status_code=504,
            code="treg_poll_timeout",
        )

    def _download_image(self, url: str) -> tuple[bytes, str]:
        from urllib.parse import urljoin

        current = url
        response: httpx.Response | None = None
        try:
            with self._client(follow_redirects=False) as client:
                for _ in range(4):
                    parsed = urlparse(current)
                    if parsed.scheme not in ("http", "https"):
                        raise TregError(
                            "Treg returned an unsupported image URL.",
                            status_code=502,
                        )
                    host = (parsed.hostname or "").lower()
                    if host in ("localhost",) or host.endswith(".local"):
                        raise TregError(
                            "Treg returned a private image URL.", status_code=502
                        )
                    try:
                        ip = ipaddress.ip_address(host)
                    except ValueError:
                        ip = None
                    if ip and (
                        ip.is_private
                        or ip.is_loopback
                        or ip.is_link_local
                        or ip.is_multicast
                        or ip.is_reserved
                        or ip.is_unspecified
                    ):
                        raise TregError(
                            "Treg returned a private image URL.", status_code=502
                        )
                    response = client.get(current)
                    if response.is_redirect:
                        location = response.headers.get("location") or ""
                        if not location:
                            break
                        current = urljoin(current, location)
                        continue
                    break
        except httpx.HTTPError as exc:
            raise TregError(
                "The generated image could not be downloaded from Treg.",
                status_code=502,
                code="treg_image_download_failed",
            ) from exc
        if response is None or response.status_code >= 400:
            raise TregError(
                "The generated image link expired before it could be saved. Try again.",
                status_code=502,
                code="treg_image_download_failed",
            )
        content_type = _mime_from_bytes(
            response.content, response.headers.get("content-type", "")
        )
        if not content_type:
            raise TregError(
                "Treg returned a non-image response.", status_code=502
            )
        if len(response.content) > MAX_AI_POSTER_BYTES:
            raise TregError(
                "The generated image is too large to process.", status_code=502
            )
        return response.content, content_type

    def generate_image(
        self,
        prompt: str,
        *,
        feature: str = "ai-poster",
        idempotency_key: str = "",
        route: str = "",
        size: str = "1:1",
        resolution: str = "1K",
        reference_image_url: str = "",
        max_cost_usd: str | None = None,
    ) -> TregImageResult:
        primary = (route or configured_image_routes()[0]).strip()
        key = safe_idempotency_key(
            idempotency_key,
            f"{primary}|{size}|{resolution}|{prompt[:200]}",
        )
        body = _image_request_body(
            primary,
            prompt,
            size=size,
            resolution=resolution,
            reference_image_url=reference_image_url,
        )
        route_cost_cap = (
            max_cost_usd
            if max_cost_usd is not None
            else self.config.max_cost_for_route(primary)
        )
        payload, headers = self._call(
            "POST",
            primary,
            feature=feature,
            idempotency_key=key,
            json_body=body,
            max_cost_usd=route_cost_cap,
        )
        call_id = _pick_call_id(headers, payload)
        cost_micro = _pick_cost_micro(headers, payload)
        inner = _unwrap(payload)
        status = _task_status(payload)
        task_id = ""
        if isinstance(inner, dict):
            for key_name in ("id", "task_id", "prediction_id"):
                value = inner.get(key_name)
                if isinstance(value, str) and value.startswith(
                    ("task_", "pred_", "p_", "c_")
                ):
                    task_id = value
                    break
        if status in ("processing", "queued", "starting", "in_progress", "pending") or (
            task_id and not _find_image_candidate(payload)[0]
        ):
            if not task_id:
                for key_name in ("id", "task_id", "prediction_id"):
                    value = inner.get(key_name) if isinstance(inner, dict) else None
                    if isinstance(value, str):
                        task_id = value
                        break
            if not task_id:
                raise TregError(
                    "Treg started an image job without a task reference.",
                    status_code=502,
                    code="treg_task_missing",
                    call_id=call_id,
                    cost_micro=cost_micro,
                )
            payload, poll_headers = self._poll_task(
                primary,
                task_id,
                feature=feature,
            )
            call_id = _pick_call_id(poll_headers, payload) or call_id
            cost_micro = max(cost_micro, _pick_cost_micro(poll_headers, payload))

        status = _task_status(payload)
        if status in ("failed", "error", "canceled", "cancelled", "expired"):
            raise TregError(
                _error_detail_from_payload(payload)
                or "Treg could not generate this image. Try again.",
                status_code=502,
                code="treg_task_failed",
                call_id=call_id,
                cost_micro=cost_micro,
            )
        kind, candidate = _find_image_candidate(payload)
        if not kind or not candidate:
            raise TregError(
                "Treg finished without returning an image. Try again.",
                status_code=502,
                code="treg_no_image",
                call_id=call_id,
                cost_micro=cost_micro,
            )
        if kind == "base64":
            image_bytes, mime_type = _decode_base64_image(candidate)
        else:
            image_bytes, mime_type = self._download_image(candidate)
        return TregImageResult(
            image_bytes=image_bytes,
            mime_type=mime_type,
            route=primary,
            call_id=call_id,
            cost_micro=cost_micro,
            raw=payload if isinstance(payload, dict) else {"result": payload},
        )

    def extract_context(self, url: str, *, feature: str = "product-context") -> dict[str, Any]:
        """Fetch public page context through Treg's cheap web extraction route."""
        key = safe_idempotency_key("", f"{url}|{int(time.time()) // 3600}")
        payload, headers = self._call(
            "POST",
            os.getenv("TREG_CONTEXT_MODEL") or TREG_CONTEXT_MODEL,
            feature=feature,
            idempotency_key=key,
            json_body={"url": url},
            max_cost_usd="0.01",
        )
        title, description, text = _extract_context_fields(payload)
        return {
            "title": title[:200],
            "description": description[:600],
            "text": text[:1800],
            "call_id": _pick_call_id(headers, payload),
            "cost_micro": _pick_cost_micro(headers, payload),
        }


def _error_detail_from_payload(payload: Any) -> str:
    candidates: list[Any] = [payload]
    if isinstance(payload, dict):
        candidates.extend(
            payload.get(key)
            for key in ("result", "data", "error", "output")
            if payload.get(key) is not None
        )
    for item in candidates:
        if isinstance(item, str) and item.strip():
            return item.strip()[:400]
        if isinstance(item, dict):
            for key in ("message", "error", "detail", "reason"):
                value = item.get(key)
                if isinstance(value, str) and value.strip():
                    return value.strip()[:400]
    return ""


def _walk_strings(value: Any, path: str = "") -> list[tuple[str, str]]:
    found: list[tuple[str, str]] = []
    if isinstance(value, str):
        if value.strip():
            found.append((path, value))
    elif isinstance(value, list):
        for index, item in enumerate(value):
            found.extend(_walk_strings(item, f"{path}[{index}]"))
    elif isinstance(value, dict):
        for key, item in value.items():
            found.extend(_walk_strings(item, f"{path}.{key}" if path else str(key)))
    return found


def _extract_context_fields(payload: Any) -> tuple[str, str, str]:
    title = ""
    description = ""
    texts: list[str] = []
    for path, text in _walk_strings(payload):
        leaf = path.rsplit(".", 1)[-1].lower()
        clean = re.sub(r"\s+", " ", text).strip()
        if not clean:
            continue
        if leaf in ("title", "name") and not title:
            title = clean
        elif leaf in ("description", "summary", "snippet") and not description:
            description = clean
        elif leaf in ("text", "content", "markdown", "rawcontent", "markdown_v2"):
            texts.append(clean)
    combined = "\n".join(texts)
    if not combined:
        combined = description or title
    return title, description, combined


def treg_error_response(exc: TregError) -> Any:
    """Convert a TregError into a FastAPI HTTPException payload."""
    from fastapi import HTTPException

    return HTTPException(status_code=exc.status_code, detail=exc.message)
