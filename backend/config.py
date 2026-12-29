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
MAX_PRODUCT_LINK_CHARS = 500
MAX_PRODUCT_INSIGHTS_CHARS = 2000
MAX_SOCIAL_LINK_CHARS = 300
MAX_SOCIAL_INSIGHT_SUMMARY_CHARS = 800
MAX_SOCIAL_INSIGHT_HANDLE_CHARS = 80
MAX_SOCIAL_INSIGHT_URL_CHARS = 300
SOCIAL_INSIGHT_TTL_SECONDS = 7 * 24 * 60 * 60
SOCIAL_PREVIEW_CACHE_TTL_SECONDS = 10 * 60
SOCIAL_PREVIEW_RATE_LIMIT = 20
SOCIAL_PREVIEW_RATE_WINDOW_SECONDS = 10 * 60
MAX_OCCASION_CHARS = 500
MAX_CHANGE_REQUEST_CHARS = 500
MAX_IDEA_TITLE_CHARS = 160
MAX_IDEA_REASON_CHARS = 600
MAX_CONTENT_PIECE_CHARS = 4000
MAX_PROMPT_HISTORY = 3
MAX_REVISION_STYLE_ADS = 2
MAX_PHOTO_BYTES = 8 * 1024 * 1024
MAX_OVERLAY_BYTES = 4 * 1024 * 1024
MAX_VIDEO_AUDIO_BYTES = 10 * 1024 * 1024
MAX_CANVA_POSTER_BYTES = 12 * 1024 * 1024
MAX_CANVA_VIDEO_BYTES = 60 * 1024 * 1024
VIDEO_MIN_SECONDS = 5.0
VIDEO_MAX_SECONDS = 20.0
VIDEO_DEFAULT_SECONDS = 8.0
VIDEO_TIMEOUT_SECONDS = 90
VIDEO_WIDTH = 720
VIDEO_HEIGHT = 1280
VIDEO_FPS = 25
FFMPEG_BIN = os.getenv("FFMPEG_BIN", "ffmpeg")
FFPROBE_BIN = os.getenv("FFPROBE_BIN", "ffprobe")

SARVAM_MODEL = "sarvam-105b"
SAARAS_MODEL = "saaras:v4"
BULBUL_MODEL = "bulbul:v4-flash"
REQUEST_TIMEOUT_SECONDS = 60

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi (Devanagari script)",
    "bn": "Bengali (Bengali script)",
    "gu": "Gujarati (Gujarati script)",
    "kn": "Kannada (Kannada script)",
    "ml": "Malayalam (Malayalam script)",
    "mr": "Marathi (Devanagari script)",
    "od": "Odia (Odia script)",
    "pa": "Punjabi (Gurmukhi script)",
    "ta": "Tamil (Tamil script)",
    "te": "Telugu (Telugu script)",
    "mai": "Maithili (Devanagari script)",
}

# Bulbul v4 Flash supports these 11 BCP-47 language codes. Speakers are
# dedicated persona IDs from Sarvam's voice catalog where one exists.
# Maithili (mai) is text/input only; Sarvam Saaras v4 supports mai-IN speech
# recognition, while Bulbul v4 does not currently offer Maithili speech synthesis.
VOICE_SETTINGS = {
    "en": {"language_code": "en-IN", "speaker": "simran_en_sales"},
    "hi": {"language_code": "hi-IN", "speaker": "aparna_hi_customer"},
    "bn": {"language_code": "bn-IN", "speaker": "roopa_bn_conversational"},
    "gu": {"language_code": "gu-IN", "speaker": "pooja_gu_customer"},
    "kn": {"language_code": "kn-IN", "speaker": "yashas_kn_sales"},
    "ml": {"language_code": "ml-IN", "speaker": "sreejith_ml_customer"},
    "mr": {"language_code": "mr-IN", "speaker": "neha_mr_narration"},
    "od": {"language_code": "od-IN", "speaker": "ipsita_or_customer"},
    "pa": {"language_code": "pa-IN", "speaker": "anand_pa_customer"},
    "ta": {"language_code": "ta-IN", "speaker": "gokul_ta_narration"},
    "te": {"language_code": "te-IN", "speaker": "kavitha_te_narration"},
}


def get_sarvam_api_key() -> str | None:
    """Return the backend-only Sarvam key without exposing it anywhere else."""
    return os.getenv("SARVAM_API_KEY")


def is_sarvam_key_configured() -> bool:
    return bool(get_sarvam_api_key())
