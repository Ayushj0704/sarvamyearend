"""Ad copy routes."""

from __future__ import annotations

from fastapi import APIRouter

from ..schemas import AdCopy, GenerateRequest
from ..services.ad_copy import generate_ad_copy

router = APIRouter(prefix="/api", tags=["ads"])


@router.post("/generate", response_model=AdCopy)
def generate(request: GenerateRequest) -> AdCopy:
    return generate_ad_copy(request.text, request.language)
