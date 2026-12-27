"""Friendly API error responses."""

from __future__ import annotations

import logging

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sarvamai.core.api_error import ApiError

from .config import (
    MAX_CHANGE_REQUEST_CHARS,
    MAX_DESCRIPTION_CHARS,
    MAX_OCCASION_CHARS,
    MAX_VOICEOVER_CHARS,
)

logger = logging.getLogger("autoad")


async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    message = "Please check your input and try again."
    for error in exc.errors():
        location = error.get("loc", ())
        location_names = [str(part) for part in location]
        top_level = location_names[1] if len(location_names) > 1 else ""
        error_type = error.get("type", "")

        if "language" in location:
            message = "Please choose a supported language."
            break
        if top_level == "profile":
            message = (
                "This project profile is incomplete. Update the project profile "
                "and try again."
            )
            break
        if top_level == "recent_ads":
            message = (
                "The recent ads context could not be used. Reload the project "
                "and try again."
            )
            break
        if top_level == "occasion":
            if error_type == "string_too_long":
                message = (
                    f"Occasion is too long. Please keep it under "
                    f"{MAX_OCCASION_CHARS:,} characters."
                )
            else:
                message = "Describe the occasion first."
            break
        if top_level == "idea":
            message = "Choose an idea before creating the ad."
            break
        if top_level == "current_ad":
            message = (
                "This saved ad could not be revised. Reload the page and try "
                "again."
            )
            break
        if top_level == "change_request":
            if error_type == "string_too_long":
                message = (
                    f"Change request is too long. Please keep it under "
                    f"{MAX_CHANGE_REQUEST_CHARS:,} characters."
                )
            else:
                message = "Describe the change you want first."
            break
        if "text" in location:
            if error_type == "string_too_long":
                message = (
                    f"Description is too long. Please keep it under "
                    f"{MAX_DESCRIPTION_CHARS:,} characters."
                )
            else:
                message = "Please describe your product or business first."
            break
        if "script" in location:
            if error_type == "string_too_long":
                message = (
                    f"Voiceover script is too long. Please keep it under "
                    f"{MAX_VOICEOVER_CHARS:,} characters."
                )
            else:
                message = "Please write a voiceover script first."
            break
        if top_level == "photo":
            message = "Choose a product photo first."
            break
        if top_level == "audio":
            message = "The voiceover audio could not be read. Create it again."
            break
        if "file" in location:
            message = "Please choose an audio file first."
            break
    return JSONResponse(status_code=422, content={"detail": message})


def sarvam_error_response(exc: ApiError, bad_request_detail: str) -> HTTPException:
    status = exc.status_code
    logger.warning("Sarvam API error (status=%s)", status)

    if status in (400, 422):
        return HTTPException(status_code=400, detail=bad_request_detail)
    if status in (401, 403):
        return HTTPException(
            status_code=500,
            detail="Sarvam rejected the API key. Check SARVAM_API_KEY in .env and restart the server.",
        )
    if status == 402:
        return HTTPException(
            status_code=402,
            detail="Your Sarvam account has no credits left. Add credits and try again.",
        )
    if status == 429:
        return HTTPException(
            status_code=429,
            detail="Sarvam rate limit reached. Please wait a few seconds and try again.",
        )
    if status in (408, 504):
        return HTTPException(
            status_code=504,
            detail="Sarvam took too long to respond. Please try again.",
        )
    if status in (500, 502, 503) or (status is not None and 520 <= status <= 529):
        return HTTPException(
            status_code=503,
            detail="Sarvam is temporarily unavailable. Please try again in a moment.",
        )
    return HTTPException(
        status_code=502,
        detail=f"Sarvam returned an unexpected error (status {status}). Please try again.",
    )
