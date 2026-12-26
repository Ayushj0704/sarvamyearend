"""Speech-to-text and voiceover routes."""

from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from ..config import MAX_AUDIO_BYTES
from ..schemas import TranscriptResponse, VoiceoverRequest
from ..services.transcription import transcribe_audio
from ..services.voiceover import create_voiceover

router = APIRouter(prefix="/api", tags=["speech"])


@router.post("/transcribe", response_model=TranscriptResponse)
async def transcribe(file: UploadFile = File(...)) -> TranscriptResponse:
    # It is not saved to disk; only the bytes are forwarded to Sarvam.
    audio_bytes = await file.read(MAX_AUDIO_BYTES + 1)
    filename = file.filename or "audio.webm"
    content_type = file.content_type
    await file.close()

    if not audio_bytes:
        raise HTTPException(
            status_code=400,
            detail="The audio file is empty. Please record again or choose another file.",
        )
    if len(audio_bytes) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Audio file is too large. Please use a clip of 30 seconds or less.",
        )
    return await run_in_threadpool(
        transcribe_audio, audio_bytes, filename, content_type
    )


@router.post("/voiceover")
def voiceover(request: VoiceoverRequest) -> Response:
    audio_bytes = create_voiceover(request.script, request.language)
    return Response(
        content=audio_bytes,
        media_type="audio/wav",
        headers={
            "Content-Disposition": 'inline; filename="autoad-voiceover.wav"',
            "Cache-Control": "no-store",
        },
    )
