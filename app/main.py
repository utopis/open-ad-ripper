"""FastAPI backend for Open Ad Ripper — Rip, Script & Auto-Edit Pipeline."""

from __future__ import annotations

import csv
import io
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import asc, desc
from sqlalchemy.orm import Session, selectinload

from app import __version__
from app.adapters.storage import to_media_url
from app.config import (
    ROOT_DIR,
    get_integrations_status,
    get_masked_env_values,
    get_settings,
    save_env_updates,
)
from app.db import create_session, get_db, init_db
from app.models import Beat, BrandProfile, RenderJob, Rip, Scene, Script, ShotListItem, Word
from app.pipeline import enqueue_render_job, run_rip_pipeline, run_transmute_pipeline
from app.presets import ASPECT_RATIO_PRESETS, BEAT_TYPE_META, CAPTION_STYLES
from app.schemas import (
    AssembleRequest,
    BeatOut,
    BrandProfileCreate,
    BrandProfileOut,
    BrandProfileUpdate,
    RenderJobOut,
    RipDetailOut,
    RipRequest,
    RipSummaryOut,
    SceneOut,
    ScriptDetailOut,
    ScriptSummaryOut,
    SettingsUpdateRequest,
    ShotListItemOut,
    TransmuteRequest,
    WordOut,
)
from app.seed import seed_demo_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = create_session()
    try:
        settings = get_settings()
        # Automatically load deterministic demo data on first start when DB is empty
        if db.query(Rip).count() == 0 and settings.effective_mode == "demo":
            seed_demo_data(db, force_reset=False)
        elif db.query(BrandProfile).count() == 0 and db.query(Rip).count() == 0:
            seed_demo_data(db, force_reset=False)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Open Ad Ripper — Rip, Script & Auto-Edit",
    version=__version__,
    description="Self-hosted DTC ad ripper, beat breakdown, brand script transmutation, and MoviePy auto-edit pipeline by AI Commerce Community.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _csv_response(filename: str, headers: list[str], rows: list[list[Any]]) -> StreamingResponse:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else v for v in row])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _serialize_rip_summary(rip: Rip) -> RipSummaryOut:
    scenes = sorted(rip.scenes, key=lambda s: s.scene_index)
    beats = sorted(rip.beats, key=lambda b: b.beat_index)
    return RipSummaryOut(
        id=rip.id,
        title=rip.title,
        source_url=rip.source_url,
        source_platform=rip.source_platform,
        brand_category=rip.brand_category,
        advertiser_name=rip.advertiser_name,
        hook_text=rip.hook_text,
        hook_score=rip.hook_score,
        duration_sec=rip.duration_sec,
        aspect_ratio=rip.aspect_ratio,
        width=rip.width,
        height=rip.height,
        fps=rip.fps,
        status=rip.status,
        error_message=rip.error_message,
        video_url=to_media_url(rip.video_path),
        thumbnail_url=to_media_url(rip.thumbnail_path),
        transcript_engine=rip.transcript_engine,
        llm_engine=rip.llm_engine,
        days_active=rip.days_active,
        est_spend_tier=rip.est_spend_tier,
        scene_count=len(scenes),
        beat_count=len(beats),
        script_count=len(rip.scripts),
        beats_preview=[
            {
                "beat_type": b.beat_type,
                "start_sec": b.start_sec,
                "end_sec": b.end_sec,
                "duration_sec": b.duration_sec,
            }
            for b in beats
        ],
        scene_thumbnails=[
            u for u in (to_media_url(s.thumbnail_path) for s in scenes[:5]) if u
        ],
        is_demo=rip.is_demo,
        created_at=rip.created_at,
    )


def _serialize_script_summary(script: Script) -> ScriptSummaryOut:
    return ScriptSummaryOut(
        id=script.id,
        rip_id=script.rip_id,
        rip_title=script.rip.title if script.rip else None,
        brand_profile_id=script.brand_profile_id,
        brand_profile_name=script.brand_profile.name if script.brand_profile else None,
        title=script.title,
        angle=script.angle,
        tone=script.tone,
        total_duration_sec=script.total_duration_sec,
        llm_engine=script.llm_engine,
        hook_variant=script.hook_variant,
        compliance_notes=script.compliance_notes,
        is_demo=script.is_demo,
        created_at=script.created_at,
        shot_count=len(script.shot_list),
        render_count=len(script.render_jobs),
    )


