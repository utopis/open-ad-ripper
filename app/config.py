"""Configuration management, .env read/write with secret masking, and integration checks."""

from __future__ import annotations

import importlib.util
import os
import shutil
from pathlib import Path
from typing import Any

from dotenv import dotenv_values, set_key
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT_DIR / ".env"
ENV_EXAMPLE_FILE = ROOT_DIR / ".env.example"

SECRET_KEYS = {
    "ANTHROPIC_API_KEY",
    "GEMINI_API_KEY",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "SWIPE_FILE_API_KEY",
}

EDITABLE_ENV_KEYS = [
    "APP_MODE",
    "DATABASE_URL",
    "OLLAMA_ENABLED",
    "OLLAMA_HOST",
    "OLLAMA_MODEL",
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_MODEL",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "WHISPER_MODEL",
    "WHISPER_DEVICE",
    "WHISPER_COMPUTE_TYPE",
    "SILENCE_THRESHOLD_DB",
    "SILENCE_MIN_DURATION",
    "R2_ENDPOINT",
    "R2_BUCKET",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_PUBLIC_URL",
    "SWIPE_FILE_API_URL",
    "SWIPE_FILE_API_KEY",
]


class Settings(BaseModel):
    port: int = 8105
    host: str = "0.0.0.0"
    app_mode: str = "auto"  # "auto" | "demo" | "live"
    database_url: str = "sqlite:///./data/ad_ripper.db"
    media_dir: str = "./data/media"

    # Local LLM (Ollama)
    ollama_enabled: bool = False
    ollama_host: str = "http://localhost:11434"
    ollama_model: str = "llama3.1:8b"

    # Cloud LLMs (optional)
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Transcription
    whisper_model: str = "small"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"

    # Video / Auto-editor
    ffmpeg_bin: str = "ffmpeg"
    auto_editor_bin: str = "auto-editor"
    silence_threshold_db: float = -32.0
    silence_min_duration: float = 0.45

    # Cloudflare R2 / S3 storage
    r2_endpoint: str = ""
    r2_bucket: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_public_url: str = ""

    # Open Ad Spy / Swipe File link-back
    swipe_file_api_url: str = ""
    swipe_file_api_key: str = ""

    @property
    def media_path(self) -> Path:
        p = Path(self.media_dir)
        if not p.is_absolute():
            p = (ROOT_DIR / p).resolve()
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def has_live_llm(self) -> bool:
        return bool(
            self.anthropic_api_key.strip()
            or self.gemini_api_key.strip()
            or self.ollama_enabled
        )

    @property
    def has_r2_storage(self) -> bool:
        return bool(
            self.r2_endpoint.strip()
            and self.r2_bucket.strip()
            and self.r2_access_key_id.strip()
            and self.r2_secret_access_key.strip()
        )

    @property
    def effective_mode(self) -> str:
        mode = self.app_mode.strip().lower()
        if mode == "demo":
            return "demo"
        if mode == "live":
            return "live"
        return "live" if self.has_live_llm else "demo"


def _read_env_merged() -> dict[str, str]:
    merged: dict[str, str] = {}
    if ENV_FILE.exists():
        for k, v in dotenv_values(ENV_FILE).items():
            if v is not None:
                merged[k] = v
    # Process environment overrides .env
    for k, v in os.environ.items():
        merged[k] = v
    return merged


def _as_bool(val: str | None, default: bool = False) -> bool:
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


def _as_int(val: str | None, default: int) -> int:
    if val is None or not str(val).strip():
        return default
    try:
        return int(str(val).strip())
    except ValueError:
        return default


def _as_float(val: str | None, default: float) -> float:
    if val is None or not str(val).strip():
        return default
    try:
        return float(str(val).strip())
    except ValueError:
        return default


