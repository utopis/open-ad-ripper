"""Word-level transcription adapter: whisperX (lazy) -> faster-whisper (lazy) -> deterministic fallback."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.config import get_settings


@dataclass
class TranscriptWord:
    word_index: int
    text: str
    start_sec: float
    end_sec: float
    confidence: float


@dataclass
class TranscriptResult:
    full_text: str
    words: list[TranscriptWord]
    engine: str


def _try_whisperx(video_path: Path) -> TranscriptResult | None:
    try:
        import whisperx  # type: ignore[import-not-found]
    except ImportError:
        return None

    settings = get_settings()
    device = settings.whisper_device
    compute_type = settings.whisper_compute_type
    model = whisperx.load_model(settings.whisper_model, device, compute_type=compute_type)
    audio = whisperx.load_audio(str(video_path))
    result = model.transcribe(audio, batch_size=8)

    language = result.get("language", "en")
    try:
        align_model, metadata = whisperx.load_align_model(language_code=language, device=device)
        aligned = whisperx.align(result["segments"], align_model, metadata, audio, device)
        segments = aligned.get("segments", [])
    except Exception:
        segments = result.get("segments", [])

    words: list[TranscriptWord] = []
    idx = 0
    for seg in segments:
        seg_words = seg.get("words") or []
        if seg_words:
            for w in seg_words:
                txt = str(w.get("word") or "").strip()
                if not txt:
                    continue
                words.append(
                    TranscriptWord(
                        word_index=idx,
                        text=txt,
                        start_sec=round(float(w.get("start", seg.get("start", 0.0))), 2),
                        end_sec=round(float(w.get("end", seg.get("end", 0.1))), 2),
                        confidence=round(float(w.get("score", 0.94)), 2),
                    )
                )
                idx += 1
        else:
            tokens = str(seg.get("text") or "").split()
            if not tokens:
                continue
            s_t = float(seg.get("start", 0.0))
            e_t = float(seg.get("end", s_t + 1.0))
            step = (e_t - s_t) / len(tokens)
            for j, tok in enumerate(tokens):
                words.append(
                    TranscriptWord(
                        word_index=idx,
                        text=tok,
                        start_sec=round(s_t + j * step, 2),
                        end_sec=round(s_t + (j + 1) * step, 2),
                        confidence=0.90,
                    )
                )
                idx += 1

    full_text = " ".join(w.text for w in words).strip()
    return TranscriptResult(full_text=full_text, words=words, engine="whisperx")


def _try_faster_whisper(video_path: Path) -> TranscriptResult | None:
    try:
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]
    except ImportError:
        return None

    settings = get_settings()
    model = WhisperModel(
        settings.whisper_model,
        device=settings.whisper_device,
        compute_type=settings.whisper_compute_type,
    )
    segments, _ = model.transcribe(str(video_path), word_timestamps=True)
    words: list[TranscriptWord] = []
    idx = 0
    for seg in segments:
        if getattr(seg, "words", None):
            for w in seg.words:
                txt = (w.word or "").strip()
                if not txt:
                    continue
                words.append(
                    TranscriptWord(
                        word_index=idx,
                        text=txt,
                        start_sec=round(float(w.start), 2),
                        end_sec=round(float(w.end), 2),
                        confidence=round(float(getattr(w, "probability", 0.91)), 2),
                    )
                )
                idx += 1
        else:
            tokens = (seg.text or "").split()
            if not tokens:
                continue
            step = (seg.end - seg.start) / len(tokens)
            for j, tok in enumerate(tokens):
                words.append(
                    TranscriptWord(
                        word_index=idx,
                        text=tok,
                        start_sec=round(seg.start + j * step, 2),
                        end_sec=round(seg.start + (j + 1) * step, 2),
                        confidence=0.88,
                    )
                )
                idx += 1

    full_text = " ".join(w.text for w in words).strip()
    return TranscriptResult(full_text=full_text, words=words, engine="faster-whisper")


def build_fallback_transcript(
    scenes: list[dict[str, Any]],
    scene_spoken_lines: list[str] | None = None,
) -> TranscriptResult:
    """Deterministic scene-aligned word-timestamp fallback when whisperX / faster-whisper are not installed."""
    default_lines = [
        "Stop throwing away eighty dollar necklaces that turn your neck green in two weeks.",
        "Standard flash plating flakes off after a single hot shower, gym workout, or beach day.",
        "We vacuum bond real eighteen karat gold onto surgical steel so you can swim, sweat, and shower daily.",
        "Right now build your custom waterproof stack with buy two get one free plus our lifetime color warranty.",
        "Tap shop now before our bestselling herringbone stack sells out again tonight.",
    ]
    lines = scene_spoken_lines or default_lines

    words: list[TranscriptWord] = []
    idx = 0
    for s_idx, sc in enumerate(scenes):
        start_sec = float(sc["start_sec"])
        end_sec = float(sc["end_sec"])
        text = lines[s_idx % len(lines)]
        tokens = text.split()
        if not tokens:
            continue
        # Leave a brief breathing tail at the end of each beat
        usable = max(0.4, (end_sec - start_sec) - 0.15)
        step = usable / len(tokens)
        for j, tok in enumerate(tokens):
            w_start = round(start_sec + j * step, 2)
            w_end = round(min(end_sec, start_sec + (j + 1) * step - 0.02), 2)
            words.append(
                TranscriptWord(
                    word_index=idx,
                    text=tok,
                    start_sec=w_start,
                    end_sec=max(w_start + 0.05, w_end),
                    confidence=0.96,
                )
            )
            idx += 1

    full_text = " ".join(w.text for w in words).strip()
    return TranscriptResult(full_text=full_text, words=words, engine="deterministic-fallback")


def transcribe_video(
    video_path: Path,
    scenes: list[dict[str, Any]],
    scene_spoken_lines: list[str] | None = None,
    force_fallback: bool = False,
) -> TranscriptResult:
    """Transcribe video with word-level timings: whisperX -> faster-whisper -> deterministic fallback."""
    if not force_fallback and video_path.exists():
        res = _try_whisperx(video_path)
        if res and res.words:
            return res
        res = _try_faster_whisper(video_path)
        if res and res.words:
            return res
    return build_fallback_transcript(scenes, scene_spoken_lines=scene_spoken_lines)