def _serialize_render_job(job: RenderJob) -> RenderJobOut:
    script = job.script
    brand_name = script.brand_profile.name if (script and script.brand_profile) else None
    return RenderJobOut(
        id=job.id,
        script_id=job.script_id,
        script_title=script.title if script else None,
        brand_profile_name=brand_name,
        status=job.status,
        progress_pct=job.progress_pct,
        stage=job.stage,
        caption_style=job.caption_style,
        aspect_ratios=job.aspect_ratios or ["9:16"],
        remove_silence=job.remove_silence,
        silence_removed_sec=job.silence_removed_sec,
        silence_engine=job.silence_engine,
        input_clips=job.input_clips or [],
        output_files=job.output_files or [],
        error_message=job.error_message,
        is_demo=job.is_demo,
        created_at=job.created_at,
        updated_at=job.updated_at,
        completed_at=job.completed_at,
    )


# ── Health & Dashboard ──────────────────────────────────────────────────


@app.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict[str, Any]:
    settings = get_settings()
    has_demo_rows = db.query(Rip).filter(Rip.is_demo.is_(True)).count() > 0
    mode = settings.effective_mode
    return {
        "status": "ok",
        "app": "Open Ad Ripper",
        "version": __version__,
        "mode": mode,
        "demo_data_loaded": has_demo_rows,
        "port": settings.port,
        "counts": {
            "rips": db.query(Rip).count(),
            "scripts": db.query(Script).count(),
            "render_jobs": db.query(RenderJob).count(),
            "brand_profiles": db.query(BrandProfile).count(),
        },
        "integrations": get_integrations_status(settings),
    }


@app.get("/api/dashboard")
def get_dashboard(db: Session = Depends(get_db)) -> dict[str, Any]:
    rips = (
        db.query(Rip)
        .options(selectinload(Rip.scenes), selectinload(Rip.beats), selectinload(Rip.scripts))
        .order_by(desc(Rip.created_at))
        .all()
    )
    scripts = db.query(Script).all()
    jobs = db.query(RenderJob).all()
    brands = db.query(BrandProfile).all()

    total_rips = len(rips)
    avg_hook_score = round(sum(r.hook_score for r in rips) / total_rips, 1) if total_rips else 0.0
    avg_duration = round(sum(r.duration_sec for r in rips) / total_rips, 1) if total_rips else 0.0
    completed_renders = sum(1 for j in jobs if j.status == "completed")
    total_silence_cut = round(sum(j.silence_removed_sec for j in jobs), 2)

    # Beat duration breakdown across all ripped ads
    beat_totals: dict[str, list[float]] = {k: [] for k in ["hook", "problem", "proof", "offer", "cta"]}
    for r in rips:
        for b in r.beats:
            if b.beat_type in beat_totals:
                beat_totals[b.beat_type].append(b.duration_sec)

    beat_avg_chart = [
        {
            "beat_type": k,
            "label": BEAT_TYPE_META[k]["label"],
            "avg_sec": round(sum(vals) / len(vals), 2) if vals else 0.0,
            "count": len(vals),
            "color": BEAT_TYPE_META[k]["color"],
        }
        for k, vals in beat_totals.items()
    ]

    # Category distribution & hook score chart
    cat_map: dict[str, dict[str, Any]] = {}
    for r in rips:
        entry = cat_map.setdefault(
            r.brand_category,
            {"category": r.brand_category, "rips": 0, "hook_sum": 0, "days_sum": 0},
        )
        entry["rips"] += 1
        entry["hook_sum"] += r.hook_score
        entry["days_sum"] += r.days_active

    category_chart = [
        {
            "category": c["category"],
            "rips": c["rips"],
            "avg_hook_score": round(c["hook_sum"] / c["rips"], 1),
            "avg_days_active": round(c["days_sum"] / c["rips"], 1),
        }
        for c in cat_map.values()
    ]

    # Hook score vs duration per rip
    rip_performance = [
        {
            "id": r.id,
            "name": r.advertiser_name[:18],
            "title": r.title,
            "hook_score": r.hook_score,
            "duration_sec": r.duration_sec,
            "days_active": r.days_active,
            "scenes": len(r.scenes),
        }
        for r in rips
    ]

    return {
        "kpis": {
            "total_rips": total_rips,
            "total_scripts": len(scripts),
            "completed_renders": completed_renders,
            "total_render_jobs": len(jobs),
            "brand_profiles": len(brands),
            "avg_hook_score": avg_hook_score,
            "avg_duration_sec": avg_duration,
            "total_silence_cut_sec": total_silence_cut,
        },
        "beat_avg_chart": beat_avg_chart,
        "category_chart": category_chart,
        "rip_performance": rip_performance,
        "recent_rips": [_serialize_rip_summary(r).model_dump() for r in rips[:8]],
    }


