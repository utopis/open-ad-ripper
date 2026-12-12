"""SQLAlchemy ORM models for Open Ad Ripper."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class BrandProfile(Base):
    __tablename__ = "brand_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="DTC Ecommerce")
    product: Mapped[str] = mapped_column(String(200), nullable=False)
    audience: Mapped[str] = mapped_column(Text, nullable=False)
    usps: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    offer: Mapped[str] = mapped_column(String(240), nullable=False)
    tone: Mapped[str] = mapped_column(String(160), nullable=False)
    banned_claims: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    cta_default: Mapped[str] = mapped_column(String(180), nullable=False, default="Shop the collection today")
    website_url: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    scripts: Mapped[list["Script"]] = relationship(back_populates="brand_profile", cascade="all, delete-orphan")


class Rip(Base):
    __tablename__ = "rips"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    source_url: Mapped[str] = mapped_column(String(600), nullable=False)
    source_platform: Mapped[str] = mapped_column(String(60), nullable=False, default="Meta Ad Library")
    brand_category: Mapped[str] = mapped_column(String(80), nullable=False, default="Waterproof Jewelry")
    advertiser_name: Mapped[str] = mapped_column(String(140), nullable=False, default="Reference Ad")
    hook_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    hook_score: Mapped[int] = mapped_column(Integer, nullable=False, default=85)
    duration_sec: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    aspect_ratio: Mapped[str] = mapped_column(String(16), nullable=False, default="9:16")
    width: Mapped[int] = mapped_column(Integer, nullable=False, default=1080)
    height: Mapped[int] = mapped_column(Integer, nullable=False, default=1920)
    fps: Mapped[float] = mapped_column(Float, nullable=False, default=30.0)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="completed")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    video_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    thumbnail_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    transcript_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    transcript_engine: Mapped[str] = mapped_column(String(64), nullable=False, default="fallback")
    llm_engine: Mapped[str] = mapped_column(String(64), nullable=False, default="rule-based-fallback")
    days_active: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    est_spend_tier: Mapped[str] = mapped_column(String(40), nullable=False, default="$50K+/mo")
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    scenes: Mapped[list["Scene"]] = relationship(
        back_populates="rip", cascade="all, delete-orphan", order_by="Scene.scene_index"
    )
    words: Mapped[list["Word"]] = relationship(
        back_populates="rip", cascade="all, delete-orphan", order_by="Word.word_index"
    )
    beats: Mapped[list["Beat"]] = relationship(
        back_populates="rip", cascade="all, delete-orphan", order_by="Beat.beat_index"
    )
    scripts: Mapped[list["Script"]] = relationship(
        back_populates="rip", cascade="all, delete-orphan", order_by="Script.created_at.desc()"
    )


class Scene(Base):
    __tablename__ = "scenes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rip_id: Mapped[int] = mapped_column(ForeignKey("rips.id", ondelete="CASCADE"), nullable=False, index=True)
    scene_index: Mapped[int] = mapped_column(Integer, nullable=False)
    start_sec: Mapped[float] = mapped_column(Float, nullable=False)
    end_sec: Mapped[float] = mapped_column(Float, nullable=False)
    duration_sec: Mapped[float] = mapped_column(Float, nullable=False)
    thumbnail_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    visual_summary: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    dominant_color: Mapped[str] = mapped_column(String(24), nullable=False, default="#27272a")

    rip: Mapped["Rip"] = relationship(back_populates="scenes")


class Word(Base):
    __tablename__ = "words"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rip_id: Mapped[int] = mapped_column(ForeignKey("rips.id", ondelete="CASCADE"), nullable=False, index=True)
    word_index: Mapped[int] = mapped_column(Integer, nullable=False)
    text: Mapped[str] = mapped_column(String(80), nullable=False)
    start_sec: Mapped[float] = mapped_column(Float, nullable=False)
    end_sec: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.95)

    rip: Mapped["Rip"] = relationship(back_populates="words")


class Beat(Base):
    __tablename__ = "beats"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rip_id: Mapped[int] = mapped_column(ForeignKey("rips.id", ondelete="CASCADE"), nullable=False, index=True)
    beat_index: Mapped[int] = mapped_column(Integer, nullable=False)
    beat_type: Mapped[str] = mapped_column(String(32), nullable=False)  # hook | problem | proof | offer | cta
    start_sec: Mapped[float] = mapped_column(Float, nullable=False)
    end_sec: Mapped[float] = mapped_column(Float, nullable=False)
    duration_sec: Mapped[float] = mapped_column(Float, nullable=False)
    spoken_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    on_screen_text: Mapped[str] = mapped_column(String(260), nullable=False, default="")
    visual_direction: Mapped[str] = mapped_column(Text, nullable=False, default="")
    pacing_notes: Mapped[str] = mapped_column(String(220), nullable=False, default="")

    rip: Mapped["Rip"] = relationship(back_populates="beats")


class Script(Base):
    __tablename__ = "scripts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    rip_id: Mapped[int] = mapped_column(ForeignKey("rips.id", ondelete="CASCADE"), nullable=False, index=True)
    brand_profile_id: Mapped[int] = mapped_column(
        ForeignKey("brand_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    angle: Mapped[str] = mapped_column(String(160), nullable=False, default="Problem-Agitate-Proof")
    tone: Mapped[str] = mapped_column(String(140), nullable=False, default="Direct, high-conviction UGC")
    total_duration_sec: Mapped[float] = mapped_column(Float, nullable=False, default=15.0)
    llm_engine: Mapped[str] = mapped_column(String(64), nullable=False, default="rule-based-fallback")
    beats_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    full_voiceover: Mapped[str] = mapped_column(Text, nullable=False, default="")
    hook_variant: Mapped[str] = mapped_column(String(280), nullable=False, default="")
    compliance_notes: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        default="Original copywritten script inspired by structural pacing only. Zero competitor assets or verbatim lines.",
    )
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    rip: Mapped["Rip"] = relationship(back_populates="scripts")
    brand_profile: Mapped["BrandProfile"] = relationship(back_populates="scripts")
    shot_list: Mapped[list["ShotListItem"]] = relationship(
        back_populates="script", cascade="all, delete-orphan", order_by="ShotListItem.shot_index"
    )
    render_jobs: Mapped[list["RenderJob"]] = relationship(
        back_populates="script", cascade="all, delete-orphan", order_by="RenderJob.created_at.desc()"
    )


class ShotListItem(Base):
    __tablename__ = "shot_lists"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    script_id: Mapped[int] = mapped_column(ForeignKey("scripts.id", ondelete="CASCADE"), nullable=False, index=True)
    shot_index: Mapped[int] = mapped_column(Integer, nullable=False)
    beat_type: Mapped[str] = mapped_column(String(32), nullable=False)
    start_sec: Mapped[float] = mapped_column(Float, nullable=False)
    end_sec: Mapped[float] = mapped_column(Float, nullable=False)
    duration_sec: Mapped[float] = mapped_column(Float, nullable=False)
    shot_type: Mapped[str] = mapped_column(String(80), nullable=False, default="Macro B-Roll")
    visual_action: Mapped[str] = mapped_column(Text, nullable=False)
    on_screen_text: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    audio_vo: Mapped[str] = mapped_column(Text, nullable=False, default="")
    seedance_prompt: Mapped[str] = mapped_column(Text, nullable=False, default="")
    broll_notes: Mapped[str] = mapped_column(String(260), nullable=False, default="")

    script: Mapped["Script"] = relationship(back_populates="shot_list")


class RenderJob(Base):
    __tablename__ = "render_jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    script_id: Mapped[int] = mapped_column(ForeignKey("scripts.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="queued")
    progress_pct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    stage: Mapped[str] = mapped_column(String(120), nullable=False, default="Queued for assembly")
    caption_style: Mapped[str] = mapped_column(String(64), nullable=False, default="high-contrast-gold")
    aspect_ratios: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=lambda: ["9:16"])
    remove_silence: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    silence_removed_sec: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    silence_engine: Mapped[str] = mapped_column(String(64), nullable=False, default="ffmpeg-silencedetect")
    input_clips: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    output_files: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    script: Mapped["Script"] = relationship(back_populates="render_jobs")
