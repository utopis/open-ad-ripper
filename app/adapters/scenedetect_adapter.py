"""Real PySceneDetect adapter: ContentDetector cuts + OpenCV scene thumbnail extraction."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np


@dataclass
class DetectedScene:
    scene_index: int
    start_sec: float
    end_sec: float
    duration_sec: float
    thumbnail_path: Path | None
    dominant_color: str
    visual_summary: str


@dataclass
class VideoProbe:
    width: int
    height: int
    fps: float
    duration_sec: float
    aspect_ratio: str


def _classify_aspect_ratio(width: int, height: int) -> str:
    if width <= 0 or height <= 0:
        return "9:16"
    ratio = width / height
    if ratio < 0.7:
        return "9:16"
    if ratio < 0.9:
        return "4:5"
    if ratio <= 1.15:
        return "1:1"
    return "16:9"


def probe_video(video_path: Path) -> VideoProbe:
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return VideoProbe(width=270, height=480, fps=15.0, duration_sec=15.0, aspect_ratio="9:16")
    try:
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 270)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 480)
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 15.0)
        frame_count = float(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0.0)
        duration = round(frame_count / fps, 2) if fps > 0 and frame_count > 0 else 0.0
        return VideoProbe(
            width=width,
            height=height,
            fps=round(fps, 2),
            duration_sec=duration,
            aspect_ratio=_classify_aspect_ratio(width, height),
        )
    finally:
        cap.release()


def _extract_thumbnail_and_color(
    video_path: Path, timestamp_sec: float, out_path: Path
) -> tuple[Path | None, str]:
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        return None, "#27272A"
    try:
        cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, timestamp_sec) * 1000.0)
        ok, frame = cap.read()
        if not ok or frame is None:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            ok, frame = cap.read()
        if not ok or frame is None:
            return None, "#27272A"

        out_path.parent.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(str(out_path), frame)

        # Average BGR -> RGB hex
        mean_bgr = np.mean(frame.reshape(-1, 3), axis=0)
        r, g, b = int(mean_bgr[2]), int(mean_bgr[1]), int(mean_bgr[0])
        hex_color = f"#{r:02x}{g:02x}{b:02x}"
        return out_path, hex_color
    finally:
        cap.release()


def detect_scenes(
    video_path: Path,
    thumbs_dir: Path,
    threshold: float = 22.0,
    min_scene_len: int = 8,
) -> tuple[list[DetectedScene], VideoProbe]:
    """Run real PySceneDetect ContentDetector on a video file and extract thumbnails per scene."""
    from scenedetect import ContentDetector, detect

    probe = probe_video(video_path)
    thumbs_dir.mkdir(parents=True, exist_ok=True)

    raw_scenes = detect(
        str(video_path),
        ContentDetector(threshold=threshold, min_scene_len=min_scene_len),
    )

    # If no cuts detected in a single continuous take, emit a single scene covering full duration
    scene_bounds: list[tuple[float, float]] = []
    if raw_scenes:
        for start_tc, end_tc in raw_scenes:
            s_val = start_tc.seconds if hasattr(start_tc, "seconds") else start_tc.get_seconds()
            e_val = end_tc.seconds if hasattr(end_tc, "seconds") else end_tc.get_seconds()
            s = round(float(s_val), 2)
            e = round(float(e_val), 2)
            if e > s:
                scene_bounds.append((s, e))
    if not scene_bounds:
        dur = probe.duration_sec if probe.duration_sec > 0 else 15.0
        scene_bounds = [(0.0, round(dur, 2))]

    results: list[DetectedScene] = []
    for idx, (start_sec, end_sec) in enumerate(scene_bounds):
        dur = round(max(0.1, end_sec - start_sec), 2)
        mid_ts = round(start_sec + dur * 0.5, 2)
        thumb_file = thumbs_dir / f"scene_{idx:02d}.jpg"
        saved_thumb, dom_color = _extract_thumbnail_and_color(video_path, mid_ts, thumb_file)
        results.append(
            DetectedScene(
                scene_index=idx,
                start_sec=start_sec,
                end_sec=end_sec,
                duration_sec=dur,
                thumbnail_path=saved_thumb,
                dominant_color=dom_color,
                visual_summary=f"Scene {idx + 1} cut ({start_sec:.1f}s–{end_sec:.1f}s, {dur:.1f}s duration)",
            )
        )

    if probe.duration_sec <= 0 and results:
        probe.duration_sec = results[-1].end_sec

    return results, probe
