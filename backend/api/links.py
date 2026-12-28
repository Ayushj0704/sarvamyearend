"""Public product link preview route."""

from __future__ import annotations

from fastapi import APIRouter
from starlette.concurrency import run_in_threadpool

from ..schemas import LinkPreviewRequest, LinkPreviewResponse
from ..services.link_preview import fetch_link_preview

router = APIRouter(prefix="/api", tags=["links"])


@router.post("/link-preview", response_model=LinkPreviewResponse)
async def link_preview(request: LinkPreviewRequest) -> LinkPreviewResponse:
    if not request.url.strip():
        return LinkPreviewResponse()
    preview = await run_in_threadpool(fetch_link_preview, request.url)
    return LinkPreviewResponse(**preview)
