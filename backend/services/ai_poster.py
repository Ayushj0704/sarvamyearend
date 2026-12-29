"""Prompt building and orchestration for AI poster generation."""

from __future__ import annotations

import base64
import logging
import os
import re
import uuid
from dataclasses import dataclass

from fastapi import HTTPException

from ..config import (
    CLOUDFLARE_IMAGE_MODEL,
    LANGUAGE_NAMES,
    MAX_AI_POSTER_BYTES,
    MAX_LOGO_BYTES,
    active_image_provider,
)
from ..schemas import AiPosterRequest, AiPosterResponse
from .cloudflare_ai import CloudflareAIClient, CloudflareAIError
from .supabase_storage import (
    StorageError,
    delete_media,
    storage_configured,
    upload_media,
)
from .treg import (
    TregClient,
    TregError,
    configured_image_routes,
    safe_idempotency_key,
)

logger = logging.getLogger("autoad")

LOGO_DATA_URL_RE = re.compile(
    r"^data:(image/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$"
)
LOGO_EXTENSIONS = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
}

PALETTE_BRIEFS = {
    "cobalt": "warm ivory paper with saturated cobalt blue, soft sky blue and a small mint accent",
    "mint": "soft warm cream with mint teal, deep forest green and a thin coral accent",
    "amber": "warm cream with marigold amber, terracotta and a deep cocoa accent",
    "rose": "warm blush paper with hibiscus rose, marigold and a deep plum accent",
    "forest": "warm oat paper with deep forest green, sage and a soft butter yellow accent",
}

LAYOUT_BRIEFS = {
    "poster": "a confident editorial typographic poster with one strong hero visual, generous margins and a clear reading order from headline to CTA",
    "frame": "a premium framed product composition where the hero visual sits in a clean arch or rounded frame with refined editorial typography around it",
    "split": "a modern split composition with a bold flat colour block on one side and the hero subject and typography balanced on the other",
}


def _clean(value: str, limit: int) -> str:
    clean = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", " ", value or "")
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean[:limit]


def build_poster_prompt(
    payload: AiPosterRequest,
    *,
    include_logo_reference: bool | None = None,
) -> str:
    if include_logo_reference is None:
        include_logo_reference = bool(payload.logo_data_url)
    language = LANGUAGE_NAMES.get(payload.language, "English")
    palette = PALETTE_BRIEFS.get(payload.palette, PALETTE_BRIEFS["cobalt"])
    layout = LAYOUT_BRIEFS.get(payload.poster_layout, LAYOUT_BRIEFS["poster"])
    business = _clean(payload.business_name, 80)
    headline = _clean(payload.headline, 160)
    subheadline = _clean(payload.subheadline, 240)
    cta = _clean(payload.cta, 120)
    occasion = _clean(payload.occasion, 160)
    products = _clean(payload.products, 700)
    prices = _clean(payload.prices, 260)
    insights = _clean(payload.product_insights, 700)
    social = _clean(payload.social_context, 500)

    facts: list[str] = []
    if products:
        facts.append(f"What the business sells: {products}")
    if prices:
        facts.append(f"Only use these real prices if shown: {prices}")
    if occasion:
        facts.append(f"Campaign moment: {occasion}")
    if insights:
        facts.append(f"Verified product page notes: {insights}")
    if social:
        facts.append(f"Business context from their social presence: {social}")
    facts_block = "\n".join(f"- {item}" for item in facts) or "- Small independent business"

    lines = [
        "Create ONE finished, social-ready advertising poster as a single flat image.",
        "Art direction: " + layout + ".",
        "Colour and material direction: " + palette + "; subtle paper grain, crisp shapes, real depth, editorial craft.",
        "Format: square 1:1 social post, high resolution, edge-to-edge artwork with nothing cropped.",
        f"Language for every visible word: {language}.",
        "",
        "Render these exact words legibly. Copy them character by character and do not translate, shorten or rewrite them:",
        f'- Headline: "{headline}"',
    ]
    if subheadline:
        lines.append(f'- Supporting line: "{subheadline}"')
    if cta:
        lines.append(f'- Call to action: "{cta}"')
    lines.append(f'- Business name: "{business}"')
    if include_logo_reference:
        lines += [
            "",
            "Brand logo reference:",
            "- Image 1 is the business's actual supplied brand logo.",
            "- Reproduce that logo faithfully and keep its shapes, colours and lettering intact. Do not redraw it or invent a new logo.",
            "- Place the logo cleanly where a brand mark belongs, with clear space around it.",
            "- If the logo already contains the business name, do not repeat the business name again as separate text.",
        ]
    lines += [
        "",
        "Business facts (use only what helps the visual; never invent offers, prices, awards or claims):",
        facts_block,
        "",
        "Strict rules:",
        "- Include only the visible text listed above. No extra slogans, labels, watermarks, signatures, UI chrome or gibberish.",
        "- Every letter must be correctly formed and spelled in the requested script. Never replace the requested script with English.",
        "- Keep text high-contrast, large and comfortably inside safe margins.",
        "- Make the product or service feel tangible and specific to this business; do not use generic stock-photo scenes.",
        "- If the business details are sparse, use tasteful abstract or still-life imagery instead of inventing facts.",
        "- Use a supplied logo reference only as the brand mark; never use it as a background, pattern or distorted decoration.",
        "- Output a polished final artwork, not a mockup, screenshot, collage of options or bordered template.",
    ]
    return "\n".join(lines)


