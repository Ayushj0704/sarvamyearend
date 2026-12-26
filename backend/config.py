"""Backend configuration and shared constants."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

# Load the server-side key from the repository root .env file.
load_dotenv(BASE_DIR / ".env")

MAX_DESCRIPTION_CHARS = 2000
MAX_AUDIO_BYTES = 10 * 1024 * 1024
MAX_VOICEOVER_CHARS = 2500
MAX_BUSINESS_NAME_CHARS = 80
MAX_PRODUCTS_CHARS = 1200
MAX_PRICES_CHARS = 500
MAX_OCCASION_CHARS = 500
MAX_IDEA_TITLE_CHARS = 160
MAX_IDEA_REASON_CHARS = 600
MAX_CONTENT_PIECE_CHARS = 4000
MAX_PROMPT_HISTORY = 3
SARVAM_MODEL = "sarvam-105b"
SAARAS_MODEL = "saaras:v4"
BULBUL_MODEL = "bulbul:v4-flash"
REQUEST_TIMEOUT_SECONDS = 60

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi (Devanagari script)",
}

# Bulbul v4 Flash personas from Sarvam's "best practices" voice picks (sales use case).
VOICE_SETTINGS = {
    "en": {"language_code": "en-IN", "speaker": "simran_en_sales"},
    "hi": {"language_code": "hi-IN", "speaker": "aparna_hi_customer"},
}


def get_sarvam_api_key() -> str | None:
    """Return the backend-only Sarvam key without exposing it anywhere else."""
    return os.getenv("SARVAM_API_KEY")


def is_sarvam_key_configured() -> bool:
    return bool(get_sarvam_api_key())
