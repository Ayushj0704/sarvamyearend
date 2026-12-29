"""Backend configuration and shared constants."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

# Load the server-side key from the repository root .env file.
load_dotenv(BASE_DIR / ".env")

MAX_DESCRIPTION_CHARS = 20000
MAX_AUDIO_BYTES = 25 * 1024 * 1024
MAX_VOICEOVER_CHARS = 20000
MAX_BUSINESS_NAME_CHARS = 2000
MAX_PRODUCTS_CHARS = 20000
MAX_PRICES_CHARS = 10000
MAX_PRODUCT_LINK_CHARS = 4000
MAX_PRODUCT_INSIGHTS_CHARS = 20000
MAX_SOCIAL_LINK_CHARS = 2000
MAX_SOCIAL_INSIGHT_SUMMARY_CHARS = 10000
MAX_SOCIAL_INSIGHT_HANDLE_CHARS = 500
MAX_SOCIAL_INSIGHT_URL_CHARS = 2000
SOCIAL_INSIGHT_TTL_SECONDS = 7 * 24 * 60 * 60
SOCIAL_PREVIEW_CACHE_TTL_SECONDS = 10 * 60
SOCIAL_PREVIEW_RATE_LIMIT = 20
SOCIAL_PREVIEW_RATE_WINDOW_SECONDS = 10 * 60
MAX_OCCASION_CHARS = 10000
MAX_CHANGE_REQUEST_CHARS = 10000
MAX_IDEA_TITLE_CHARS = 1000
MAX_IDEA_REASON_CHARS = 4000
MAX_CONTENT_PIECE_CHARS = 50000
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

# Image generation defaults to Cloudflare Workers AI when configured; Treg
# remains available as an optional legacy backend route. Sarvam remains the
# only provider for ad copy, direction, language and voice.
IMAGE_PROVIDER = os.getenv("IMAGE_PROVIDER", "").strip().lower()
CLOUDFLARE_IMAGE_MODEL = os.getenv(
    "CLOUDFLARE_IMAGE_MODEL", "@cf/black-forest-labs/flux-1-schnell"
)
CLOUDFLARE_IMAGE_STEPS = int(os.getenv("CLOUDFLARE_IMAGE_STEPS", "6"))
CLOUDFLARE_TIMEOUT_SECONDS = int(os.getenv("CLOUDFLARE_TIMEOUT_SECONDS", "90"))

TREG_API_BASE = os.getenv("TREG_API_BASE", "https://treg.to").rstrip("/")
TREG_IMAGE_MODEL = os.getenv(
    "TREG_IMAGE_MODEL", "reapi.image-gen.gemini-3-pro-image"
)
TREG_IMAGE_RETRY_MODEL = os.getenv(
    "TREG_IMAGE_RETRY_MODEL", "replicate.image-gen.nano-banana-2-1"
)
TREG_IMAGE_RETRY_ALT_MODEL = os.getenv(
    "TREG_IMAGE_RETRY_ALT_MODEL", "replicate.image-gen.flux-schnell"
)
TREG_CONTEXT_MODEL = os.getenv("TREG_CONTEXT_MODEL", "treg.web.extract")
# Per-route maximum USD ceilings sent as X-Treg-Route-Max-Cost. Nano Banana 2
# reserves more than the primary route, so it needs its own higher default cap.
TREG_ROUTE_MAX_COST_USD = os.getenv("TREG_ROUTE_MAX_COST_USD", "0.05")
TREG_RETRY_MAX_COST_USD = os.getenv("TREG_RETRY_MAX_COST_USD", "0.15")
TREG_RETRY_ALT_MAX_COST_USD = os.getenv(
    "TREG_RETRY_ALT_MAX_COST_USD", "0.05"
)
TREG_POLL_TIMEOUT_SECONDS = int(os.getenv("TREG_POLL_TIMEOUT_SECONDS", "120"))
TREG_POLL_INTERVAL_SECONDS = float(os.getenv("TREG_POLL_INTERVAL_SECONDS", "3"))

# Supabase private media storage and workspace persistence.
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_MEDIA_BUCKET = os.getenv("SUPABASE_MEDIA_BUCKET", "autoad-media")
SUPABASE_SIGNED_URL_TTL_SECONDS = int(
    os.getenv("SUPABASE_SIGNED_URL_TTL_SECONDS", "3600")
)
DATABASE_URL = os.getenv("DATABASE_URL", "")
APP_SESSION_SECRET = os.getenv("APP_SESSION_SECRET", "")
WORKSPACE_COOKIE = "autoad_workspace"
WORKSPACE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60
MAX_AI_POSTER_BYTES = 16 * 1024 * 1024
MAX_LOGO_BYTES = 375_000
MAX_LOGO_DATA_URL_CHARS = 500_000
MAX_BETA_VIDEO_FRAMES = 2


def get_cloudflare_account_id() -> str | None:
    """Return the backend-only Cloudflare account ID."""
    return (os.getenv("CLOUDFLARE_ACCOUNT_ID") or "").strip() or None


def get_cloudflare_api_token() -> str | None:
    """Return the backend-only Cloudflare Workers AI API token."""
    return (os.getenv("CLOUDFLARE_API_TOKEN") or "").strip() or None


def is_cloudflare_configured() -> bool:
    return bool(get_cloudflare_account_id() and get_cloudflare_api_token())


def get_treg_token() -> str | None:
    """Return the backend-only Treg token without exposing it elsewhere."""
    return os.getenv("TREG_TOKEN") or None


def active_image_provider() -> str:
    """Return 'cloudflare', 'treg' or 'none' based on runtime env."""
    forced = os.getenv("IMAGE_PROVIDER", "").strip().lower()
    if forced == "cloudflare" and is_cloudflare_configured():
        return "cloudflare"
    if forced == "treg" and get_treg_token():
        return "treg"
    if is_cloudflare_configured():
        return "cloudflare"
    if get_treg_token():
        return "treg"
    return "none"


def get_supabase_secret_key() -> str | None:
    """Return the backend-only Supabase server key."""
    return os.getenv("SUPABASE_SECRET_KEY") or None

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
