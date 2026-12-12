"""Silence & dead-air cutter: auto-editor CLI if on PATH, else built-in FFmpeg silencedetect fallback."""

from __future__ import annotations

import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from app.adapters.scenedetect_adapter import probe_video
from app.config import get_settings


@dataclass
class AutoEditResult:
    output_path: Path
    original_duration_sec: float
    edited_duration_sec: float
    silence_removed_sec: float
    engine: str
    segments_kept: int


def _detect_silences_ffmpeg(
    input_path: Path, threshold_db: float, min_duration: float, ffmpeg_bin: str
) -> list[tuple[float, float]]:
    cmd = [
        ffmpeg_bin,
        "-i",
        str(input_path),
        "-af",
        f"silencedetect=noise={threshold_db}dB:d={min_duration}",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    stderr = proc.stderr or ""

    starts = [float(m) for m in re.findall(r"silence_start:\s*([0-9.]+)", stderr)]
    ends = [float(m) for m in re.findall(r"silence_end:\s*([0-9.]+)", stderr)]

    intervals: list[tuple[float, float]] = []
    for idx, s in enumerate(starts):
        e = ends[idx] if idx < len(ends) else None
        if e is not None and e > s:
            intervals.append((s, e))
    return intervals


def cut_silences(input_path: Path, output_path: Path) -> AutoEditResult:
    """Remove silent dead air using auto-editor CLI if installed, otherwise FFmpeg silencedetect."""
    settings = get_settings()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    orig_probe = probe_video(input_path)
    orig_dur = orig_probe.duration_sec

    # 1. Prefer real auto-editor CLI when available on PATH
    auto_editor_path = shutil.which(settings.auto_editor_bin)
    if auto_editor_path:
        try:
            cmd = [
                auto_editor_path,
                str(input_path),
                "--output",
                str(output_path),
                "--margin",
                "0.1sec",
                "--no-open",
            ]
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            if output_path.exists():
                new_probe = probe_video(output_path)
                removed = round(max(0.0, orig_dur - new_probe.duration_sec), 2)
                return AutoEditResult(
                    output_path=output_path,
                    original_duration_sec=orig_dur,
                    edited_duration_sec=new_probe.duration_sec,
                    silence_removed_sec=removed,
                    engine="auto-editor-cli",
                    segments_kept=1,
                )
        except Exception:
            pass

    # 2. Built-in FFmpeg silencedetect + concat fallback
    ffmpeg_bin = shutil.which(settings.ffmpeg_bin)
    if not ffmpeg_bin:
        shutil.copy2(input_path, output_path)
        return AutoEditResult(
            output_path=output_path,
            original_duration_sec=orig_dur,
            edited_duration_sec=orig_dur,
            silence_removed_sec=0.0,
            engine="passthrough-no-ffmpeg",
            segments_kept=1,
        )

    silences = _detect_silences_ffmpeg(
        input_path,
        threshold_db=settings.silence_threshold_db,
        min_duration=settings.silence_min_duration,
        ffmpeg_bin=ffmpeg_bin,
    )

    if not silences or orig_dur <= 0:
        shutil.copy2(input_path, output_path)
        return AutoEditResult(
            output_path=output_path,
            original_duration_sec=orig_dur,
            edited_duration_sec=orig_dur,
            silence_removed_sec=0.0,
            engine="ffmpeg-silencedetect",
            segments_kept=1,
        )

    # Convert silence intervals into non-silent keep intervals (with 0.08s breathing pad)
    pad = 0.08
    keep: list[tuple[float, float]] = []
    cursor = 0.0
    for s_start, s_end in silences:
        k_end = min(orig_dur, s_start + pad)
        if k_end - cursor > 0.15:
            keep.append((round(cursor, 3), round(k_end, 3)))
        cursor = max(cursor, s_end - pad)
    if orig_dur - cursor > 0.15:
        keep.append((round(cursor, 3), round(orig_dur, 3)))

    if not keep:
        shutil.copy2(input_path, output_path)
        return AutoEditResult(
            output_path=output_path,
            original_duration_sec=orig_dur,
            edited_duration_sec=orig_dur,
            silence_removed_sec=0.0,
            engine="ffmpeg-silencedetect",
            segments_kept=1,
        )

    # Build FFmpeg trim/atrim + concat filtergraph
    filter_parts: list[str] = []
    concat_inputs: list[str] = []
    for idx, (ks, ke) in enumerate(keep):
        filter_parts.append(f"[0:v]trim=start={ks}:end={ke},setpts=PTS-STARTPTS[v{idx}]")
        filter_parts.append(f"[0:a]atrim=start={ks}:end={ke},asetpts=PTS-STARTPTS[a{idx}]")
        concat_inputs.append(f"[v{idx}][a{idx}]")

    n = len(keep)
    filter_parts.append(f"{''.join(concat_inputs)}concat=n={n}:v=1:a=1[vout][aout]")
    filter_complex = ";".join(filter_parts)

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(input_path),
        "-filter_complex",
        filter_complex,
        "-map",
        "[vout]",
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
        str(output_path),
    ]
    try:
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    except (subprocess.CalledProcessError, FileNotFoundError):
        shutil.copy2(input_path, output_path)
        return AutoEditResult(
            output_path=output_path,
            original_duration_sec=orig_dur,
            edited_duration_sec=orig_dur,
            silence_removed_sec=0.0,
            engine="ffmpeg-passthrough-fallback",
            segments_kept=1,
        )
    new_probe = probe_video(output_path)
    removed = round(max(0.0, orig_dur - new_probe.duration_sec), 2)
    return AutoEditResult(
        output_path=output_path,
        original_duration_sec=orig_dur,
        edited_duration_sec=new_probe.duration_sec,
        silence_removed_sec=removed,
        engine="ffmpeg-silencedetect",
        segments_kept=n,
    )
