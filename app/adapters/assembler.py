"""Real MoviePy v2 assembler: clip stitching, Pillow word-highlighted captions, safe zones, and multi-aspect export."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw

from app.adapters.synthetic import load_pil_font
from app.presets import ASPECT_RATIO_PRESETS, CAPTION_STYLES


@dataclass
class RenderedVariant:
    aspect_ratio: str
    path: Path
    width: int
    height: int
    duration_sec: float
    size_bytes: int


def _hex_to_rgba(hex_color: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    if len(h) == 6:
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)
    return (255, 255, 255, alpha)


def _render_caption_overlay_rgba(
    width: int,
    height: int,
    words: list[str],
    active_idx: int,
    style: dict[str, Any],
    safe_zone: dict[str, Any],
) -> np.ndarray:
    """Render a transparent RGBA frame with word-by-word highlight captions inside safe zones."""
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    font_size = max(14, int(width * float(style.get("font_size_ratio", 0.055))))
    font = load_pil_font(font_size)
    display_words = [w.upper() if style.get("uppercase") else w for w in words]

    space_w = max(6, int(font_size * 0.32))
    word_widths: list[int] = []
    max_h = font_size
    for w in display_words:
        bbox = draw.textbbox((0, 0), w, font=font)
        word_widths.append(bbox[2] - bbox[0])
        max_h = max(max_h, bbox[3] - bbox[1])

    total_w = sum(word_widths) + space_w * max(0, len(display_words) - 1)
    left_safe = int(width * safe_zone["left_pct"] / 100.0)
    right_safe = int(width * safe_zone["right_pct"] / 100.0)
    usable_w = max(80, width - left_safe - right_safe)

    # Center within horizontal safe zone
    start_x = left_safe + max(0, (usable_w - total_w) // 2)
    bottom_safe = int(height * safe_zone["bottom_pct"] / 100.0)
    top_safe = int(height * safe_zone["top_pct"] / 100.0)
    target_y = int(height * float(style.get("position_y_ratio", 0.68)))
    y = max(top_safe + 12, min(height - bottom_safe - max_h - 18, target_y))

    # Pill backdrop behind active caption chunk
    pad_x, pad_y = 12, 8
    pill_box = [
        max(8, start_x - pad_x),
        max(8, y - pad_y),
        min(width - 8, start_x + total_w + pad_x),
        min(height - 8, y + max_h + pad_y),
    ]
    draw.rounded_rectangle(pill_box, radius=10, fill=(10, 10, 11, 185))

    text_rgba = _hex_to_rgba(style.get("text_color", "#FFFFFF"))
    hi_rgba = _hex_to_rgba(style.get("highlight_color", "#F59E0B"))
    stroke_rgba = _hex_to_rgba(style.get("stroke_color", "#09090B"))
    stroke_w = max(1, min(3, int(style.get("stroke_width", 3)) // 2 + 1))

    cx = start_x
    for idx, w in enumerate(display_words):
        fill_color = hi_rgba if idx == active_idx else text_rgba
        draw.text(
            (cx, y),
            w,
            font=font,
            fill=fill_color,
            stroke_width=stroke_w,
            stroke_fill=stroke_rgba,
        )
        cx += word_widths[idx] + space_w

    return np.array(img)


def _render_end_card_rgba(
    width: int, height: int, brand_name: str, cta_text: str, accent_hex: str = "#8B5CF6"
) -> np.ndarray:
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    badge_h = max(44, int(height * 0.11))
    y_top = int(height * 0.15)
    draw.rounded_rectangle(
        [(14, y_top), (width - 14, y_top + badge_h)],
        radius=12,
        fill=(10, 10, 11, 210),
        outline=_hex_to_rgba(accent_hex, 230),
        width=2,
    )
    brand_font = load_pil_font(max(12, int(width * 0.052)))
    cta_font = load_pil_font(max(11, int(width * 0.04)))
    draw.text((24, y_top + 8), brand_name.upper()[:22], fill=(250, 250, 250, 255), font=brand_font)
    draw.text((24, y_top + 8 + max(15, int(width * 0.062))), cta_text[:30], fill=_hex_to_rgba(accent_hex), font=cta_font)
    return np.array(img)


def _fit_clip_to_aspect(clip: Any, target_w: int, target_h: int) -> Any:
    """Center-crop and resize a MoviePy v2 VideoClip to target_w x target_h."""
    src_w, src_h = clip.size
    src_ratio = src_w / max(1, src_h)
    target_ratio = target_w / max(1, target_h)

    if abs(src_ratio - target_ratio) > 0.02:
        if src_ratio > target_ratio:
            new_w = int(src_h * target_ratio)
            x1 = (src_w - new_w) // 2
            clip = clip.cropped(x1=x1, y1=0, x2=x1 + new_w, y2=src_h)
        else:
            new_h = int(src_w / target_ratio)
            y1 = (src_h - new_h) // 2
            clip = clip.cropped(x1=0, y1=y1, x2=src_w, y2=y1 + new_h)
    return clip.resized(new_size=(target_w, target_h))


def _build_word_timings_from_beats(beats: list[dict[str, Any]], total_duration: float) -> list[dict[str, Any]]:
    words: list[dict[str, Any]] = []
    if not beats:
        return words

    # Scale beat timestamps smoothly to match actual clip duration (e.g. after silence cutting)
    max_beat_end = max(float(b.get("end_sec", 0.0)) for b in beats) or total_duration
    scale = total_duration / max(0.5, max_beat_end)

    for b in beats:
        text = str(b.get("rewritten_spoken") or b.get("spoken_text") or "").strip()
        tokens = text.split()
        if not tokens:
            continue
        b_start = float(b.get("start_sec", 0.0)) * scale
        b_end = float(b.get("end_sec", b_start + 2.0)) * scale
        step = max(0.12, (b_end - b_start) / len(tokens))
        for j, tok in enumerate(tokens):
            ws = b_start + j * step
            we = min(total_duration, ws + step)
            if ws >= total_duration - 0.05:
                break
            words.append({"text": tok, "start": round(ws, 2), "end": round(max(ws + 0.08, we), 2)})
    return words


def assemble_video_variants(
    input_clip_paths: list[Path],
    beats: list[dict[str, Any]],
    output_dir: Path,
    job_slug: str,
    brand_name: str,
    cta_text: str,
    caption_style_id: str = "high-contrast-gold",
    aspect_ratios: list[str] | None = None,
    low_res_demo: bool = True,
) -> list[RenderedVariant]:
    """Assemble clips with MoviePy v2, burn word-highlighted captions, add end card, export aspect ratios."""
    from moviepy import CompositeVideoClip, ImageClip, VideoFileClip, concatenate_videoclips

    output_dir.mkdir(parents=True, exist_ok=True)
    style = CAPTION_STYLES.get(caption_style_id, CAPTION_STYLES["high-contrast-gold"])
    ratios = [r for r in (aspect_ratios or ["9:16"]) if r in ASPECT_RATIO_PRESETS] or ["9:16"]

    opened_clips = [VideoFileClip(str(p)) for p in input_clip_paths if p.exists()]
    if not opened_clips:
        raise FileNotFoundError("No valid input video clips provided for assembly.")

    rendered: list[RenderedVariant] = []
    try:
        base_concat = (
            opened_clips[0] if len(opened_clips) == 1 else concatenate_videoclips(opened_clips, method="compose")
        )
        # Cap demo render length cleanly to keep CPU under a few seconds
        duration = float(base_concat.duration or 12.0)
        if low_res_demo and duration > 16.0:
            base_concat = base_concat.subclipped(0, 15.0)
            duration = 15.0

        word_timings = _build_word_timings_from_beats(beats, duration)
        words_per_chunk = int(style.get("words_per_line", 3))

        for ratio_key in ratios:
            preset = ASPECT_RATIO_PRESETS[ratio_key]
            target_w = int(preset["demo_width"] if low_res_demo else preset["width"])
            target_h = int(preset["demo_height"] if low_res_demo else preset["height"])
            safe_zone = preset["safe_zone"]

            fitted = _fit_clip_to_aspect(base_concat, target_w, target_h)
            layers: list[Any] = [fitted]

            # Build word-by-word highlighted caption overlays in chunks (e.g. 3 words per chunk)
            for chunk_start in range(0, len(word_timings), words_per_chunk):
                chunk = word_timings[chunk_start : chunk_start + words_per_chunk]
                chunk_words = [w["text"] for w in chunk]
                for local_idx, w in enumerate(chunk):
                    w_start = float(w["start"])
                    w_dur = max(0.10, float(w["end"]) - w_start)
                    if w_start >= duration - 0.05:
                        continue
                    rgba = _render_caption_overlay_rgba(
                        target_w, target_h, chunk_words, local_idx, style, safe_zone
                    )
                    txt_clip = (
                        ImageClip(rgba)
                        .with_start(w_start)
                        .with_duration(min(w_dur, duration - w_start))
                    )
                    layers.append(txt_clip)

            # Branded end-card overlay during the final CTA window
            end_card_dur = min(2.4, duration * 0.25)
            end_card_start = max(0.0, duration - end_card_dur)
            end_rgba = _render_end_card_rgba(
                target_w,
                target_h,
                brand_name=brand_name,
                cta_text=cta_text,
                accent_hex=style.get("highlight_color", "#8B5CF6"),
            )
            layers.append(
                ImageClip(end_rgba).with_start(end_card_start).with_duration(end_card_dur)
            )

            composite = CompositeVideoClip(layers, size=(target_w, target_h)).with_duration(duration)
            ratio_slug = ratio_key.replace(":", "x")
            out_path = output_dir / f"{job_slug}_{ratio_slug}.mp4"

            composite.write_videofile(
                str(out_path),
                fps=15 if low_res_demo else 30,
                codec="libx264",
                audio_codec="aac",
                preset="ultrafast",
                threads=2,
                logger=None,
            )
            composite.close()

            rendered.append(
                RenderedVariant(
                    aspect_ratio=ratio_key,
                    path=out_path,
                    width=target_w,
                    height=target_h,
                    duration_sec=round(duration, 2),
                    size_bytes=out_path.stat().st_size if out_path.exists() else 0,
                )
            )
    finally:
        for c in opened_clips:
            try:
                c.close()
            except Exception:
                pass

    return rendered