def load_settings() -> Settings:
    env = _read_env_merged()
    return Settings(
        port=_as_int(env.get("PORT"), 8105),
        host=env.get("HOST") or "0.0.0.0",
        app_mode=env.get("APP_MODE") or "auto",
        database_url=env.get("DATABASE_URL") or "sqlite:///./data/ad_ripper.db",
        media_dir=env.get("MEDIA_DIR") or "./data/media",
        ollama_enabled=_as_bool(env.get("OLLAMA_ENABLED"), False),
        ollama_host=env.get("OLLAMA_HOST") or "http://localhost:11434",
        ollama_model=env.get("OLLAMA_MODEL") or "llama3.1:8b",
        anthropic_api_key=env.get("ANTHROPIC_API_KEY") or "",
        anthropic_model=env.get("ANTHROPIC_MODEL") or "claude-3-5-sonnet-latest",
        gemini_api_key=env.get("GEMINI_API_KEY") or "",
        gemini_model=env.get("GEMINI_MODEL") or "gemini-2.5-flash",
        whisper_model=env.get("WHISPER_MODEL") or "small",
        whisper_device=env.get("WHISPER_DEVICE") or "cpu",
        whisper_compute_type=env.get("WHISPER_COMPUTE_TYPE") or "int8",
        ffmpeg_bin=env.get("FFMPEG_BIN") or "ffmpeg",
        auto_editor_bin=env.get("AUTO_EDITOR_BIN") or "auto-editor",
        silence_threshold_db=_as_float(env.get("SILENCE_THRESHOLD_DB"), -32.0),
        silence_min_duration=_as_float(env.get("SILENCE_MIN_DURATION"), 0.45),
        r2_endpoint=env.get("R2_ENDPOINT") or "",
        r2_bucket=env.get("R2_BUCKET") or "",
        r2_access_key_id=env.get("R2_ACCESS_KEY_ID") or "",
        r2_secret_access_key=env.get("R2_SECRET_ACCESS_KEY") or "",
        r2_public_url=env.get("R2_PUBLIC_URL") or "",
        swipe_file_api_url=env.get("SWIPE_FILE_API_URL") or "",
        swipe_file_api_key=env.get("SWIPE_FILE_API_KEY") or "",
    )


_settings: Settings = load_settings()


def get_settings() -> Settings:
    return _settings


def reload_settings() -> Settings:
    global _settings
    _settings = load_settings()
    return _settings


def mask_secret(value: str) -> str:
    val = (value or "").strip()
    if not val:
        return ""
    if len(val) <= 8:
        return "•" * len(val)
    return f"{val[:4]}{'•' * 8}{val[-4:]}"


def get_masked_env_values() -> dict[str, str]:
    env = _read_env_merged()
    result: dict[str, str] = {}
    for key in EDITABLE_ENV_KEYS:
        val = env.get(key, "")
        if key in SECRET_KEYS and val:
            result[key] = mask_secret(val)
        else:
            result[key] = val
    return result


def validate_env_updates(updates: dict[str, str]) -> dict[str, str]:
    """Validate editable .env updates before writing to disk or os.environ."""
    cleaned: dict[str, str] = {}
    url_keys = {"OLLAMA_HOST", "R2_ENDPOINT", "R2_PUBLIC_URL", "SWIPE_FILE_API_URL"}

    for key, raw_val in updates.items():
        if key not in EDITABLE_ENV_KEYS:
            continue
        if raw_val is None:
            continue
        val_str = str(raw_val)
        if "\n" in val_str or "\r" in val_str:
            raise ValueError(f"{key} must not contain newline characters")
        val = val_str.strip()
        if key in SECRET_KEYS and "•" in val:
            continue

        if key == "APP_MODE" and val:
            if val.lower() not in {"auto", "demo", "live"}:
                raise ValueError("APP_MODE must be one of: auto, demo, live")
            val = val.lower()
        elif key == "OLLAMA_ENABLED" and val:
            if val.lower() not in {"true", "false", "1", "0", "yes", "no", "on", "off"}:
                raise ValueError("OLLAMA_ENABLED must be true or false")
            val = "true" if val.lower() in {"true", "1", "yes", "on"} else "false"
        elif key == "SILENCE_THRESHOLD_DB" and val:
            try:
                num = float(val)
            except ValueError as exc:
                raise ValueError("SILENCE_THRESHOLD_DB must be a valid number (e.g. -32)") from exc
            if not (-90.0 <= num <= 0.0):
                raise ValueError("SILENCE_THRESHOLD_DB must be between -90 and 0 dB")
        elif key == "SILENCE_MIN_DURATION" and val:
            try:
                num = float(val)
            except ValueError as exc:
                raise ValueError("SILENCE_MIN_DURATION must be a valid number in seconds (e.g. 0.45)") from exc
            if not (0.05 <= num <= 10.0):
                raise ValueError("SILENCE_MIN_DURATION must be between 0.05 and 10.0 seconds")
        elif key == "DATABASE_URL" and val:
            if not (val.startswith("sqlite://") or val.startswith("postgresql://") or val.startswith("postgresql+psycopg://")):
                raise ValueError("DATABASE_URL must start with sqlite://, postgresql://, or postgresql+psycopg://")
        elif key in url_keys and val:
            if not (val.startswith("http://") or val.startswith("https://")):
                raise ValueError(f"{key} must start with http:// or https://")

        cleaned[key] = val
    return cleaned


