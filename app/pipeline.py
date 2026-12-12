"""Core pipeline orchestrator: rip(url) -> breakdown -> transmute -> assemble + background render worker."""

from __future__ import annotations

import re
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.adapters.assembler import assemble_video_variants
from app.adapters.auto_editor import cut_silences
from app.adapters.downloader import download_video, infer_platform
from app.adapters.llm import breakdown_ad_beats, transmute_beats_for_brand
from app.adapters.scenedetect_adapter import detect_scenes
from app.adapters.storage import maybe_mirror_to_r2, to_media_relpath, to_media_url
from app.adapters.synthetic import SYNTHETIC_DEMO_SCENES, generate_synthetic_demo_video
from app.adapters.transcriber import transcribe_video
from app.config import get_settings
from app.db import create_session
from app.models import Beat, BrandProfile, RenderJob, Rip, Scene, Script, ShotListItem, Word


def _slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", text.lower()).strip("_")
    return (cleaned[:36] or "ad") + "_" + uuid.uuid4().hex[:6]


def run_rip_pipeline(
    db: Session,
    url: str,
    title: str | None = None,
    brand_category: str | None = None,
    advertiser_name: str | None = None,
    use_demo_synthetic: bool = False,
    is_demo: bool = False,
    custom_scenes: list[dict[str, Any]] | None = None,
) -> Rip:
    """Execute Step 1: download (or generate synthetic demo) -> PySceneDetect -> Transcribe -> LLM Breakdown."""
    settings = get_settings()
    media_root = settings.media_path
    slug = _slugify(title or url)
    rip_dir = media_root / "rips" / slug
    thumbs_dir = rip_dir / "thumbs"
    rip_dir.mkdir(parents=True, exist_ok=True)

    is_local_path = url.startswith("file://") or (
        not url.startswith("http://")
        and not url.startswith("https://")
        and not url.startswith("demo://")
        and Path(url).is_file()
    )
    if (
        not use_demo_synthetic
        and not url.startswith(("http://", "https://", "demo://", "file://"))
        and not is_local_path
    ):
        raise ValueError(
            "Invalid ad URL. Provide an http(s):// link, demo:// identifier, or an existing local video file path."
        )
    run_synthetic = (
        use_demo_synthetic
        or url.startswith("demo://")
        or (settings.effective_mode == "demo" and not is_local_path)
    )

    scene_spoken_lines: list[str] | None = None
    if run_synthetic:
        scene_defs = custom_scenes or SYNTHETIC_DEMO_SCENES
        video_path = generate_synthetic_demo_video(rip_dir / "source.mp4", scenes=scene_defs)
        resolved_title = title or f"Ripped Ad Structure · {infer_platform(url)}"
        resolved_platform = infer_platform(url) if not url.startswith("demo://") else "Synthetic Local Pipeline"
        resolved_advertiser = advertiser_name or "Local Demo Capture"
        scene_spoken_lines = [sc["spoken"] for sc in scene_defs]
    else:
        dl = download_video(url, rip_dir, slug="source")
        video_path = dl.video_path
        resolved_title = title or dl.title
        resolved_platform = dl.platform
        resolved_advertiser = advertiser_name or dl.advertiser

    # Real PySceneDetect cut detection + scene thumbnail extraction
    detected_scenes, probe = detect_scenes(video_path, thumbs_dir)
    scene_dicts = [
        {
            "scene_index": s.scene_index,
            "start_sec": s.start_sec,
            "end_sec": s.end_sec,
            "duration_sec": s.duration_sec,
            "visual_summary": (
                (custom_scenes or SYNTHETIC_DEMO_SCENES)[s.scene_index]["visual_summary"]
                if run_synthetic and s.scene_index < len(custom_scenes or SYNTHETIC_DEMO_SCENES)
                else s.visual_summary
            ),
        }
        for s in detected_scenes
    ]

    # Real whisperX -> faster-whisper -> deterministic word-level transcript
    transcript = transcribe_video(
        video_path,
        scenes=scene_dicts,
        scene_spoken_lines=scene_spoken_lines,
        force_fallback=run_synthetic,
    )

    words_dicts = [
        {
            "word_index": w.word_index,
            "text": w.text,
            "start_sec": w.start_sec,
            "end_sec": w.end_sec,
            "confidence": w.confidence,
        }
        for w in transcript.words
    ]

    # Step 1 LLM breakdown: words + scenes -> hook/problem/proof/offer/cta beats
    beats_dicts, hook_score, llm_engine = breakdown_ad_beats(
        scenes=scene_dicts,
        words=words_dicts,
        title=resolved_title,
        category=brand_category or "Waterproof Jewelry",
        force_fallback=is_demo,
    )

    hook_text = beats_dicts[0]["spoken_text"] if beats_dicts else transcript.full_text[:140]
    first_thumb = detected_scenes[0].thumbnail_path if detected_scenes else None

    rip = Rip(
        title=resolved_title,
        source_url=url,
        source_platform=resolved_platform,
        brand_category=brand_category or "Waterproof Jewelry",
        advertiser_name=resolved_advertiser,
        hook_text=hook_text,
        hook_score=hook_score,
        duration_sec=round(probe.duration_sec, 2),
        aspect_ratio=probe.aspect_ratio,
        width=probe.width,
        height=probe.height,
        fps=probe.fps,
        status="completed",
        video_path=to_media_relpath(video_path),
        thumbnail_path=to_media_relpath(first_thumb),
        transcript_text=transcript.full_text,
        transcript_engine=transcript.engine,
        llm_engine=llm_engine,
        days_active=45 if run_synthetic else 14,
        est_spend_tier="$100K+/mo" if run_synthetic else "Active",
        is_demo=is_demo or run_synthetic,
    )
    db.add(rip)
    db.flush()

    for idx, s in enumerate(detected_scenes):
        summary = scene_dicts[idx]["visual_summary"]
        db.add(
            Scene(
                rip_id=rip.id,
                scene_index=s.scene_index,
                start_sec=s.start_sec,
                end_sec=s.end_sec,
                duration_sec=s.duration_sec,
                thumbnail_path=to_media_relpath(s.thumbnail_path),
                visual_summary=summary,
                dominant_color=s.dominant_color,
            )
        )

    for w in transcript.words:
        db.add(
            Word(
                rip_id=rip.id,
                word_index=w.word_index,
                text=w.text,
                start_sec=w.start_sec,
                end_sec=w.end_sec,
                confidence=w.confidence,
            )
        )

    for b in beats_dicts:
        db.add(
            Beat(
                rip_id=rip.id,
                beat_index=b["beat_index"],
                beat_type=b["beat_type"],
                start_sec=b["start_sec"],
                end_sec=b["end_sec"],
                duration_sec=b["duration_sec"],
                spoken_text=b["spoken_text"],
                on_screen_text=b["on_screen_text"],
                visual_direction=b["visual_direction"],
                pacing_notes=b["pacing_notes"],
            )
        )

    db.commit()
    db.refresh(rip)
    return rip