# ── Presets ─────────────────────────────────────────────────────────────


@app.get("/api/presets")
def get_presets() -> dict[str, Any]:
    return {
        "caption_styles": list(CAPTION_STYLES.values()),
        "aspect_ratios": list(ASPECT_RATIO_PRESETS.values()),
        "beat_types": BEAT_TYPE_META,
    }


# ── Rips ────────────────────────────────────────────────────────────────


@app.post("/api/rip", response_model=RipDetailOut)
def create_rip(payload: RipRequest, db: Session = Depends(get_db)) -> RipDetailOut:
    try:
        rip = run_rip_pipeline(
            db=db,
            url=payload.url.strip(),
            title=payload.title,
            brand_category=payload.brand_category,
            advertiser_name=payload.advertiser_name,
            use_demo_synthetic=payload.use_demo_synthetic,
        )
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Rip pipeline error: {exc}") from exc
    return get_rip_detail(rip.id, db)


@app.get("/api/rips", response_model=list[RipSummaryOut])
def list_rips(
    search: str = Query(default=""),
    category: str = Query(default=""),
    platform: str = Query(default=""),
    sort_by: str = Query(default="created_at"),
    sort_dir: str = Query(default="desc"),
    db: Session = Depends(get_db),
) -> list[RipSummaryOut]:
    query = db.query(Rip).options(
        selectinload(Rip.scenes), selectinload(Rip.beats), selectinload(Rip.scripts)
    )
    if category and category != "all":
        query = query.filter(Rip.brand_category == category)
    if platform and platform != "all":
        query = query.filter(Rip.source_platform == platform)

    sort_col_map = {
        "created_at": Rip.created_at,
        "hook_score": Rip.hook_score,
        "duration_sec": Rip.duration_sec,
        "days_active": Rip.days_active,
        "title": Rip.title,
    }
    col = sort_col_map.get(sort_by, Rip.created_at)
    query = query.order_by(asc(col) if sort_dir == "asc" else desc(col))
    rows = query.all()

    if search.strip():
        needle = search.strip().lower()
        rows = [
            r
            for r in rows
            if needle in r.title.lower()
            or needle in r.hook_text.lower()
            or needle in r.advertiser_name.lower()
            or needle in r.brand_category.lower()
        ]
    return [_serialize_rip_summary(r) for r in rows]


@app.get("/api/rips/export.csv")
def export_rips_csv(db: Session = Depends(get_db)) -> StreamingResponse:
    rips = (
        db.query(Rip)
        .options(selectinload(Rip.scenes), selectinload(Rip.beats), selectinload(Rip.scripts))
        .order_by(desc(Rip.created_at))
        .all()
    )
    headers = [
        "id",
        "title",
        "advertiser_name",
        "brand_category",
        "source_platform",
        "source_url",
        "hook_score",
        "duration_sec",
        "days_active",
        "est_spend_tier",
        "scene_count",
        "beat_count",
        "script_count",
        "hook_text",
        "transcript_engine",
        "llm_engine",
    ]
    rows = [
        [
            r.id,
            r.title,
            r.advertiser_name,
            r.brand_category,
            r.source_platform,
            r.source_url,
            r.hook_score,
            r.duration_sec,
            r.days_active,
            r.est_spend_tier,
            len(r.scenes),
            len(r.beats),
            len(r.scripts),
            r.hook_text,
            r.transcript_engine,
            r.llm_engine,
        ]
        for r in rips
    ]
    return _csv_response("open-ad-ripper-rips.csv", headers, rows)


