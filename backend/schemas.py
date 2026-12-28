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
    MAX_OCCASION_CHARS,
    MAX_PRICES_CHARS,
    MAX_PRODUCT_INSIGHTS_CHARS,
    MAX_PRODUCT_LINK_CHARS,
    MAX_PRODUCTS_CHARS,
    MAX_SOCIAL_LINK_CHARS,
    MAX_PROMPT_HISTORY,
    MAX_REVISION_STYLE_ADS,
    MAX_VOICEOVER_CHARS,
)

LanguageCode = Literal[
    "en", "hi", "bn", "gu", "kn", "ml", "mr", "od", "pa", "ta", "te", "mai"
]
Tone = Literal["friendly", "playful", "festive", "premium", "simple"]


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