def run_transmute_pipeline(
    db: Session,
    rip_id: int,
    brand_profile_id: int,
    angle: str | None = None,
    tone_override: str | None = None,
    is_demo: bool = False,
) -> Script:
    """Execute Step 2: rewrite rip beats for a brand profile keeping timings + Seedance shot list."""
    rip = db.get(Rip, rip_id)
    if not rip:
        raise ValueError(f"Rip {rip_id} not found")
    brand = db.get(BrandProfile, brand_profile_id)
    if not brand:
        raise ValueError(f"Brand profile {brand_profile_id} not found")

    orig_beats = [
        {
            "beat_index": b.beat_index,
            "beat_type": b.beat_type,
            "start_sec": b.start_sec,
            "end_sec": b.end_sec,
            "duration_sec": b.duration_sec,
            "spoken_text": b.spoken_text,
            "on_screen_text": b.on_screen_text,
            "visual_direction": b.visual_direction,
            "pacing_notes": b.pacing_notes,
        }
        for b in rip.beats
    ]
    brand_dict = {
        "name": brand.name,
        "category": brand.category,
        "product": brand.product,
        "audience": brand.audience,
        "usps": brand.usps,
        "offer": brand.offer,
        "tone": brand.tone,
        "banned_claims": brand.banned_claims,
        "cta_default": brand.cta_default,
    }

    result, llm_engine = transmute_beats_for_brand(
        original_beats=orig_beats,
        brand_profile=brand_dict,
        rip_title=rip.title,
        angle=angle,
        tone_override=tone_override,
        force_fallback=is_demo,
    )

    script = Script(
        rip_id=rip.id,
        brand_profile_id=brand.id,
        title=result["title"],
        angle=result["angle"],
        tone=result["tone"],
        total_duration_sec=rip.duration_sec or sum(b["duration_sec"] for b in orig_beats),
        llm_engine=llm_engine,
        beats_json=result["beats"],
        full_voiceover=result["full_voiceover"],
        hook_variant=result["hook_variant"],
        is_demo=is_demo or rip.is_demo,
    )
    db.add(script)
    db.flush()

    for idx, shot in enumerate(result.get("shot_list", [])):
        if not isinstance(shot, dict):
            continue
        try:
            start_s = float(shot.get("start_sec", 0.0))
        except (TypeError, ValueError):
            start_s = 0.0
        try:
            end_s = float(shot.get("end_sec", start_s + 3.0))
        except (TypeError, ValueError):
            end_s = start_s + 3.0
        try:
            dur_s = float(shot.get("duration_sec", max(0.2, end_s - start_s)))
        except (TypeError, ValueError):
            dur_s = max(0.2, end_s - start_s)
        try:
            s_idx = int(shot.get("shot_index", idx))
        except (TypeError, ValueError):
            s_idx = idx
        db.add(
            ShotListItem(
                script_id=script.id,
                shot_index=s_idx,
                beat_type=str(shot.get("beat_type", "proof")),
                start_sec=start_s,
                end_sec=end_s,
                duration_sec=dur_s,
                shot_type=str(shot.get("shot_type", "Macro B-Roll")),
                visual_action=str(shot.get("visual_action", "")),
                on_screen_text=str(shot.get("on_screen_text", "")),
                audio_vo=str(shot.get("audio_vo", "")),
                seedance_prompt=str(shot.get("seedance_prompt", "")),
                broll_notes=str(shot.get("broll_notes", "")),
            )
        )

    db.commit()
    db.refresh(script)
    return script


