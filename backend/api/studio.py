"""AI studio routes: AI posters, beta videos and optional product-page context."""

from __future__ import annotations

import logging
import os

from fastapi import APIRouter, File, HTTPException, Request, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from ..config import (
    CLOUDFLARE_IMAGE_MODEL,
    MAX_PHOTO_BYTES,
    MAX_VIDEO_AUDIO_BYTES,
    SUPABASE_MEDIA_BUCKET,
    active_image_provider,
    get_treg_token,
    is_cloudflare_configured,
)
from ..schemas import (
    AiPosterRequest,
    AiPosterResponse,
    AiStatusResponse,
    LinkContextRequest,
    LinkContextResponse,
)
from ..services import db
from ..services.ai_poster import generate_ai_poster
from ..services.link_preview import validate_public_http_url
from ..services.supabase_storage import storage_configured
from ..services.treg import (
    TregClient,
    TregError,
    configured_image_routes,
    configured_route_max_costs,
)
from ..services.video_ad import create_beta_video
from ..services.workspace_auth import set_workspace_cookie, workspace_from_request

logger = logging.getLogger("autoad")
router = APIRouter(prefix="/api", tags=["studio"])


@router.get("/ai/status", response_model=AiStatusResponse)
def ai_status() -> AiStatusResponse:
    primary, retry, retry_alt = configured_image_routes()
    primary_cap, retry_cap, retry_alt_cap = configured_route_max_costs()
    provider = active_image_provider()
    cf_ok = is_cloudflare_configured()
    treg_ok = bool(get_treg_token())
    image_ok = provider in ("cloudflare", "treg")
    storage_ok = storage_configured()
    db_ok = db.database_configured()
    cf_model = (
        os.getenv("CLOUDFLARE_IMAGE_MODEL") or CLOUDFLARE_IMAGE_MODEL
    ).strip()
    if provider == "cloudflare":
        message = "AI poster generation is ready."
        image_model = cf_model
        retry_model = ""
        retry_alt_model = ""
        max_cost = ""
        retry_cost = ""
        retry_alt_cost = ""
    elif provider == "treg":
        message = "AI poster generation is ready."
        image_model = primary
        retry_model = retry
        retry_alt_model = retry_alt
        max_cost = primary_cap
        retry_cost = retry_cap
        retry_alt_cost = retry_alt_cap
    else:
        message = "AI poster generation is not configured on this server yet."
        image_model = ""
        retry_model = ""
        retry_alt_model = ""
        max_cost = ""
        retry_cost = ""
        retry_alt_cost = ""
    return AiStatusResponse(
        treg_configured=bool(treg_ok or cf_ok),
        image_configured=image_ok,
        image_provider=provider,
        supabase_configured=storage_ok,
        database_configured=db_ok,
        image_model=image_model,
        image_retry_model=retry_model,
        image_retry_alt_model=retry_alt_model,
        image_max_cost_usd=max_cost,
        image_retry_max_cost_usd=retry_cost,
        image_retry_alt_max_cost_usd=retry_alt_cost,
        media_bucket=SUPABASE_MEDIA_BUCKET,
        message=message,
    )


@router.post("/ai-poster", response_model=AiPosterResponse)
async def ai_poster(
    payload: AiPosterRequest,
    request: Request,
    response: Response,
) -> AiPosterResponse:
    workspace_id, _ = workspace_from_request(request)
    set_workspace_cookie(response, workspace_id, request)
    result = await run_in_threadpool(generate_ai_poster, payload)
    if result.media_path:
        await run_in_threadpool(
            db.record_media_asset,
            workspace_id=workspace_id,
            project_id=payload.project_id,
            ad_id=payload.ad_id,
            kind="ai-poster",
            storage_path=result.media_path,
            mime_type=result.mime_type,
            size_bytes=len(result.image_base64) * 3 // 4,
        )
    await run_in_threadpool(
        db.record_treg_call,
        workspace_id=workspace_id,
        feature="ai-poster",
        route=result.route,
        provider_call_id=result.call_id,
        cost_micro=result.cost_micro,
        status="completed" if result.ok else "failed",
        project_id=payload.project_id,
        ad_id=payload.ad_id,
    )
    return result


@router.post("/context/link", response_model=LinkContextResponse)
def link_context(payload: LinkContextRequest) -> LinkContextResponse:
    safe_url = validate_public_http_url(payload.url)
    client = TregClient()
    try:
        result = client.extract_context(safe_url)
    except TregError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    title = result.get("title") or ""
    description = result.get("description") or ""
    context_text = result.get("text") or ""
    if not (title or description or context_text):
        raise HTTPException(
            status_code=422,
            detail="Could not find readable product details on that page. Type them manually.",
        )
    return LinkContextResponse(
        url=safe_url,
        title=str(title)[:160],
        description=str(description)[:500],
        context_text=str(context_text)[:1800],
        call_id=str(result.get("call_id") or ""),
        cost_micro=int(result.get("cost_micro") or 0),
        source="treg",
        message="Product context extracted. Review before generating.",
    )


async def _read_limited(file: UploadFile, limit: int) -> bytes:
    data = await file.read(limit + 1)
    await file.close()
    return data


@router.post("/beta-video")
async def beta_video(
    frame: UploadFile = File(...),
    second_frame: UploadFile | None = File(default=None),
    audio: UploadFile | None = File(default=None),
) -> Response:
    frame_bytes = await _read_limited(frame, MAX_PHOTO_BYTES)
    if not frame_bytes:
        raise HTTPException(
            status_code=400,
            detail="Generate an AI poster first, then create the beta video.",
        )
    if len(frame_bytes) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="That poster image is too large for the beta video.",
        )
    frame_type = frame.content_type
    second_bytes = None
    second_type = None
    if second_frame is not None:
        second_type = second_frame.content_type
        second_bytes = await _read_limited(second_frame, MAX_PHOTO_BYTES)
        if len(second_bytes) > MAX_PHOTO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="The second poster frame is too large for the beta video.",
            )
    audio_bytes = None
    audio_type = None
    if audio is not None:
        audio_type = audio.content_type
        audio_bytes = await _read_limited(audio, MAX_VIDEO_AUDIO_BYTES)
        if not audio_bytes:
            raise HTTPException(
                status_code=400,
                detail="The voiceover audio is empty. Create it again and try once more.",
            )
        if len(audio_bytes) > MAX_VIDEO_AUDIO_BYTES:
            raise HTTPException(
                status_code=413,
                detail="The voiceover audio is too large to add to the video.",
            )
    video_bytes = await run_in_threadpool(
        create_beta_video,
        frame_bytes=frame_bytes,
        frame_content_type=frame_type,
        second_frame_bytes=second_bytes or None,
        second_frame_content_type=second_type,
        audio_bytes=audio_bytes,
        audio_content_type=audio_type,
    )
    return Response(
        content=video_bytes,
        media_type="video/mp4",
        headers={
            "Content-Disposition": 'inline; filename="autoad-beta-video.mp4"',
            "Cache-Control": "no-store",
        },
    )