def save_env_updates(updates: dict[str, str]) -> Settings:
    validated = validate_env_updates(updates)
    if not ENV_FILE.exists():
        if ENV_EXAMPLE_FILE.exists():
            ENV_FILE.write_text(ENV_EXAMPLE_FILE.read_text(encoding="utf-8"), encoding="utf-8")
        else:
            ENV_FILE.write_text("", encoding="utf-8")

    for key, val in validated.items():
        set_key(str(ENV_FILE), key, val, quote_mode="never")
        os.environ[key] = val

    return reload_settings()


def _pkg_installed(module_name: str) -> bool:
    return importlib.util.find_spec(module_name) is not None


def get_integrations_status(settings: Settings | None = None) -> list[dict[str, Any]]:
    s = settings or get_settings()
    has_ytdlp = _pkg_installed("yt_dlp")
    has_scenedetect = _pkg_installed("scenedetect")
    has_moviepy = _pkg_installed("moviepy")
    has_whisperx = _pkg_installed("whisperx")
    has_faster_whisper = _pkg_installed("faster_whisper")
    has_ffmpeg = shutil.which(s.ffmpeg_bin) is not None
    has_auto_editor = shutil.which(s.auto_editor_bin) is not None
    has_boto3 = _pkg_installed("boto3")

    whisper_status = (
        "configured"
        if has_whisperx
        else ("fallback" if has_faster_whisper else "fallback")
    )
    whisper_detail = (
        f"whisperX installed ({s.whisper_model} / {s.whisper_device})"
        if has_whisperx
        else (
            f"faster-whisper installed ({s.whisper_model})"
            if has_faster_whisper
            else "Using deterministic transcript fallback — install optional extra `uv pip install -e '.[full]'` for whisperX"
        )
    )

    llm_active = []
    if s.anthropic_api_key:
        llm_active.append(f"Anthropic ({s.anthropic_model})")
    if s.gemini_api_key:
        llm_active.append(f"Gemini ({s.gemini_model})")
    if s.ollama_enabled:
        llm_active.append(f"Ollama ({s.ollama_model} @ {s.ollama_host})")

    return [
        {
            "id": "yt-dlp",
            "name": "yt-dlp Downloader",
            "repo": "https://github.com/yt-dlp/yt-dlp",
            "license": "Unlicense (Public Domain)",
            "status": "configured" if has_ytdlp else "missing",
            "active_engine": "yt_dlp.YoutubeDL" if has_ytdlp else "unavailable",
            "detail": "Ready to download ad reference videos from TikTok, YouTube, Meta, Instagram, and direct MP4 URLs."
            if has_ytdlp
            else "Install yt-dlp via `uv sync`.",
            "how_to_configure": "Installed by default. No API key required.",
        },
        {
            "id": "pyscenedetect",
            "name": "PySceneDetect",
            "repo": "https://github.com/Breakthrough/PySceneDetect",
            "license": "BSD-3-Clause",
            "status": "configured" if has_scenedetect else "missing",
            "active_engine": "scenedetect ContentDetector" if has_scenedetect else "unavailable",
            "detail": "Real cut detection & scene thumbnail extraction active."
            if has_scenedetect
            else "Install scenedetect[opencv-headless].",
            "how_to_configure": "Installed by default. No API key required.",
        },
        {
            "id": "whisperx",
            "name": "whisperX / faster-whisper",
            "repo": "https://github.com/m-bain/whisperX",
            "license": "BSD-2-Clause",
            "status": whisper_status,
            "active_engine": "whisperX" if has_whisperx else ("faster-whisper" if has_faster_whisper else "deterministic-fallback"),
            "detail": whisper_detail,
            "how_to_configure": "Run `uv pip install -e '.[full]'` for word-level whisperX timestamps (requires torch).",
        },
        {
            "id": "ollama",
            "name": "Ollama Local LLM",
            "repo": "https://github.com/ollama/ollama",
            "license": "MIT",
            "status": "configured" if s.ollama_enabled else "fallback",
            "active_engine": f"ollama/{s.ollama_model}" if s.ollama_enabled else "rule-based-fallback",
            "detail": f"Connected target {s.ollama_host} ({s.ollama_model})"
            if s.ollama_enabled
            else "Disabled (using rule-based DTC copywriter fallback). Enable OLLAMA_ENABLED=true when Ollama is running.",
            "how_to_configure": "Install from https://ollama.com, run `ollama pull llama3.1:8b`, and toggle OLLAMA_ENABLED=true.",
        },
        {
            "id": "cloud-llm",
            "name": "Anthropic / Gemini LLM",
            "repo": "https://docs.anthropic.com",
            "license": "API Key (Optional)",
            "status": "configured" if (s.anthropic_api_key or s.gemini_api_key) else "optional",
            "active_engine": ", ".join(llm_active) if llm_active else "rule-based-fallback",
            "detail": f"Active: {', '.join(llm_active)}"
            if llm_active
            else "Optional cloud upgrade for beat breakdowns, brand transmutation, and Seedance prompts.",
            "how_to_configure": "Get an Anthropic key at console.anthropic.com or a Gemini key at aistudio.google.com.",
        },
        {
            "id": "auto-editor",
            "name": "auto-editor / FFmpeg Silence Cutter",
            "repo": "https://github.com/WyattBlue/auto-editor",
            "license": "Unlicense (Public Domain)",
            "status": "configured" if (has_auto_editor or has_ffmpeg) else "missing",
            "active_engine": "auto-editor CLI" if has_auto_editor else ("ffmpeg-silencedetect" if has_ffmpeg else "unavailable"),
            "detail": "auto-editor CLI detected on PATH."
            if has_auto_editor
            else (
                "Using built-in FFmpeg silencedetect + jump-cut fallback (install `auto-editor` CLI for advanced motion cuts)."
                if has_ffmpeg
                else "Install ffmpeg or auto-editor."
            ),
            "how_to_configure": "Optional CLI upgrade: `uv pip install auto-editor`. Built-in FFmpeg fallback is active automatically.",
        },
        {
            "id": "moviepy",
            "name": "MoviePy v2 Assembler",
            "repo": "https://github.com/Zulko/moviepy",
            "license": "MIT",
            "status": "configured" if (has_moviepy and has_ffmpeg) else "missing",
            "active_engine": "moviepy v2 + Pillow captions" if has_moviepy else "unavailable",
            "detail": "Programmatic clip assembly, word-highlighted captions, safe zones, and 9:16 / 4:5 / 1:1 export ready."
            if has_moviepy
            else "Install moviepy via `uv sync`.",
            "how_to_configure": "Installed by default with ffmpeg. No API key required.",
        },
        {
            "id": "r2-storage",
            "name": "Cloudflare R2 / S3 Mirror",
            "repo": "https://developers.cloudflare.com/r2/",
            "license": "Optional Cloud Storage",
            "status": "configured" if (s.has_r2_storage and has_boto3) else "optional",
            "active_engine": f"R2 ({s.r2_bucket})" if (s.has_r2_storage and has_boto3) else "local-filesystem",
            "detail": f"Mirroring outputs to bucket {s.r2_bucket}."
            if (s.has_r2_storage and has_boto3)
            else "Saving media locally under ./data/media. Set R2_* keys + install boto3 (`uv pip install -e '.[storage]'`) to mirror to R2.",
            "how_to_configure": "Create an R2 bucket & API token in Cloudflare Dashboard -> R2 -> Manage R2 API Tokens.",
        },
        {
            "id": "swipe-file",
            "name": "Open Ad Spy Swipe File Link",
            "repo": "https://github.com/utopis/open-ad-spy",
            "license": "MIT",
            "status": "configured" if s.swipe_file_api_url else "optional",
            "active_engine": s.swipe_file_api_url if s.swipe_file_api_url else "standalone",
            "detail": f"Linked to {s.swipe_file_api_url}."
            if s.swipe_file_api_url
            else "Standalone mode. Set SWIPE_FILE_API_URL to sync rip breakdowns back to Open Ad Spy.",
            "how_to_configure": "Point SWIPE_FILE_API_URL to your local Open Ad Spy URL (e.g. http://localhost:8765).",
        },
    ]