@app.get("/api/rips/{rip_id}", response_model=RipDetailOut)
def get_rip_detail(rip_id: int, db: Session = Depends(get_db)) -> RipDetailOut:
    rip = (
        db.query(Rip)
        .options(
            selectinload(Rip.scenes),
            selectinload(Rip.words),
            selectinload(Rip.beats),
            selectinload(Rip.scripts).selectinload(Script.brand_profile),
            selectinload(Rip.scripts).selectinload(Script.shot_list),
            selectinload(Rip.scripts).selectinload(Script.render_jobs),
        )
        .filter(Rip.id == rip_id)
        .first()
    )
    if not rip:
        raise HTTPException(status_code=404, detail="Rip not found")

    summary = _serialize_rip_summary(rip)
    scenes_out = [
        SceneOut(
            id=s.id,
            scene_index=s.scene_index,
            start_sec=s.start_sec,
            end_sec=s.end_sec,
            duration_sec=s.duration_sec,
            thumbnail_path=s.thumbnail_path,
            thumbnail_url=to_media_url(s.thumbnail_path),
            visual_summary=s.visual_summary,
            dominant_color=s.dominant_color,
        )
        for s in sorted(rip.scenes, key=lambda x: x.scene_index)
    ]
    words_out = [WordOut.model_validate(w) for w in sorted(rip.words, key=lambda x: x.word_index)]
    beats_out = [BeatOut.model_validate(b) for b in sorted(rip.beats, key=lambda x: x.beat_index)]
    scripts_out = [_serialize_script_summary(sc) for sc in rip.scripts]

    return RipDetailOut(
        **summary.model_dump(),
        transcript_text=rip.transcript_text,
        scenes=scenes_out,
        words=words_out,
        beats=beats_out,
        scripts=scripts_out,
    )


@app.get("/api/rips/{rip_id}/beats.csv")
def export_rip_beats_csv(rip_id: int, db: Session = Depends(get_db)) -> StreamingResponse:
    rip = db.query(Rip).options(selectinload(Rip.beats)).filter(Rip.id == rip_id).first()
    if not rip:
        raise HTTPException(status_code=404, detail="Rip not found")
    headers = [
        "beat_index",
        "beat_type",
        "start_sec",
        "end_sec",
        "duration_sec",
        "on_screen_text",
        "spoken_text",
        "visual_direction",
        "pacing_notes",
    ]
    rows = [
        [
            b.beat_index + 1,
            b.beat_type,
            b.start_sec,
            b.end_sec,
            b.duration_sec,
            b.on_screen_text,
            b.spoken_text,
            b.visual_direction,
            b.pacing_notes,
        ]
        for b in sorted(rip.beats, key=lambda x: x.beat_index)
    ]
    return _csv_response(f"rip-{rip_id}-beats.csv", headers, rows)


@app.get("/api/rips/{rip_id}/export.json")
def export_rip_json(rip_id: int, db: Session = Depends(get_db)) -> JSONResponse:
    detail = get_rip_detail(rip_id, db)
    return JSONResponse(
        content=detail.model_dump(mode="json"),
        headers={"Content-Disposition": f'attachment; filename="open-ad-ripper-rip-{rip_id}.json"'},
    )


