"""Speech-to-text with Saaras v4."""

from __future__ import annotations

import logging
from pathlib import Path

import httpx
from fastapi import HTTPException
from sarvamai.core.api_error import ApiError

from ..config import REQUEST_TIMEOUT_SECONDS, SAARAS_MODEL
from ..errors import sarvam_error_response
from ..schemas import TranscriptResponse
from .sarvam import get_client

logger = logging.getLogger("autoad")


def transcribe_audio(
    audio_bytes: bytes, filename: str, content_type: str | None
) -> TranscriptResponse:
    client = get_client()
    safe_name = Path(filename or "audio.webm").name[:120] or "audio.webm"
    # Sarvam validates the bare MIME type; strip parameters like ";codecs=opus".
    bare_content_type = (
        (content_type or "application/octet-stream").split(";", 1)[0].strip().lower()
        or "application/octet-stream"
    )
    file_tuple = (safe_name, audio_bytes, bare_content_type)

    try:
        response = client.speech_to_text.transcribe(
            file=file_tuple,
            model=SAARAS_MODEL,
            mode="transcribe",
            request_options={
                "timeout_in_seconds": REQUEST_TIMEOUT_SECONDS,
                # One upload = exactly one API call; no automatic retries.
                "max_retries": 0,
            },
        )
    except ApiError as exc:
        raise sarvam_error_response(
            exc,
            "Sarvam could not read this audio. Check that it is a supported audio "
            "format and is 30 seconds or shorter.",
        ) from None
    except httpx.TimeoutException:
        logger.warning("Saaras request timed out")
        raise HTTPException(
            status_code=504,
            detail="Transcription took too long. Try a shorter clip or try again.",
        ) from None
    except httpx.HTTPError:
        logger.warning("Could not reach Sarvam for transcription")
        raise HTTPException(
            status_code=502,
            detail="Could not reach Sarvam. Check the server's internet connection and try again.",
        ) from None

    transcript = (getattr(response, "transcript", None) or "").strip()
    if not transcript:
        raise HTTPException(
            status_code=422,
            detail="No speech was detected in the audio. Try again or type below.",
        )
    return TranscriptResponse(
        transcript=transcript,
        language_code=getattr(response, "language_code", None),
    )