@dataclass
class PosterResult:
    response: AiPosterResponse


def _decode_logo_data_url(value: str) -> tuple[bytes, str, str]:
    raw = (value or "").strip()
    match = LOGO_DATA_URL_RE.match(raw)
    if not match:
        raise HTTPException(
            status_code=400,
            detail="The logo must be a PNG, JPG or WebP image.",
        )
    mime_type, encoded = match.groups()
    try:
        logo_bytes = base64.b64decode(encoded, validate=True)
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="The logo image could not be read. Choose another PNG, JPG or WebP image.",
        ) from None
    if not logo_bytes:
        raise HTTPException(status_code=400, detail="The logo image was empty.")
    if len(logo_bytes) > MAX_LOGO_BYTES:
        raise HTTPException(
            status_code=400,
            detail="The logo image is too large. Choose a smaller PNG, JPG or WebP image.",
        )
    detected = ""
    if logo_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        detected = "image/png"
    elif logo_bytes.startswith(b"\xff\xd8\xff"):
        detected = "image/jpeg"
    elif logo_bytes[:4] == b"RIFF" and logo_bytes[8:12] == b"WEBP":
        detected = "image/webp"
    if detected != mime_type:
        raise HTTPException(
            status_code=400,
            detail="The logo image could not be read. Choose another PNG, JPG or WebP image.",
        )
    return logo_bytes, mime_type, LOGO_EXTENSIONS[mime_type]


def _prepare_logo_reference(
    payload: AiPosterRequest,
    route: str,
    notes: list[str],
) -> tuple[str, str, str]:
    """Return prompt, temporary reference URL and temp storage path."""
    if not payload.logo_data_url:
        return build_poster_prompt(payload), "", ""
    if "flux" in route.lower():
        notes.append(
            "FLUX Schnell does not accept a logo reference image, so this poster "
            "was generated without the supplied logo. Add your logo in Canva."
        )
        return build_poster_prompt(payload, include_logo_reference=False), "", ""
    logo_bytes, logo_mime, logo_ext = _decode_logo_data_url(payload.logo_data_url)
    if not storage_configured():
        raise HTTPException(
            status_code=503,
            detail=(
                "Attaching your business logo needs private media storage on "
                "this server. Remove the logo or configure Supabase storage."
            ),
        )
    temp_path = f"brand-logos/temp-{uuid.uuid4().hex}.{logo_ext}"
    try:
        stored = upload_media(
            logo_bytes,
            path=temp_path,
            mime_type=logo_mime,
            with_signed_url=True,
        )
    except StorageError as exc:
        logger.info("Temporary logo upload failed: %s", exc.status_code)
        status = 503 if exc.status_code == 503 else 502
        raise HTTPException(
            status_code=status,
            detail=(
                "Could not attach your logo to private media storage. "
                "Try again or remove the logo."
            ),
        ) from exc
    uploaded_path = stored.path or temp_path
    if not stored.signed_url:
        delete_media(uploaded_path)
        raise HTTPException(
            status_code=502,
            detail=(
                "Could not prepare your logo for AI poster generation. "
                "Try again or remove the logo."
            ),
        )
    return (
        build_poster_prompt(payload, include_logo_reference=True),
        stored.signed_url,
        uploaded_path,
    )


def resolve_route(requested: str, allow_retry: bool = True) -> str:
    primary, retry, retry_alt = configured_image_routes()
    allowed = {primary}
    if allow_retry:
        allowed.update({retry, retry_alt})
    route = (requested or "").strip()
    if not route:
        return primary
    if route not in allowed:
        raise HTTPException(
            status_code=400,
            detail="Choose one of the configured Treg image routes.",
        )
    return route