@app.delete("/api/rips/{rip_id}")
def delete_rip(rip_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    rip = db.get(Rip, rip_id)
    if not rip:
        raise HTTPException(status_code=404, detail="Rip not found")
    db.delete(rip)
    db.commit()
    return {"deleted": True, "id": rip_id}


# ── Transmute & Scripts ─────────────────────────────────────────────────


@app.post("/api/transmute", response_model=ScriptDetailOut)
def transmute_ad(payload: TransmuteRequest, db: Session = Depends(get_db)) -> ScriptDetailOut:
    try:
        script = run_transmute_pipeline(
            db=db,
            rip_id=payload.rip_id,
            brand_profile_id=payload.brand_profile_id,
            angle=payload.angle,
            tone_override=payload.tone_override,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return get_script_detail(script.id, db)


@app.get("/api/scripts", response_model=list[ScriptSummaryOut])
def list_scripts(
    rip_id: int | None = Query(default=None),
    brand_profile_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[ScriptSummaryOut]:
    query = db.query(Script).options(
        selectinload(Script.rip),
        selectinload(Script.brand_profile),
        selectinload(Script.shot_list),
        selectinload(Script.render_jobs),
    )
    if rip_id is not None:
        query = query.filter(Script.rip_id == rip_id)
    if brand_profile_id is not None:
        query = query.filter(Script.brand_profile_id == brand_profile_id)
    rows = query.order_by(desc(Script.created_at)).all()
    return [_serialize_script_summary(s) for s in rows]


@app.get("/api/scripts/export.csv")
def export_scripts_csv(db: Session = Depends(get_db)) -> StreamingResponse:
    scripts = (
        db.query(Script)
        .options(selectinload(Script.rip), selectinload(Script.brand_profile), selectinload(Script.shot_list))
        .order_by(desc(Script.created_at))
        .all()
    )
    headers = [
        "id",
        "title",
        "brand_profile",
        "source_rip",
        "angle",
        "tone",
        "total_duration_sec",
        "shot_count",
        "llm_engine",
        "hook_variant",
        "full_voiceover",
    ]
    rows = [
        [
            s.id,
            s.title,
            s.brand_profile.name if s.brand_profile else "",
            s.rip.title if s.rip else "",
            s.angle,
            s.tone,
            s.total_duration_sec,
            len(s.shot_list),
            s.llm_engine,
            s.hook_variant,
            s.full_voiceover,
        ]
        for s in scripts
    ]
    return _csv_response("open-ad-ripper-scripts.csv", headers, rows)


@app.get("/api/scripts/{script_id}", response_model=ScriptDetailOut)
def get_script_detail(script_id: int, db: Session = Depends(get_db)) -> ScriptDetailOut:
    script = (
        db.query(Script)
        .options(
            selectinload(Script.rip).selectinload(Rip.beats),
            selectinload(Script.brand_profile),
            selectinload(Script.shot_list),
            selectinload(Script.render_jobs),
        )
        .filter(Script.id == script_id)
        .first()
    )
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")

    summary = _serialize_script_summary(script)
    orig_beats = (
        [BeatOut.model_validate(b) for b in sorted(script.rip.beats, key=lambda x: x.beat_index)]
        if script.rip
        else []
    )
    shots = [ShotListItemOut.model_validate(sh) for sh in sorted(script.shot_list, key=lambda x: x.shot_index)]
    return ScriptDetailOut(
        **summary.model_dump(),
        beats_json=script.beats_json or [],
        full_voiceover=script.full_voiceover,
        shot_list=shots,
        original_beats=orig_beats,
    )


@app.get("/api/scripts/{script_id}/shot-list.csv")
def export_shot_list_csv(script_id: int, db: Session = Depends(get_db)) -> StreamingResponse:
    script = db.query(Script).options(selectinload(Script.shot_list)).filter(Script.id == script_id).first()
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")
    headers = [
        "shot_index",
        "beat_type",
        "start_sec",
        "end_sec",
        "duration_sec",
        "shot_type",
        "visual_action",
        "on_screen_text",
        "audio_vo",
        "seedance_prompt",
        "broll_notes",
    ]
    rows = [
        [
            sh.shot_index + 1,
            sh.beat_type,
            sh.start_sec,
            sh.end_sec,
            sh.duration_sec,
            sh.shot_type,
            sh.visual_action,
            sh.on_screen_text,
            sh.audio_vo,
            sh.seedance_prompt,
            sh.broll_notes,
        ]
        for sh in sorted(script.shot_list, key=lambda x: x.shot_index)
    ]
    return _csv_response(f"script-{script_id}-shot-list.csv", headers, rows)


@app.get("/api/scripts/{script_id}/export.json")
def export_script_json(script_id: int, db: Session = Depends(get_db)) -> JSONResponse:
    detail = get_script_detail(script_id, db)
    return JSONResponse(
        content=detail.model_dump(mode="json"),
        headers={"Content-Disposition": f'attachment; filename="open-ad-ripper-script-{script_id}.json"'},
    )


@app.delete("/api/scripts/{script_id}")
def delete_script(script_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    script = db.get(Script, script_id)
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")
    db.delete(script)
    db.commit()
    return {"deleted": True, "id": script_id}


# ── Assemble & Render Queue ─────────────────────────────────────────────


@app.post("/api/assemble", response_model=RenderJobOut)
def assemble_ad(payload: AssembleRequest, db: Session = Depends(get_db)) -> RenderJobOut:
    try:
        job = enqueue_render_job(
            db=db,
            script_id=payload.script_id,
            clip_paths=payload.clip_paths,
            use_demo=payload.use_demo,
            caption_style=payload.caption_style,
            aspect_ratios=payload.aspect_ratios,
            remove_silence=payload.remove_silence,
            sync_render=payload.sync_render,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return get_render_job(job.id, db)


@app.get("/api/renders", response_model=list[RenderJobOut])
def list_render_jobs(db: Session = Depends(get_db)) -> list[RenderJobOut]:
    jobs = (
        db.query(RenderJob)
        .options(selectinload(RenderJob.script).selectinload(Script.brand_profile))
        .order_by(desc(RenderJob.created_at))
        .all()
    )
    return [_serialize_render_job(j) for j in jobs]


@app.get("/api/renders/export.csv")
def export_renders_csv(db: Session = Depends(get_db)) -> StreamingResponse:
    jobs = (
        db.query(RenderJob)
        .options(selectinload(RenderJob.script).selectinload(Script.brand_profile))
        .order_by(desc(RenderJob.created_at))
        .all()
    )
    headers = [
        "job_id",
        "script_id",
        "script_title",
        "brand_profile",
        "status",
        "progress_pct",
        "caption_style",
        "aspect_ratios",
        "silence_removed_sec",
        "silence_engine",
        "outputs_count",
        "created_at",
    ]
    rows = [
        [
            j.id,
            j.script_id,
            j.script.title if j.script else "",
            j.script.brand_profile.name if (j.script and j.script.brand_profile) else "",
            j.status,
            j.progress_pct,
            j.caption_style,
            ",".join(j.aspect_ratios or []),
            j.silence_removed_sec,
            j.silence_engine,
            len(j.output_files or []),
            j.created_at.isoformat() if j.created_at else "",
        ]
        for j in jobs
    ]
    return _csv_response("open-ad-ripper-renders.csv", headers, rows)


@app.get("/api/render/{job_id}", response_model=RenderJobOut)
def get_render_job(job_id: int, db: Session = Depends(get_db)) -> RenderJobOut:
    job = (
        db.query(RenderJob)
        .options(selectinload(RenderJob.script).selectinload(Script.brand_profile))
        .filter(RenderJob.id == job_id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="Render job not found")
    return _serialize_render_job(job)


@app.delete("/api/render/{job_id}")
def delete_render_job(job_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    job = db.get(RenderJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Render job not found")
    db.delete(job)
    db.commit()
    return {"deleted": True, "id": job_id}


@app.get("/api/render/{job_id}/download")
def download_render_output(
    job_id: int,
    aspect_ratio: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> FileResponse:
    job = db.get(RenderJob, job_id)
    if not job or not job.output_files:
        raise HTTPException(status_code=404, detail="Rendered output not available")

    if aspect_ratio:
        chosen = next((f for f in job.output_files if f.get("aspect_ratio") == aspect_ratio), None)
        if not chosen:
            raise HTTPException(
                status_code=404,
                detail=f"Aspect ratio '{aspect_ratio}' not found for render job {job_id}",
            )
    else:
        chosen = job.output_files[0]

    rel_path = chosen.get("path")
    if not rel_path:
        raise HTTPException(status_code=404, detail="Output file missing")

    media_root = get_settings().media_path.resolve()
    full_path = (media_root / rel_path).resolve()
    if not full_path.is_relative_to(media_root) or not full_path.is_file():
        raise HTTPException(status_code=404, detail="Rendered MP4 not found on disk")

    resolved_ratio = str(chosen.get("aspect_ratio") or "9:16")
    return FileResponse(
        path=str(full_path),
        media_type="video/mp4",
        filename=f"open-ad-ripper-job-{job_id}-{resolved_ratio.replace(':', 'x')}.mp4",
    )


# ── Brand Profiles ──────────────────────────────────────────────────────


@app.get("/api/brand-profiles", response_model=list[BrandProfileOut])
def list_brand_profiles(db: Session = Depends(get_db)) -> list[BrandProfileOut]:
    rows = db.query(BrandProfile).order_by(asc(BrandProfile.id)).all()
    return [BrandProfileOut.model_validate(r) for r in rows]


@app.get("/api/brand-profiles/export.csv")
def export_brand_profiles_csv(db: Session = Depends(get_db)) -> StreamingResponse:
    rows_db = db.query(BrandProfile).order_by(asc(BrandProfile.id)).all()
    headers = [
        "id",
        "name",
        "category",
        "product",
        "audience",
        "usps",
        "offer",
        "tone",
        "banned_claims",
        "cta_default",
        "website_url",
    ]
    rows = [
        [
            b.id,
            b.name,
            b.category,
            b.product,
            b.audience,
            " | ".join(b.usps or []),
            b.offer,
            b.tone,
            " | ".join(b.banned_claims or []),
            b.cta_default,
            b.website_url,
        ]
        for b in rows_db
    ]
    return _csv_response("open-ad-ripper-brand-profiles.csv", headers, rows)


@app.post("/api/brand-profiles", response_model=BrandProfileOut)
def create_brand_profile(payload: BrandProfileCreate, db: Session = Depends(get_db)) -> BrandProfileOut:
    bp = BrandProfile(**payload.model_dump(), is_demo=False)
    db.add(bp)
    db.commit()
    db.refresh(bp)
    return BrandProfileOut.model_validate(bp)


@app.put("/api/brand-profiles/{profile_id}", response_model=BrandProfileOut)
def update_brand_profile(
    profile_id: int, payload: BrandProfileUpdate, db: Session = Depends(get_db)
) -> BrandProfileOut:
    bp = db.get(BrandProfile, profile_id)
    if not bp:
        raise HTTPException(status_code=404, detail="Brand profile not found")
    updates = payload.model_dump(exclude_unset=True)
    null_fields = [k for k, v in updates.items() if v is None]
    if null_fields:
        raise HTTPException(
            status_code=422,
            detail=f"Fields cannot be null: {', '.join(null_fields)}",
        )
    for k, v in updates.items():
        setattr(bp, k, v)
    db.commit()
    db.refresh(bp)
    return BrandProfileOut.model_validate(bp)


@app.delete("/api/brand-profiles/{profile_id}")
def delete_brand_profile(profile_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    bp = db.get(BrandProfile, profile_id)
    if not bp:
        raise HTTPException(status_code=404, detail="Brand profile not found")
    db.delete(bp)
    db.commit()
    return {"deleted": True, "id": profile_id}


# ── Settings & Demo Reset ───────────────────────────────────────────────


@app.get("/api/settings")
def get_settings_api() -> dict[str, Any]:
    settings = get_settings()
    return {
        "mode": settings.effective_mode,
        "env": get_masked_env_values(),
        "integrations": get_integrations_status(settings),
    }


@app.post("/api/settings")
def update_settings_api(payload: SettingsUpdateRequest) -> dict[str, Any]:
    try:
        settings = save_env_updates(payload.updates)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "saved": True,
        "mode": settings.effective_mode,
        "env": get_masked_env_values(),
        "integrations": get_integrations_status(settings),
    }


@app.post("/api/demo/reset")
def reset_demo_api(db: Session = Depends(get_db)) -> dict[str, Any]:
    counts = seed_demo_data(db, force_reset=True)
    return {"reset": True, "counts": counts}


# ── Safe Local Media Serving ────────────────────────────────────────────


@app.get("/api/media/{rel_path:path}")
def serve_media_file(rel_path: str) -> FileResponse:
    media_root = get_settings().media_path.resolve()
    target = (media_root / rel_path).resolve()
    if not target.is_relative_to(media_root) or not target.is_file():
        raise HTTPException(status_code=404, detail="Media asset not found")
    return FileResponse(str(target))


# ── Frontend Static SPA Serving (./web/dist) ────────────────────────────

WEB_DIST = ROOT_DIR / "web" / "dist"
if (WEB_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(WEB_DIST / "assets")), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse({"detail": "Not found"}, status_code=404)
    if WEB_DIST.exists():
        dist_root = WEB_DIST.resolve()
        candidate = (dist_root / full_path).resolve()
        if full_path and candidate.is_relative_to(dist_root) and candidate.is_file():
            return FileResponse(str(candidate))
        index_html = WEB_DIST / "index.html"
        if index_html.exists():
            return FileResponse(str(index_html))
    return JSONResponse(
        {
            "status": "ok",
            "message": "Open Ad Ripper API is running. Build frontend with `cd web && npm install && npm run build`.",
        }
    )
