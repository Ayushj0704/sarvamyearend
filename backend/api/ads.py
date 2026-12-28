"""Ad copy routes."""

from __future__ import annotations

from fastapi import APIRouter

from ..schemas import (
    AdCopy,
    AdRevisionRequest,
    ContentRequest,
    GenerateRequest,
    GeneratedAdContent,
    IdeasRequest,
    IdeasResponse,
)
from ..services.ad_copy import generate_ad_copy
from ..services.ad_workshop import (
    generate_ad_content,
    generate_campaign_ideas,
    revise_ad_content,
)

router = APIRouter(prefix="/api", tags=["ads"])


@router.post("/generate", response_model=AdCopy)
def generate(request: GenerateRequest) -> AdCopy:
    return generate_ad_copy(request.text, request.language)


@router.post("/ideas", response_model=IdeasResponse)
def ideas(request: IdeasRequest) -> IdeasResponse:
    return generate_campaign_ideas(request)


@router.post(
    "/ad-content",
    response_model=GeneratedAdContent,
    response_model_exclude_none=True,
)
def ad_content(request: ContentRequest) -> GeneratedAdContent:
    return generate_ad_content(request)


@router.post(
    "/revise-ad",
    response_model=GeneratedAdContent,
    response_model_exclude_none=True,
)
def revise_ad(request: AdRevisionRequest) -> GeneratedAdContent:
    return revise_ad_content(request)