def _resolve_input_clips(job: RenderJob, script: Script, media_root: Path) -> list[Path]:
    clips: list[Path] = []
    resolved_root = media_root.resolve()
    for raw in job.input_clips or []:
        raw_str = str(raw).strip()
        if not raw_str:
            continue
        candidate = (resolved_root / raw_str).resolve()
        if candidate.is_relative_to(resolved_root) and candidate.is_file():
            clips.append(candidate)

    if clips:
        return clips

    # Reuse the source rip's synthetic/downloaded video if available
    if script.rip and script.rip.video_path:
        rip_vid = media_root / script.rip.video_path
        if rip_vid.exists():
            return [rip_vid]

    # Otherwise generate a fresh synthetic 9:16 base take for the demo render
    demo_take = media_root / "renders" / f"take_script_{script.id}.mp4"
    if not demo_take.exists():
        generate_synthetic_demo_video(demo_take)
    return [demo_take]


def execute_render_job(job_id: int) -> None:
    """Background worker function that runs auto-editor silence removal + MoviePy v2 assembly."""
    db = create_session()
    try:
        job = db.get(RenderJob, job_id)
        if not job:
            return
        script = db.get(Script, job.script_id)
        if not script:
            job.status = "failed"
            job.error_message = f"Script {job.script_id} not found"
            db.commit()
            return

        settings = get_settings()
        media_root = settings.media_path
        renders_dir = media_root / "renders" / f"job_{job.id}"
        renders_dir.mkdir(parents=True, exist_ok=True)

        job.status = "processing"
        job.progress_pct = 15
        job.stage = "Preparing input clips"
        db.commit()

        raw_clips = _resolve_input_clips(job, script, media_root)
        processed_clips: list[Path] = []
        total_silence_removed = 0.0
        silence_engine = "skipped"

        if job.remove_silence:
            job.progress_pct = 35
            job.stage = "Removing silences & dead air"
            db.commit()
            for idx, clip_path in enumerate(raw_clips):
                trimmed_out = renders_dir / f"trimmed_{idx:02d}.mp4"
                ae_res = cut_silences(clip_path, trimmed_out)
                processed_clips.append(ae_res.output_path)
                total_silence_removed += ae_res.silence_removed_sec
                silence_engine = ae_res.engine
        else:
            processed_clips = raw_clips

        job.progress_pct = 62
        job.stage = "Burning word-level captions & rendering variants (MoviePy v2)"
        job.silence_removed_sec = round(total_silence_removed, 2)
        job.silence_engine = silence_engine
        db.commit()

        brand_name = script.brand_profile.name if script.brand_profile else "AI Commerce"
        cta_text = script.brand_profile.cta_default if script.brand_profile else "Shop Now"

        variants = assemble_video_variants(
            input_clip_paths=processed_clips,
            beats=script.beats_json or [],
            output_dir=renders_dir,
            job_slug=f"render_{job.id}",
            brand_name=brand_name,
            cta_text=cta_text,
            caption_style_id=job.caption_style,
            aspect_ratios=job.aspect_ratios or ["9:16"],
            low_res_demo=job.is_demo or settings.effective_mode == "demo",
        )

        output_entries: list[dict[str, Any]] = []
        for v in variants:
            rel = to_media_relpath(v.path)
            r2_url = maybe_mirror_to_r2(v.path, f"renders/job_{job.id}/{v.path.name}")
            output_entries.append(
                {
                    "aspect_ratio": v.aspect_ratio,
                    "path": rel,
                    "url": to_media_url(rel),
                    "r2_url": r2_url,
                    "width": v.width,
                    "height": v.height,
                    "duration_sec": v.duration_sec,
                    "size_bytes": v.size_bytes,
                }
            )

        job.output_files = output_entries
        job.progress_pct = 100
        job.stage = "Completed"
        job.status = "completed"
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        job = db.get(RenderJob, job_id)
        if job:
            job.status = "failed"
            job.stage = "Render failed"
            job.error_message = str(exc)[:500]
            db.commit()
    finally:
        db.close()


def enqueue_render_job(
    db: Session,
    script_id: int,
    clip_paths: list[str] | None = None,
    use_demo: bool = True,
    caption_style: str = "high-contrast-gold",
    aspect_ratios: list[str] | None = None,
    remove_silence: bool = True,
    sync_render: bool = False,
    is_demo: bool = False,
) -> RenderJob:
    script = db.get(Script, script_id)
    if not script:
        raise ValueError(f"Script {script_id} not found")

    job = RenderJob(
        script_id=script.id,
        status="queued",
        progress_pct=5,
        stage="Queued for assembly",
        caption_style=caption_style,
        aspect_ratios=aspect_ratios or ["9:16"],
        remove_silence=remove_silence,
        input_clips=[] if use_demo else (clip_paths or []),
        is_demo=is_demo or use_demo or script.is_demo,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    if sync_render:
        execute_render_job(job.id)
        db.refresh(job)
    else:
        t = threading.Thread(target=execute_render_job, args=(job.id,), daemon=True)
        t.start()

    return job
