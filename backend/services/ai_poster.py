"""Prompt building and orchestration for Treg-generated final posters."""

from __future__ import annotations

import base64
import logging
import re
import uuid
from dataclasses import dataclass

from fastapi import HTTPException

from ..config import LANGUAGE_NAMES, MAX_AI_POSTER_BYTES
from ..schemas import AiPosterRequest, AiPosterResponse
from .supabase_storage import StorageError, storage_configured, upload_media
from .treg import (
    TregClient,
    TregError,
    configured_image_routes,
    safe_idempotency_key,
)

logger = logging.getLogger("autoad")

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


def build_poster_prompt(payload: AiPosterRequest) -> str:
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
        "- Output a polished final artwork, not a mockup, screenshot, collage of options or bordered template.",
    ]
    return "\n".join(lines)


@dataclass
class PosterResult:
    response: AiPosterResponse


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


def generate_ai_poster(
    payload: AiPosterRequest,
    *,
    client: TregClient | None = None,
) -> AiPosterResponse:
    route = resolve_route(payload.route)
    prompt = build_poster_prompt(payload)
    treg = client or TregClient()
    key = safe_idempotency_key(
        payload.idempotency_key,
        f"{payload.business_name}|{payload.headline}|{payload.language}|{route}",
    )
    try:
        result = treg.generate_image(
            prompt,
            feature="ai-poster",
            idempotency_key=key,
            route=route,
            size="1:1",
            resolution="1K",
        )
    except TregError as exc:
        logger.info("Treg poster generation failed: %s", exc.code)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    if len(result.image_bytes) > MAX_AI_POSTER_BYTES:
        raise HTTPException(status_code=502, detail="The generated poster is too large.")
    mime = result.mime_type or "image/png"
    extension = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
    }.get(mime, "png")
    media_path = ""
    storage = "inline"
    notes: list[str] = []
    if storage_configured():
        path = f"ai-posters/{uuid.uuid4().hex}.{extension}"
        try:
            stored = upload_media(result.image_bytes, path=path, mime_type=mime)
            media_path = stored.path
            storage = "supabase"
        except StorageError:
            notes.append(
                "Private media storage was unavailable, so this poster is kept inline for now."
            )
    else:
        notes.append("Private media storage is not configured; the poster is kept inline.")
    encoded = base64.b64encode(result.image_bytes).decode("ascii")
    message = "AI poster generated with Treg."
    if notes:
        message = f"{message} {' '.join(notes)}"
    return AiPosterResponse(
        ok=True,
        status="completed",
        image_base64=encoded,
        mime_type=mime,
        prompt=prompt,
        route=result.route,
        call_id=result.call_id,
        cost_micro=result.cost_micro,
        media_path=media_path,
        storage=storage,
        message=message,
    )
