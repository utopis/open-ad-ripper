"""Pydantic request and response schemas for the Open Ad Ripper API."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.presets import ASPECT_RATIO_PRESETS, CAPTION_STYLES


def _strip_required(v: str, field_name: str) -> str:
    cleaned = v.strip()
    if not cleaned:
        raise ValueError(f"{field_name} cannot be blank")
    return cleaned


def _validate_website_url(v: str) -> str:
    cleaned = v.strip()
    if not cleaned:
        return ""
    low = cleaned.lower()
    if low.startswith("javascript:") or low.startswith("data:"):
        raise ValueError("website_url must be a valid http(s) URL")
    if not (low.startswith("http://") or low.startswith("https://")):
        return f"https://{cleaned}"
    return cleaned


class BrandProfileCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=140)
    category: str = Field(default="DTC Ecommerce", max_length=80)
    product: str = Field(..., min_length=1, max_length=200)
    audience: str = Field(..., min_length=1)
    usps: list[str] = Field(default_factory=list)
    offer: str = Field(..., min_length=1, max_length=240)
    tone: str = Field(default="Direct, authentic founder UGC", max_length=160)
    banned_claims: list[str] = Field(default_factory=list)
    cta_default: str = Field(default="Shop the collection today", max_length=180)
    website_url: str = Field(default="", max_length=255)

    @field_validator("name", "product", "audience", "offer")
    @classmethod
    def _non_blank_required(cls, v: str, info) -> str:
        return _strip_required(v, info.field_name)

    @field_validator("category", "tone", "cta_default")
    @classmethod
    def _strip_optional_text(cls, v: str) -> str:
        return v.strip()

    @field_validator("website_url")
    @classmethod
    def _check_website_url(cls, v: str) -> str:
        return _validate_website_url(v)

    @field_validator("usps", "banned_claims")
    @classmethod
    def _clean_string_list(cls, v: list[str]) -> list[str]:
        return [item.strip() for item in v if isinstance(item, str) and item.strip()]


class BrandProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    category: str | None = Field(default=None, max_length=80)
    product: str | None = Field(default=None, min_length=1, max_length=200)
    audience: str | None = Field(default=None, min_length=1)
    usps: list[str] | None = None
    offer: str | None = Field(default=None, min_length=1, max_length=240)
    tone: str | None = Field(default=None, max_length=160)
    banned_claims: list[str] | None = None
    cta_default: str | None = Field(default=None, max_length=180)
    website_url: str | None = Field(default=None, max_length=255)

    @field_validator("name", "product", "audience", "offer")
    @classmethod
    def _non_blank_if_provided(cls, v: str | None, info) -> str | None:
        if v is None:
            return None
        return _strip_required(v, info.field_name)

    @field_validator("category", "tone", "cta_default")
    @classmethod
    def _strip_if_provided(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None

    @field_validator("website_url")
    @classmethod
    def _check_website_url_opt(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _validate_website_url(v)

    @field_validator("usps", "banned_claims")
    @classmethod
    def _clean_list_opt(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return [item.strip() for item in v if isinstance(item, str) and item.strip()]


class BrandProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    category: str
    product: str
    audience: str
    usps: list[str]
    offer: str
    tone: str
    banned_claims: list[str]
    cta_default: str
    website_url: str
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class RipRequest(BaseModel):
    url: str = Field(..., min_length=3, max_length=600)
    title: str | None = Field(default=None, max_length=220)
    brand_category: str | None = Field(default=None, max_length=80)
    advertiser_name: str | None = Field(default=None, max_length=140)
    use_demo_synthetic: bool = False

    @field_validator("url")
    @classmethod
    def _validate_url(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("url must be at least 3 non-whitespace characters")
        low = cleaned.lower()
        allowed_schemes = ("http://", "https://", "demo://", "file://")
        if "://" in cleaned and not low.startswith(allowed_schemes):
            raise ValueError("url scheme must be http://, https://, demo://, or file://")
        return cleaned

    @field_validator("title", "brand_category", "advertiser_name")
    @classmethod
    def _clean_optional_fields(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class SceneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    scene_index: int
    start_sec: float
    end_sec: float
    duration_sec: float
    thumbnail_path: str | None
    thumbnail_url: str | None = None
    visual_summary: str
    dominant_color: str


class WordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    word_index: int
    text: str
    start_sec: float
    end_sec: float
    confidence: float


class BeatOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    beat_index: int
    beat_type: str
    start_sec: float
    end_sec: float
    duration_sec: float
    spoken_text: str
    on_screen_text: str
    visual_direction: str
    pacing_notes: str


class RipSummaryOut(BaseModel):
    id: int
    title: str
    source_url: str
    source_platform: str
    brand_category: str
    advertiser_name: str
    hook_text: str
    hook_score: int
    duration_sec: float
    aspect_ratio: str
    width: int
    height: int
    fps: float
    status: str
    error_message: str | None
    video_url: str | None
    thumbnail_url: str | None
    transcript_engine: str
    llm_engine: str
    days_active: int
    est_spend_tier: str
    scene_count: int
    beat_count: int
    script_count: int
    beats_preview: list[dict[str, Any]]
    scene_thumbnails: list[str]
    is_demo: bool
    created_at: datetime


class RipDetailOut(RipSummaryOut):
    transcript_text: str
    scenes: list[SceneOut]
    words: list[WordOut]
    beats: list[BeatOut]
    scripts: list["ScriptSummaryOut"]


class TransmuteRequest(BaseModel):
    rip_id: int = Field(..., gt=0)
    brand_profile_id: int = Field(..., gt=0)
    angle: str | None = Field(default=None, max_length=160)
    tone_override: str | None = Field(default=None, max_length=140)


class ShotListItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shot_index: int
    beat_type: str
    start_sec: float
    end_sec: float
    duration_sec: float
    shot_type: str
    visual_action: str
    on_screen_text: str
    audio_vo: str
    seedance_prompt: str
    broll_notes: str


class ScriptSummaryOut(BaseModel):
    id: int
    rip_id: int
    rip_title: str | None = None
    brand_profile_id: int
    brand_profile_name: str | None = None
    title: str
    angle: str
    tone: str
    total_duration_sec: float
    llm_engine: str
    hook_variant: str
    compliance_notes: str
    is_demo: bool
    created_at: datetime
    shot_count: int = 0
    render_count: int = 0


class ScriptDetailOut(ScriptSummaryOut):
    beats_json: list[dict[str, Any]]
    full_voiceover: str
    shot_list: list[ShotListItemOut]
    original_beats: list[BeatOut] = Field(default_factory=list)


class AssembleRequest(BaseModel):
    script_id: int = Field(..., gt=0)
    clip_paths: list[str] = Field(default_factory=list)
    use_demo: bool = True
    caption_style: str = "high-contrast-gold"
    aspect_ratios: list[str] = Field(default_factory=lambda: ["9:16"])
    remove_silence: bool = True
    sync_render: bool = False

    @field_validator("caption_style")
    @classmethod
    def _validate_caption_style(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned not in CAPTION_STYLES:
            valid = ", ".join(sorted(CAPTION_STYLES.keys()))
            raise ValueError(f"Unsupported caption_style '{cleaned}'. Valid options: {valid}")
        return cleaned

    @field_validator("aspect_ratios")
    @classmethod
    def _validate_aspect_ratios(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("aspect_ratios must include at least one ratio (9:16, 4:5, or 1:1)")
        deduped: list[str] = []
        for ratio in v:
            r = ratio.strip()
            if r not in ASPECT_RATIO_PRESETS:
                valid = ", ".join(ASPECT_RATIO_PRESETS.keys())
                raise ValueError(f"Unsupported aspect_ratio '{r}'. Valid options: {valid}")
            if r not in deduped:
                deduped.append(r)
        return deduped


class RenderJobOut(BaseModel):
    id: int
    script_id: int
    script_title: str | None = None
    brand_profile_name: str | None = None
    status: str
    progress_pct: int
    stage: str
    caption_style: str
    aspect_ratios: list[str]
    remove_silence: bool
    silence_removed_sec: float
    silence_engine: str
    input_clips: list[str]
    output_files: list[dict[str, Any]]
    error_message: str | None
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None


class SettingsUpdateRequest(BaseModel):
    updates: dict[str, str]
