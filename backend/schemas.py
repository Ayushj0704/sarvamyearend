"""Request and response models for the AutoAd API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .config import (
    MAX_BUSINESS_NAME_CHARS,
    MAX_CHANGE_REQUEST_CHARS,
    MAX_CONTENT_PIECE_CHARS,
    MAX_DESCRIPTION_CHARS,
    MAX_IDEA_REASON_CHARS,
    MAX_IDEA_TITLE_CHARS,
    MAX_LOGO_DATA_URL_CHARS,
    MAX_OCCASION_CHARS,
    MAX_PRICES_CHARS,
    MAX_PRODUCT_INSIGHTS_CHARS,
    MAX_PRODUCT_LINK_CHARS,
    MAX_PRODUCTS_CHARS,
    MAX_SOCIAL_INSIGHT_HANDLE_CHARS,
    MAX_SOCIAL_INSIGHT_SUMMARY_CHARS,
    MAX_SOCIAL_INSIGHT_URL_CHARS,
    MAX_SOCIAL_LINK_CHARS,
    MAX_PROMPT_HISTORY,
    MAX_REVISION_STYLE_ADS,
    MAX_VOICEOVER_CHARS,
)

LanguageCode = Literal[
    "en", "hi", "bn", "gu", "kn", "ml", "mr", "od", "pa", "ta", "te", "mai"
]
Tone = Literal["friendly", "playful", "festive", "premium", "simple"]
SocialPlatform = Literal["instagram", "linkedin", "x", "tiktok"]
SocialInsightSource = Literal[
    "manual", "blocked_platform_fallback", "oauth", "provider"
]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class GenerateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_DESCRIPTION_CHARS)
    language: LanguageCode

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Description cannot be blank.")
        return cleaned


class AdCopy(BaseModel):
    instagram_caption: str = Field(min_length=1)
    whatsapp_message: str = Field(min_length=1)
    voiceover_script: str = Field(min_length=1)


class TranscriptResponse(BaseModel):
    transcript: str
    language_code: str | None = None


class VoiceoverRequest(BaseModel):
    script: str = Field(min_length=1, max_length=MAX_VOICEOVER_CHARS)
    language: LanguageCode

    @field_validator("script")
    @classmethod
    def script_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Voiceover script cannot be blank.")
        return cleaned


class ProjectSocialLinks(StrictModel):
    instagram: str = Field(default="", max_length=MAX_SOCIAL_LINK_CHARS)
    facebook: str = Field(default="", max_length=MAX_SOCIAL_LINK_CHARS)
    x: str = Field(default="", max_length=MAX_SOCIAL_LINK_CHARS)
    youtube: str = Field(default="", max_length=MAX_SOCIAL_LINK_CHARS)
    website: str = Field(default="", max_length=MAX_SOCIAL_LINK_CHARS)

    @field_validator("instagram", "facebook", "x", "youtube", "website")
    @classmethod
    def strip_links(cls, value: str) -> str:
        return value.strip()


class SocialInsight(StrictModel):
    platform: SocialPlatform
    handle: str = Field(
        default="", max_length=MAX_SOCIAL_INSIGHT_HANDLE_CHARS
    )
    profile_url: str = Field(
        default="", max_length=MAX_SOCIAL_INSIGHT_URL_CHARS
    )
    summary: str = Field(
        default="", max_length=MAX_SOCIAL_INSIGHT_SUMMARY_CHARS
    )
    source: SocialInsightSource = "manual"
    fetched_at: str = Field(default="", max_length=40)
    expires_at: str = Field(default="", max_length=40)

    @field_validator(
        "handle", "profile_url", "summary", "fetched_at", "expires_at"
    )
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class ProjectProfile(StrictModel):
    business_name: str = Field(
        min_length=1, max_length=MAX_BUSINESS_NAME_CHARS
    )
    products: str = Field(min_length=1, max_length=MAX_PRODUCTS_CHARS)
    prices: str = Field(default="", max_length=MAX_PRICES_CHARS)
    tone: Tone
    language: LanguageCode
    product_link: str = Field(default="", max_length=MAX_PRODUCT_LINK_CHARS)
    product_insights: str = Field(default="", max_length=MAX_PRODUCT_INSIGHTS_CHARS)
    social_links: ProjectSocialLinks = Field(default_factory=ProjectSocialLinks)
    social_insights: list[SocialInsight] = Field(
        default_factory=list, max_length=4
    )

    @field_validator("business_name", "products")
    @classmethod
    def required_text_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be blank.")
        return cleaned

    @field_validator("prices", "product_link", "product_insights")
    @classmethod
    def strip_optional_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("social_insights")
    @classmethod
    def clean_social_insights(
        cls, value: list[SocialInsight]
    ) -> list[SocialInsight]:
        cleaned: list[SocialInsight] = []
        seen: set[str] = set()
        for item in value:
            if not (item.summary or item.handle or item.profile_url):
                continue
            if item.platform in seen:
                continue
            seen.add(item.platform)
            cleaned.append(item)
        return cleaned


class RecentAdIdea(StrictModel):
    title: str = Field(default="", max_length=MAX_IDEA_TITLE_CHARS)
    reason: str = Field(default="", max_length=MAX_IDEA_REASON_CHARS)

    @field_validator("title", "reason")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class RecentAdContent(StrictModel):
    instagram_caption: str = Field(default="", max_length=MAX_CONTENT_PIECE_CHARS)
    whatsapp_message: str = Field(default="", max_length=MAX_CONTENT_PIECE_CHARS)
    video_script: str = Field(default="", max_length=MAX_CONTENT_PIECE_CHARS)
    voiceover_script: str = Field(default="", max_length=MAX_CONTENT_PIECE_CHARS)

    @field_validator(
        "instagram_caption",
        "whatsapp_message",
        "video_script",
        "voiceover_script",
    )
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class RecentAd(StrictModel):
    occasion: str = Field(min_length=1, max_length=MAX_OCCASION_CHARS)
    idea: RecentAdIdea = Field(default_factory=RecentAdIdea)
    content: RecentAdContent = Field(default_factory=RecentAdContent)
    language: LanguageCode

    @field_validator("occasion")
    @classmethod
    def occasion_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Occasion cannot be blank.")
        return cleaned


class AdIdea(StrictModel):
    title: str = Field(min_length=1, max_length=MAX_IDEA_TITLE_CHARS)
    reason: str = Field(min_length=1, max_length=MAX_IDEA_REASON_CHARS)

    @field_validator("title", "reason")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class AdContextRequest(StrictModel):
    occasion: str = Field(min_length=1, max_length=MAX_OCCASION_CHARS)
    profile: ProjectProfile
    recent_ads: list[RecentAd] = Field(
        default_factory=list, max_length=MAX_PROMPT_HISTORY
    )

    @field_validator("occasion")
    @classmethod
    def occasion_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Occasion cannot be blank.")
        return cleaned


class IdeasRequest(AdContextRequest):
    use_idea_notes: bool = False


class ContentRequest(AdContextRequest):
    idea: AdIdea


class AdRevisionRequest(StrictModel):
    profile: ProjectProfile
    current_ad: RecentAd
    recent_ads: list[RecentAd] = Field(
        default_factory=list, max_length=MAX_REVISION_STYLE_ADS
    )
    change_request: str = Field(
        min_length=1, max_length=MAX_CHANGE_REQUEST_CHARS
    )

    @field_validator("change_request")
    @classmethod
    def change_request_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Describe the change you want first.")
        return cleaned


class IdeasResponse(StrictModel):
    different_project: bool = False
    ideas: list[AdIdea]


class VideoScene(StrictModel):
    kicker: str = Field(min_length=1, max_length=40)
    text: str = Field(min_length=1, max_length=180)


class CreativeDirection(StrictModel):
    headline: str = Field(min_length=1, max_length=120)
    subheadline: str = Field(default="", max_length=240)
    cta: str = Field(default="", max_length=100)
    palette: Literal["cobalt", "mint", "amber", "rose", "forest"] = "cobalt"
    poster_layout: Literal["poster", "frame", "split"] = "poster"
    video_scenes: list[VideoScene] = Field(min_length=3, max_length=4)


class GeneratedAdContent(StrictModel):
    instagram_caption: str = Field(
        min_length=1, max_length=MAX_CONTENT_PIECE_CHARS
    )
    whatsapp_message: str = Field(
        min_length=1, max_length=MAX_CONTENT_PIECE_CHARS
    )
    video_script: str = Field(min_length=1, max_length=MAX_CONTENT_PIECE_CHARS)
    voiceover_script: str = Field(
        min_length=1, max_length=MAX_CONTENT_PIECE_CHARS
    )
    creative_direction: CreativeDirection | None = None

class LinkPreviewRequest(StrictModel):
    url: str = Field(min_length=1, max_length=500)


class LinkPreviewResponse(StrictModel):
    url: str = Field(default="", max_length=500)
    title: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=500)
    site_name: str = Field(default="", max_length=120)
    image_url: str = Field(default="", max_length=500)


class SocialPreviewRequest(StrictModel):
    platform: SocialPlatform
    url: str = Field(default="", max_length=500)
    manual_text: str = Field(
        default="", max_length=MAX_SOCIAL_INSIGHT_SUMMARY_CHARS
    )

    @field_validator("url", "manual_text")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class SocialPreviewResponse(StrictModel):
    platform: SocialPlatform
    status: Literal["manual", "manual_required"]
    blocked: bool = False
    fallback_used: bool = False
    cache: Literal["hit", "miss"] = "miss"
    message: str = Field(default="", max_length=500)
    insight: SocialInsight | None = None
    fetched_at: str = Field(default="", max_length=40)
    expires_at: str = Field(default="", max_length=40)
    ttl_seconds: int = 0
    cache_ttl_seconds: int = 0


class CanvaPosterSpec(StrictModel):
    title: str = Field(default="AutoAd poster", max_length=120)
    layout: Literal["poster", "frame", "split"] = "poster"
    palette: Literal["cobalt", "mint", "amber", "rose", "forest"] = "cobalt"
    language: LanguageCode = "en"
    business_name: str = Field(default="", max_length=80)
    occasion: str = Field(default="", max_length=120)
    headline: str = Field(default="", max_length=160)
    subheadline: str = Field(default="", max_length=240)
    cta: str = Field(default="", max_length=120)

    @field_validator(
        "title",
        "business_name",
        "occasion",
        "headline",
        "subheadline",
        "cta",
    )
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class CanvaVideoSpec(StrictModel):
    title: str = Field(default="AutoAd video", max_length=120)
    fields: dict[str, str] = Field(default_factory=dict)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        return value.strip() or "AutoAd video"

    @field_validator("fields")
    @classmethod
    def clean_fields(
        cls, value: dict[str, str]
    ) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for key, item in list(value.items())[:20]:
            if not isinstance(key, str) or not isinstance(item, str):
                continue
            clean_key = key.strip()[:80]
            clean_value = item.strip()[:500]
            if clean_key and clean_value:
                cleaned[clean_key] = clean_value
        return cleaned


class CanvaStatusResponse(StrictModel):
    configured: bool = False
    connected: bool = False
    expired: bool = False
    scopes: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)
    video_template_configured: bool = False
    message: str = Field(default="", max_length=300)


class CanvaOAuthStartRequest(StrictModel):
    return_to: str = Field(default="", max_length=500)


class CanvaOAuthStartResponse(StrictModel):
    authorize_url: str = Field(max_length=2000)
    start_url: str = Field(default="", max_length=2000)


class CanvaDesignResponse(StrictModel):
    method: Literal["layered_pptx", "png", "video_template", "video_asset_fallback"]
    design_id: str = Field(default="", max_length=160)
    title: str = Field(default="", max_length=255)
    edit_url: str = Field(default="", max_length=2000)
    view_url: str = Field(default="", max_length=2000)
    asset_id: str = Field(default="", max_length=160)
    fallback: bool = False
    message: str = Field(default="", max_length=500)


class AiPosterRequest(StrictModel):
    business_name: str = Field(min_length=1, max_length=80)
    products: str = Field(default="", max_length=1200)
    prices: str = Field(default="", max_length=500)
    tone: Tone = "friendly"
    language: LanguageCode = "en"
    occasion: str = Field(default="", max_length=500)
    headline: str = Field(min_length=1, max_length=160)
    subheadline: str = Field(default="", max_length=240)
    cta: str = Field(default="", max_length=120)
    palette: Literal["cobalt", "mint", "amber", "rose", "forest"] = "cobalt"
    poster_layout: Literal["poster", "frame", "split"] = "poster"
    product_link: str = Field(default="", max_length=500)
    product_insights: str = Field(default="", max_length=2000)
    social_context: str = Field(default="", max_length=1200)
    logo_data_url: str = Field(default="", max_length=MAX_LOGO_DATA_URL_CHARS)
    project_id: str = Field(default="", max_length=120)
    ad_id: str = Field(default="", max_length=120)
    route: str = Field(default="", max_length=120)
    idempotency_key: str = Field(default="", max_length=120)

    @field_validator(
        "business_name",
        "products",
        "prices",
        "occasion",
        "headline",
        "subheadline",
        "cta",
        "product_link",
        "product_insights",
        "social_context",
        "logo_data_url",
        "project_id",
        "ad_id",
        "route",
        "idempotency_key",
    )
    @classmethod
    def strip_fields(cls, value: str) -> str:
        return value.strip()


class AiPosterResponse(StrictModel):
    ok: bool = True
    status: Literal["completed", "failed"] = "completed"
    image_base64: str = ""
    mime_type: str = "image/png"
    prompt: str = ""
    route: str = ""
    call_id: str = ""
    cost_micro: int = 0
    media_path: str = ""
    storage: str = "inline"
    message: str = ""


class WorkspaceResponse(StrictModel):
    workspace_id: str
    store: dict = Field(default_factory=dict)
    persisted: bool = False
    message: str = ""


class WorkspaceSaveRequest(StrictModel):
    store: dict = Field(default_factory=dict)


class AiStatusResponse(StrictModel):
    treg_configured: bool = False
    image_configured: bool = False
    image_provider: str = "none"
    supabase_configured: bool = False
    database_configured: bool = False
    image_model: str = ""
    image_retry_model: str = ""
    image_retry_alt_model: str = ""
    image_max_cost_usd: str = ""
    image_retry_max_cost_usd: str = ""
    image_retry_alt_max_cost_usd: str = ""
    media_bucket: str = ""
    message: str = ""


class LinkContextRequest(StrictModel):
    url: str = Field(min_length=1, max_length=500)

    @field_validator("url")
    @classmethod
    def strip_url(cls, value: str) -> str:
        return value.strip()


class LinkContextResponse(StrictModel):
    url: str = ""
    title: str = ""
    description: str = ""
    context_text: str = ""
    call_id: str = ""
    cost_micro: int = 0
    source: str = "treg"
    message: str = ""
