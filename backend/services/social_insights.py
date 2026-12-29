"""Manual social insights and safe preview resolution.

Instagram, LinkedIn, X and TikTok do not offer dependable logged-out profile
metadata. AutoAd therefore never scrapes those pages: links are validated
against private destinations and then resolved to an editable manual fallback.
"""

from __future__ import annotations

import hashlib
import re
import threading
from datetime import datetime, timedelta, timezone
from urllib.parse import unquote, urlparse

from fastapi import HTTPException

from ..config import (
    MAX_SOCIAL_INSIGHT_HANDLE_CHARS,
    MAX_SOCIAL_INSIGHT_SUMMARY_CHARS,
    MAX_SOCIAL_INSIGHT_URL_CHARS,
    SOCIAL_INSIGHT_TTL_SECONDS,
    SOCIAL_PREVIEW_CACHE_TTL_SECONDS,
)
from ..schemas import SocialPreviewResponse
from .link_preview import validate_public_http_url

PLATFORM_LABELS = {
    "instagram": "Instagram",
    "linkedin": "LinkedIn",
    "x": "X",
    "tiktok": "TikTok",
}

PLATFORM_HOSTS = {
    "instagram": ("instagram.com", "instagr.am"),
    "linkedin": ("linkedin.com", "lnkd.in"),
    "x": ("x.com", "twitter.com", "t.co"),
    "tiktok": ("tiktok.com",),
}

_CACHE_LIMIT = 128
_CACHE_LOCK = threading.Lock()
_PREVIEW_CACHE: dict[str, dict] = {}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _clip(value: str, limit: int) -> str:
    return str(value or "").strip()[:limit]


