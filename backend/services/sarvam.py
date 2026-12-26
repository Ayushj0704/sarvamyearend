"""Shared Sarvam client creation."""

from __future__ import annotations

from fastapi import HTTPException
from sarvamai import SarvamAI

from ..config import get_sarvam_api_key


def get_client() -> SarvamAI:
    api_key = get_sarvam_api_key()
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="Server is missing SARVAM_API_KEY. Add it to .env and restart the server.",
        )
    return SarvamAI(api_subscription_key=api_key)
