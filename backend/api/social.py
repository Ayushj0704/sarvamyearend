"""Manual social insight preview and normalization route."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from ..config import (
    SOCIAL_INSIGHT_TTL_SECONDS,
    SOCIAL_PREVIEW_RATE_LIMIT,
    SOCIAL_PREVIEW_RATE_WINDOW_SECONDS,
)
from ..schemas import SocialPreviewRequest, SocialPreviewResponse
from ..services.rate_limit import RateLimiter
from ..services.social_insights import resolve_social_preview

router = APIRouter(prefix="/api", tags=["social"])

social_preview_limiter = RateLimiter(
    limit=SOCIAL_PREVIEW_RATE_LIMIT,
    window_seconds=SOCIAL_PREVIEW_RATE_WINDOW_SECONDS,
)


def _client_key(request: Request) -> str:
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post("/social-preview", response_model=SocialPreviewResponse)
async def social_preview(
    request: SocialPreviewRequest,
    http_request: Request,
) -> JSONResponse:
    allowed, retry_after = social_preview_limiter.check(_client_key(http_request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=(
                "Too many social link checks. Wait a few minutes and try again, "
                "or type your insights manually."
            ),
            headers={"Retry-After": str(retry_after)},
        )
    result = await run_in_threadpool(
        resolve_social_preview,
        platform=request.platform,
        url=request.url,
        manual_text=request.manual_text,
    )
    return JSONResponse(result.model_dump())


@router.get("/social-insights/status")
def social_insights_status() -> dict:
    return {
        "platforms": ["instagram", "linkedin", "x", "tiktok"],
        "mode": "manual",
        "ttl_seconds": SOCIAL_INSIGHT_TTL_SECONDS,
        "message": (
            "AutoAd stores owner-confirmed insights for Instagram, LinkedIn, X "
            "and TikTok. It does not log in to or scrape those platforms."
        ),
    }