def normalize_summary(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()[
        :MAX_SOCIAL_INSIGHT_SUMMARY_CHARS
    ]


def detect_social_platform(url: str) -> str | None:
    try:
        hostname = (urlparse(str(url or "").strip()).hostname or "").lower()
    except ValueError:
        return None
    hostname = hostname.rstrip(".")
    if not hostname:
        return None
    for platform, domains in PLATFORM_HOSTS.items():
        for domain in domains:
            if hostname == domain or hostname.endswith("." + domain):
                return platform
    return None


def extract_handle(platform: str, url: str) -> str:
    try:
        parsed = urlparse(str(url or "").strip())
    except ValueError:
        return ""
    parts = [part for part in parsed.path.split("/") if part]
    candidate = ""
    if platform == "linkedin":
        if len(parts) >= 2 and parts[0].lower() in (
            "in",
            "company",
            "school",
            "showcase",
        ):
            candidate = parts[1]
    elif platform in ("instagram", "x", "tiktok"):
        reserved = {
            "p",
            "reel",
            "reels",
            "tv",
            "stories",
            "explore",
            "share",
            "i",
            "home",
            "search",
            "video",
            "status",
        }
        if parts and parts[0].lower() not in reserved:
            candidate = parts[0]
    candidate = unquote(candidate).lstrip("@").strip()
    if not re.fullmatch(r"[A-Za-z0-9._-]+", candidate or ""):
        return ""
    return candidate[:MAX_SOCIAL_INSIGHT_HANDLE_CHARS]


def _cache_key(platform: str, url: str, summary: str) -> str:
    raw = f"{platform}\n{url}\n{summary}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _read_cache(key: str, now: datetime) -> dict | None:
    with _CACHE_LOCK:
        entry = _PREVIEW_CACHE.get(key)
        if not entry:
            return None
        if entry["expires_at_ts"] <= now.timestamp():
            _PREVIEW_CACHE.pop(key, None)
            return None
        return entry


def _write_cache(key: str, payload: dict, now: datetime) -> None:
    with _CACHE_LOCK:
        if len(_PREVIEW_CACHE) >= _CACHE_LIMIT:
            now_ts = now.timestamp()
            for stale_key in [
                item_key
                for item_key, entry in _PREVIEW_CACHE.items()
                if entry["expires_at_ts"] <= now_ts
            ]:
                _PREVIEW_CACHE.pop(stale_key, None)
            while len(_PREVIEW_CACHE) >= _CACHE_LIMIT:
                _PREVIEW_CACHE.pop(next(iter(_PREVIEW_CACHE)), None)
        _PREVIEW_CACHE[key] = {
            "payload": payload,
            "expires_at_ts": now.timestamp() + SOCIAL_PREVIEW_CACHE_TTL_SECONDS,
        }


def clear_preview_cache() -> None:
    """Used by tests and local diagnostics."""
    with _CACHE_LOCK:
        _PREVIEW_CACHE.clear()


def resolve_social_preview(
    *,
    platform: str,
    url: str = "",
    manual_text: str = "",
) -> SocialPreviewResponse:
    platform_key = str(platform or "").strip().lower()
    label = PLATFORM_LABELS.get(platform_key)
    if not label:
        raise HTTPException(
            status_code=422,
            detail="Choose Instagram, LinkedIn, X or TikTok.",
        )

    cleaned_url = str(url or "").strip()
    summary = normalize_summary(manual_text)
    if not cleaned_url and not summary:
        raise HTTPException(
            status_code=400,
            detail="Add a profile link or type the social insights you want to use.",
        )

    safe_url = ""
    detected_platform: str | None = None
    blocked = False
    if cleaned_url:
        # Validate before any platform decision so private destinations are
        # always rejected and redirects can be checked by the same rules.
        safe_url = validate_public_http_url(cleaned_url)
        if len(safe_url) > MAX_SOCIAL_INSIGHT_URL_CHARS:
            raise HTTPException(
                status_code=400,
                detail="That social link is too long. Use a shorter profile link.",
            )
        detected_platform = detect_social_platform(safe_url)
        if detected_platform and detected_platform != platform_key:
            detected_label = PLATFORM_LABELS[detected_platform]
            raise HTTPException(
                status_code=400,
                detail=(
                    f"That looks like a {detected_label} link, not {label}. "
                    "Choose the matching platform or update the link."
                ),
            )
        blocked = True

    now = _now()
    fetched_at = _iso(now)
    expires_at = _iso(now + timedelta(seconds=SOCIAL_INSIGHT_TTL_SECONDS))
    cache_key = _cache_key(platform_key, safe_url, summary)
    cache_only_ready = bool(summary)

    cached = _read_cache(cache_key, now)
    if cached is not None:
        response = SocialPreviewResponse(**cached["payload"])
        response.cache = "hit"
        return response

    if blocked and detected_platform is None:
        message = (
            "Only Instagram, LinkedIn, X and TikTok profile links are supported "
            "for social insights. Paste the details you want ads to know."
        )
        source = "manual"
    elif blocked:
        if summary:
            message = (
                f"{label} profile pages require a login and AutoAd does not "
                "scrape them. Your pasted details were saved as confirmed manual notes."
            )
        else:
            message = (
                f"{label} profile pages require a login, so AutoAd does not read "
                "them. Paste what you want ads to know below."
            )
        source = "blocked_platform_fallback" if summary else "manual"
    else:
        message = "Saved as confirmed manual social insights."
        source = "manual"

    status = "manual" if summary else "manual_required"
    insight = (
        {
            "platform": platform_key,
            "handle": extract_handle(platform_key, safe_url),
            "profile_url": safe_url,
            "summary": summary,
            "source": source,
            "fetched_at": fetched_at,
            "expires_at": expires_at,
        }
        if summary
        else None
    )
    response = SocialPreviewResponse(
        platform=platform_key,
        status=status,
        blocked=blocked,
        fallback_used=bool(blocked and summary),
        cache="miss",
        message=message,
        insight=insight,
        fetched_at=fetched_at,
        expires_at=expires_at,
        ttl_seconds=SOCIAL_INSIGHT_TTL_SECONDS,
        cache_ttl_seconds=SOCIAL_PREVIEW_CACHE_TTL_SECONDS,
    )

    if cache_only_ready or not blocked:
        _write_cache(cache_key, response.model_dump(), now)
    return response


def is_social_insight_expired(expires_at: str, now: datetime | None = None) -> bool:
    """Return True when a stored ISO expiry timestamp is in the past."""
    text = str(expires_at or "").strip()
    if not text:
        return False
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return False
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    check = now or _now()
    return parsed <= check
