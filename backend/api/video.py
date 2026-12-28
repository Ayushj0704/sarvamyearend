"""Image/photo video ad route."""

from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from ..config import MAX_OVERLAY_BYTES, MAX_PHOTO_BYTES, MAX_VIDEO_AUDIO_BYTES
from ..services.video_ad import create_video_ad

router = APIRouter(prefix="/api", tags=["video"])


async def _read_limited(file: UploadFile, limit: int) -> bytes:
    data = await file.read(limit + 1)
    await file.close()
    return data


@router.post("/video-ad")
async def video_ad(
    photo: UploadFile = File(...),
    overlay: UploadFile | None = File(default=None),
    overlays: list[UploadFile] | None = File(default=None),
    audio: UploadFile | None = File(default=None),
) -> Response:
    photo_bytes = await _read_limited(photo, MAX_PHOTO_BYTES)
    if not photo_bytes:
        raise HTTPException(
            status_code=400,
            detail="The product photo is empty. Choose another photo.",
        )
    if len(photo_bytes) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Photo is too large. Choose a JPG, PNG or WebP under 8 MB.",
        )

    overlay_bytes = None
    if overlay is not None:
        overlay_bytes = await _read_limited(overlay, MAX_OVERLAY_BYTES)
        if not overlay_bytes:
            raise HTTPException(
                status_code=400,
                detail="The video text overlay was empty. Please try again.",
            )
        if len(overlay_bytes) > MAX_OVERLAY_BYTES:
            raise HTTPException(
                status_code=413,
                detail="The video text overlay is too large. Please try again.",
            )

    overlay_bytes_list = None
    if overlays:
        if len(overlays) > 4:
            raise HTTPException(
                status_code=400,
                detail="A video can use at most 4 text scenes.",
            )
        overlay_bytes_list = []
        for item in overlays:
            data = await _read_limited(item, MAX_OVERLAY_BYTES)
            if not data:
                raise HTTPException(
                    status_code=400,
                    detail="The video text overlay was empty. Please try again.",
                )
            if len(data) > MAX_OVERLAY_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="The video text overlay is too large. Please try again.",
                )
            overlay_bytes_list.append(data)

    audio_bytes = None
    audio_content_type = None
    if audio is not None:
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
        audio_content_type = audio.content_type

    video_bytes = await run_in_threadpool(
        create_video_ad,
        photo_bytes=photo_bytes,
        photo_content_type=photo.content_type,
        overlay_bytes=overlay_bytes,
        overlay_bytes_list=overlay_bytes_list,
        audio_bytes=audio_bytes,
        audio_content_type=audio_content_type,
    )
    return Response(
        content=video_bytes,
        media_type="video/mp4",
        headers={
            "Content-Disposition": 'inline; filename="autoad-video.mp4"',
            "Cache-Control": "no-store",
        },
    )
