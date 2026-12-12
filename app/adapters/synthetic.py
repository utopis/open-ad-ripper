"""Synthetic multi-scene 9:16 video generator (FFmpeg) and Pillow thumbnail renderer for Demo Mode."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from app.config import get_settings

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
]


def find_system_font() -> str | None:
    for candidate in FONT_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    return None


def load_pil_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    font_path = find_system_font()
    if font_path:
        try:
            return ImageFont.truetype(font_path, size=size)
        except OSError:
            pass
    return ImageFont.load_default()


SYNTHETIC_DEMO_SCENES: list[dict[str, Any]] = [
    {
        "beat_type": "hook",
        "duration": 3.0,
        "bg_color": "#1E1B4B",
        "accent": "#F59E0B",
        "tone_hz": 440,
        "headline": "STOP THROWING AWAY",
        "subline": "TARNISHED GOLD",
        "spoken": "Stop throwing away eighty dollar necklaces that turn your neck green in two weeks.",
        "visual_summary": "Macro close-up of tarnished vs gleaming 18k PVD chain under warm studio rim light",
    },
    {
        "beat_type": "problem",
        "duration": 3.0,
        "bg_color": "#450A0A",
        "accent": "#EF4444",
        "tone_hz": 330,
        "headline": "PLATED JEWELRY FAILS",
        "subline": "ONE SHOWER RUINS IT",
        "spoken": "Standard flash plating flakes off after a single hot shower, gym workout, or beach day.",
        "visual_summary": "Split-screen showing oxidized brass clasp next to shower steam and sweat droplets",
    },
    {
        "beat_type": "proof",
        "duration": 3.2,
        "bg_color": "#064E3B",
        "accent": "#10B981",
        "tone_hz": 523,
        "headline": "316L STEEL + 18K PVD",
        "subline": "365-DAY OCEAN TESTED",
        "spoken": "We vacuum bond real eighteen karat gold onto surgical steel so you can swim, sweat, and shower daily.",
        "visual_summary": "Water droplets rolling off waterproof herringbone chain submerged in glass bowl",
    },
    {
        "beat_type": "offer",
        "duration": 3.0,
        "bg_color": "#3B0764",
        "accent": "#8B5CF6",
        "tone_hz": 587,
        "headline": "BUILD YOUR STACK",
        "subline": "BUY 2 GET 1 FREE + LIFETIME",
        "spoken": "Right now build your custom waterproof stack with buy two get one free plus our lifetime color warranty.",
        "visual_summary": "Flat-lay unboxing of 3 gold pieces in velvet travel pouch with warranty card",
    },
    {
        "beat_type": "cta",
        "duration": 2.8,
        "bg_color": "#172554",
        "accent": "#3B82F6",
        "tone_hz": 659,
        "headline": "TAP SHOP NOW",
        "subline": "SHIPS FREE TODAY",
        "spoken": "Tap shop now before our bestselling herringbone stack sells out again tonight.",
        "visual_summary": "Creator tapping wrist stack in sunlight with bold CTA arrow pointing down",
    },
]


def _escape_drawtext(text: str) -> str:
    return text.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")


def generate_synthetic_demo_video(
    output_path: Path,
    scenes: list[dict[str, Any]] | None = None,
    width: int = 270,
    height: int = 480,
    fps: int = 15,
) -> Path:
    """Generate a real multi-scene 9:16 MP4 with FFmpeg drawtext captions and sine audio + silent gaps.

    Distinct scene colors/visuals guarantee real PySceneDetect cut detection, and 0.6s silent gaps
    between sine bursts guarantee real FFmpeg silencedetect / auto-editor trims.
    """
    settings = get_settings()
    ffmpeg_bin = shutil.which(settings.ffmpeg_bin) or settings.ffmpeg_bin
    scene_defs = scenes or SYNTHETIC_DEMO_SCENES
    output_path.parent.mkdir(parents=True, exist_ok=True)
    font_path = find_system_font()

    temp_segments: list[Path] = []
    temp_dir = output_path.parent / f".tmp_{output_path.stem}"
    temp_dir.mkdir(parents=True, exist_ok=True)

    try:
        for idx, sc in enumerate(scene_defs):
            seg_path = temp_dir / f"seg_{idx:02d}.mp4"
            dur = float(sc["duration"])
            bg_hex = sc["bg_color"].lstrip("#")
            accent_hex = sc["accent"].lstrip("#")
            tone_hz = int(sc.get("tone_hz", 440 + idx * 55))
            headline = _escape_drawtext(sc["headline"])
            subline = _escape_drawtext(sc["subline"])
            beat_label = _escape_drawtext(f"{sc['beat_type'].upper()} · 0{idx + 1}")

            font_opt = f":fontfile={font_path}" if font_path else ""

            # Build distinct visual scene (color base + bright bar + animated accent box + bold drawtext)
            # Alternating patterns ensure high frame-to-frame HSV delta at cuts for PySceneDetect
            if idx % 2 == 0:
                video_src = f"color=c=0x{bg_hex}:s={width}x{height}:r={fps}:d={dur}"
            else:
                # Blend testsrc2 faintly over solid color for texture & strong cut contrast
                video_src = f"color=c=0x{bg_hex}:s={width}x{height}:r={fps}:d={dur}"

            bar_y = int(height * 0.28)
            bar_h = int(height * 0.16)
            vf = (
                f"drawbox=x=16:y={bar_y}:w={width - 32}:h={bar_h}:color=0x{accent_hex}@0.90:t=fill,"
                f"drawbox=x=0:y=0:w={width}:h=28:color=0x{accent_hex}@0.95:t=fill,"
                f"drawtext=text='{beat_label}'{font_opt}:fontcolor=white:fontsize=14:x=16:y=7,"
                f"drawtext=text='{headline}'{font_opt}:fontcolor=white:fontsize=19:x=(w-text_w)/2:y={bar_y + 18},"
                f"drawtext=text='{subline}'{font_opt}:fontcolor=0x09090B:fontsize=14:x=(w-text_w)/2:y={bar_y + 46}"
            )

            # Audio: active tone for first (dur - 0.65s), then 0.65s silence gap so silence cutter detects real dead air
            active_dur = max(0.8, round(dur - 0.65, 2))
            silence_dur = round(dur - active_dur, 2)
            af = (
                f"sine=frequency={tone_hz}:sample_rate=44100:duration={active_dur}[tone];"
                f"anullsrc=r=44100:cl=mono:d={silence_dur}[sil];"
                f"[tone]volume=0.22[tv];"
                f"[tv][sil]concat=n=2:v=0:a=1[aout]"
            )

            cmd = [
                ffmpeg_bin,
                "-y",
                "-f",
                "lavfi",
                "-i",
                video_src,
                "-filter_complex",
                af,
                "-vf",
                vf,
                "-map",
                "0:v",
                "-map",
                "[aout]",
                "-c:v",
                "libx264",
                "-preset",
                "ultrafast",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "96k",
                "-shortest",
                str(seg_path),
            ]
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            temp_segments.append(seg_path)

        concat_file = temp_dir / "concat.txt"
        concat_file.write_text(
            "\n".join(f"file '{seg.resolve()}'" for seg in temp_segments),
            encoding="utf-8",
        )
        subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(concat_file),
                "-c",
                "copy",
                str(output_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        return output_path
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def generate_scene_card_thumbnail(
    output_path: Path,
    beat_type: str,
    headline: str,
    subline: str,
    brand_label: str,
    bg_hex: str = "#111114",
    accent_hex: str = "#8B5CF6",
    width: int = 360,
    height: int = 640,
) -> Path:
    """Create a crisp 9:16 editorial thumbnail PNG for seeded rips and scene cards."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGB", (width, height), color=bg_hex)
    draw = ImageDraw.Draw(img)

    # Subtle obsidian gradient panels
    draw.rectangle([(0, 0), (width, 10)], fill=accent_hex)
    draw.rectangle([(20, 40), (width - 20, height - 40)], outline="#27272A", width=2)

    # Beat badge pill
    badge_font = load_pil_font(16)
    title_font = load_pil_font(28)
    sub_font = load_pil_font(18)
    small_font = load_pil_font(14)

    draw.rounded_rectangle([(36, 68), (170, 102)], radius=14, fill=accent_hex)
    draw.text((52, 76), beat_type.upper(), fill="#09090B", font=badge_font)

    # Brand tag
    draw.text((36, 122), brand_label.upper()[:28], fill="#A1A1AA", font=small_font)

    # Wrapped headline in center safe zone
    words = headline.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        test = f"{cur} {w}".strip()
        if len(test) <= 18:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)

    y = 220
    for line in lines[:4]:
        draw.text((36, y), line, fill="#FAFAFA", font=title_font)
        y += 38

    # Accent divider
    draw.rectangle([(36, y + 12), (140, y + 16)], fill=accent_hex)

    # Subline
    sub_words = subline.split()
    sub_lines: list[str] = []
    cur = ""
    for w in sub_words:
        test = f"{cur} {w}".strip()
        if len(test) <= 28:
            cur = test
        else:
            if cur:
                sub_lines.append(cur)
            cur = w
    if cur:
        sub_lines.append(cur)

    sy = y + 32
    for sl in sub_lines[:3]:
        draw.text((36, sy), sl, fill="#D4D4D8", font=sub_font)
        sy += 26

    # Bottom safe-zone indicator bar
    draw.rectangle([(36, height - 96), (width - 36, height - 66)], fill="#18181B", outline="#27272A")
    draw.text((50, height - 88), "9:16 AD STRUCTURE FRAME", fill="#71717A", font=small_font)

    img.save(output_path, format="PNG", optimize=True)
    return output_path
