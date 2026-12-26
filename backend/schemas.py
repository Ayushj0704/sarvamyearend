"""Request and response models for the AutoAd API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .config import MAX_DESCRIPTION_CHARS, MAX_VOICEOVER_CHARS

LanguageCode = Literal["en", "hi"]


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
