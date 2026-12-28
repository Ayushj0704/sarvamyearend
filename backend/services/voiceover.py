"""Voiceover generation with Bulbul v4 Flash."""

from __future__ import annotations

import base64
import binascii
import logging

import httpx
from fastapi import HTTPException
from sarvamai.core.api_error import ApiError

from ..config import BULBUL_MODEL, REQUEST_TIMEOUT_SECONDS, VOICE_SETTINGS
from ..errors import sarvam_error_response
from .sarvam import get_client

logger = logging.getLogger("autoad")


def create_voiceover(script: str, language: str) -> bytes:
    voice = VOICE_SETTINGS.get(language)
    if not voice:
        raise HTTPException(
            status_code=422,
            detail=(
                "Voiceover is not available for Maithili yet. Sarvam Bulbul "
                "supports 11 languages; Maithili ad text and voice input are "
                "still available."
            ),
        )
    client = get_client()

    try:
        response = client.text_to_speech.convert(
            text=script,
            language_code=voice["language_code"],
            model=BULBUL_MODEL,
            speaker=voice["speaker"],
            output_audio_codec="wav",
            enable_preprocessing=True,
            request_options={
                "timeout_in_seconds": REQUEST_TIMEOUT_SECONDS,
                # One click = exactly one API call; no automatic retries.
                "max_retries": 0,
            },
        )
    except ApiError as exc:
        raise sarvam_error_response(
            exc,
            "Sarvam could not create audio from this script. Please shorten or edit it and try again.",
        ) from None
    except httpx.TimeoutException:
        logger.warning("Bulbul request timed out")
        raise HTTPException(
            status_code=504,
            detail="Creating the voiceover took too long. Please try again.",
        ) from None
    except httpx.HTTPError:
        logger.warning("Could not reach Sarvam for voiceover")
        raise HTTPException(
            status_code=502,
            detail="Could not reach Sarvam. Check the server's internet connection and try again.",
        ) from None

    try:
        audio_b64 = response.audios[0]
        if not isinstance(audio_b64, str):
            raise TypeError("Audio payload is not a base64 string")
        audio_bytes = base64.b64decode(audio_b64, validate=True)
    except (AttributeError, IndexError, TypeError, ValueError, binascii.Error):
        logger.warning("Bulbul returned no usable audio")
        raise HTTPException(
            status_code=502,
            detail="Sarvam returned no audio. Please try again.",
        ) from None

    if not audio_bytes:
        logger.warning("Bulbul returned empty audio")
        raise HTTPException(
            status_code=502,
            detail="Sarvam returned empty audio. Please try again.",
        )
    return audio_bytes
