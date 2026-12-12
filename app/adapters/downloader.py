"""Real yt-dlp downloader adapter for reference ad videos."""

from __future__ import annotations

import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


@dataclass
class DownloadResult:
    video_path: Path
    title: str
    platform: str
    advertiser: str
    duration_sec: float
    width: int
    height: int
    fps: float
    engine: str = "yt-dlp"


def infer_platform(url: str) -> str:
    low = url.lower()
    if "tiktok.com" in low:
        return "TikTok"
    if "facebook.com" in low or "fb.watch" in low or "meta.com" in low:
        return "Meta Ad Library"
    if "instagram.com" in low:
        return "Instagram Reels"
    if "youtube.com" in low or "youtu.be" in low:
        return "YouTube Shorts"
    if low.startswith("demo://"):
        return "Synthetic Demo"
    return "Direct Video URL"


ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"}


def download_video(url: str, output_dir: Path, slug: str) -> DownloadResult:
    """Download a reference video using real yt_dlp.YoutubeDL (or copy a local MP4 path)."""
    output_dir.mkdir(parents=True, exist_ok=True)
    parsed = urlparse(url)

    # Support local video file paths without network calls
    if parsed.scheme == "file" or (not parsed.scheme and Path(url).exists()):
        src = Path(parsed.path if parsed.scheme == "file" else url).resolve()
        if not src.is_file():
            raise ValueError(f"Local video file not found: {src}")
        if src.suffix.lower() not in ALLOWED_VIDEO_EXTENSIONS:
            raise ValueError(
                f"Unsupported local file extension '{src.suffix}'. Expected one of: {', '.join(sorted(ALLOWED_VIDEO_EXTENSIONS))}"
            )
        dest = output_dir / f"{slug}{src.suffix.lower()}"
        shutil.copy2(src, dest)
        return DownloadResult(
            video_path=dest,
            title=src.stem.replace("_", " ").title(),
            platform="Local Upload",
            advertiser="Local Reference",
            duration_sec=0.0,
            width=0,
            height=0,
            fps=0.0,
            engine="local-file",
        )

    if parsed.scheme not in {"http", "https"}:
        raise ValueError("URL must start with http://, https://, demo://, or point to a local video file.")

    try:
        import yt_dlp
    except ImportError as exc:
        raise RuntimeError("yt-dlp is not installed. Run `uv sync` to install it.") from exc

    out_template = str(output_dir / f"{slug}.%(ext)s")
    ydl_opts: dict[str, Any] = {
        "format": "mp4/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "outtmpl": out_template,
        "merge_output_format": "mp4",
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "socket_timeout": 30,
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        filename = Path(ydl.prepare_filename(info))
        mp4_candidate = filename.with_suffix(".mp4")
        video_path = mp4_candidate if mp4_candidate.exists() else filename

    return DownloadResult(
        video_path=video_path,
        title=str(info.get("title") or slug).strip()[:200],
        platform=str(info.get("extractor_key") or infer_platform(url)),
        advertiser=str(info.get("uploader") or info.get("channel") or "Reference Advertiser")[:120],
        duration_sec=float(info.get("duration") or 0.0),
        width=int(info.get("width") or 0),
        height=int(info.get("height") or 0),
        fps=float(info.get("fps") or 30.0),
        engine="yt-dlp",
    )
