"""Service health check."""

from __future__ import annotations

from fastapi import APIRouter

from ..config import is_sarvam_key_configured

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "sarvam_key_configured": is_sarvam_key_configured(),
    }