def build_compact_poster_prompt(payload: AiPosterRequest) -> str:
    """Build a crisp <=2048-char prompt tailored for FLUX Workers AI models."""
    language = LANGUAGE_NAMES.get(payload.language, "English")
    palette = PALETTE_BRIEFS.get(payload.palette, PALETTE_BRIEFS["cobalt"])
    layout = LAYOUT_BRIEFS.get(payload.poster_layout, LAYOUT_BRIEFS["poster"])
    business = _clean(payload.business_name, 80)
    headline = _clean(payload.headline, 120)
    subheadline = _clean(payload.subheadline, 140)
    cta = _clean(payload.cta, 80)
    occasion = _clean(payload.occasion, 100)
    products = _clean(payload.products, 280)
    prices = _clean(payload.prices, 120)

    lines = [
        "One finished 1:1 square social advertising poster, flat edge-to-edge editorial graphic.",
        f"Layout: {layout}.",
        f"Palette: {palette}. Subtle paper grain, crisp shapes, rich studio product visual.",
        f"Visible text language: {language}. Render exact spelling legibly:",
        f'- Headline: "{headline}"',
    ]
    if subheadline:
        lines.append(f'- Subheadline: "{subheadline}"')
    if cta:
        lines.append(f'- CTA: "{cta}"')
    lines.append(f'- Brand: "{business}"')
    if products:
        lines.append(f"Products: {products}")
    if prices:
        lines.append(f"Real price: {prices}")
    if occasion:
        lines.append(f"Occasion: {occasion}")
    lines.append(
        "No extra slogans, watermarks, UI chrome, gibberish, mockups or invented offers."
    )
    return "\n".join(lines)[:2048]


def _store_and_respond(
    *,
    image_bytes: bytes,
    mime_type: str,
    prompt: str,
    route: str,
    call_id: str,
    cost_micro: int,
    notes: list[str],
) -> AiPosterResponse:
    if len(image_bytes) > MAX_AI_POSTER_BYTES:
        raise HTTPException(
            status_code=502, detail="The generated poster is too large."
        )
    mime = mime_type or "image/png"
    extension = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
    }.get(mime, "png")
    media_path = ""
    storage = "inline"
    if storage_configured():
        path = f"ai-posters/{uuid.uuid4().hex}.{extension}"
        try:
            stored = upload_media(image_bytes, path=path, mime_type=mime)
            media_path = stored.path
            storage = "supabase"
        except StorageError:
            notes.append(
                "Private media storage was unavailable, so this poster is kept inline for now."
            )
    encoded = base64.b64encode(image_bytes).decode("ascii")
    message = "AI poster generated."
    if notes:
        message = f"{message} {' '.join(notes)}"
    return AiPosterResponse(
        ok=True,
        status="completed",
        image_base64=encoded,
        mime_type=mime,
        prompt=prompt,
        route=route,
        call_id=call_id,
        cost_micro=cost_micro,
        media_path=media_path,
        storage=storage,
        message=message,
    )


def generate_ai_poster(
    payload: AiPosterRequest,
    *,
    client: TregClient | None = None,
    cloudflare_client: CloudflareAIClient | None = None,
) -> AiPosterResponse:
    notes: list[str] = []
    # Respect an explicitly injected client (used by tests) or choose active provider.
    use_cloudflare = cloudflare_client is not None or (
        client is None and active_image_provider() == "cloudflare"
    )
    if use_cloudflare:
        cf = cloudflare_client or CloudflareAIClient()
        model = (
            os.getenv("CLOUDFLARE_IMAGE_MODEL") or CLOUDFLARE_IMAGE_MODEL
        ).strip()
        if payload.logo_data_url:
            notes.append(
                "Tip: add your logo directly in Canva for sharpest placement."
            )
        compact_prompt = build_compact_poster_prompt(payload)
        try:
            result = cf.generate_image(compact_prompt, model=model)
        except CloudflareAIError as exc:
            logger.info("Cloudflare poster generation failed: %s", exc.code)
            raise HTTPException(
                status_code=exc.status_code, detail=exc.message
            ) from exc
        return _store_and_respond(
            image_bytes=result.image_bytes,
            mime_type=result.mime_type,
            prompt=compact_prompt,
            route=result.route,
            call_id=result.call_id,
            cost_micro=result.cost_micro,
            notes=notes,
        )

    route = resolve_route(payload.route)
    logo_path = ""
    treg = client or TregClient()
    key = safe_idempotency_key(
        payload.idempotency_key,
        f"{payload.business_name}|{payload.headline}|{payload.language}|{route}",
    )
    try:
        prompt, logo_reference_url, logo_path = _prepare_logo_reference(
            payload, route, notes
        )
        try:
            result = treg.generate_image(
                prompt,
                feature="ai-poster",
                idempotency_key=key,
                route=route,
                size="1:1",
                resolution="1K",
                reference_image_url=logo_reference_url,
            )
        except TregError as exc:
            logger.info("Treg poster generation failed: %s", exc.code)
            raise HTTPException(
                status_code=exc.status_code, detail=exc.message
            ) from exc
    finally:
        if logo_path:
            delete_media(logo_path)

    return _store_and_respond(
        image_bytes=result.image_bytes,
        mime_type=result.mime_type,
        prompt=prompt,
        route=result.route,
        call_id=result.call_id,
        cost_micro=result.cost_micro,
        notes=notes,
    )
