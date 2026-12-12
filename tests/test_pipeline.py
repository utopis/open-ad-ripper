"""Core pipeline unit & integration tests: synthetic FFmpeg -> PySceneDetect -> LLM fallback -> silence cut -> MoviePy v2."""

from __future__ import annotations

from pathlib import Path

from app.adapters.assembler import assemble_video_variants
from app.adapters.auto_editor import cut_silences
from app.adapters.llm import breakdown_ad_beats, transmute_beats_for_brand
from app.adapters.scenedetect_adapter import detect_scenes
from app.adapters.synthetic import SYNTHETIC_DEMO_SCENES, generate_synthetic_demo_video
from app.adapters.transcriber import build_fallback_transcript


def test_real_local_media_pipeline_end_to_end(tmp_path: Path) -> None:
    """Verify real FFmpeg generation, PySceneDetect cut detection, silence cutting, and MoviePy v2 rendering."""
    video_path = tmp_path / "synthetic_test.mp4"
    thumbs_dir = tmp_path / "thumbs"
    renders_dir = tmp_path / "renders"

    # 1. Generate real 5-scene synthetic 9:16 video
    generate_synthetic_demo_video(video_path, scenes=SYNTHETIC_DEMO_SCENES)
    assert video_path.exists()
    assert video_path.stat().st_size > 10_000

    # 2. Run REAL PySceneDetect ContentDetector + thumbnail extraction
    scenes, probe = detect_scenes(video_path, thumbs_dir)
    assert len(scenes) >= 4
    assert probe.width == 270
    assert probe.height == 480
    assert probe.aspect_ratio == "9:16"
    assert all(s.thumbnail_path and s.thumbnail_path.exists() for s in scenes)

    # 3. Deterministic word-level transcript fallback
    scene_dicts = [
        {
            "scene_index": s.scene_index,
            "start_sec": s.start_sec,
            "end_sec": s.end_sec,
            "duration_sec": s.duration_sec,
            "visual_summary": s.visual_summary,
        }
        for s in scenes
    ]
    transcript = build_fallback_transcript(scene_dicts)
    assert len(transcript.words) >= 25
    assert transcript.engine == "deterministic-fallback"

    # 4. Beat breakdown (hook/problem/proof/offer/cta)
    words_dicts = [
        {"word_index": w.word_index, "text": w.text, "start_sec": w.start_sec, "end_sec": w.end_sec}
        for w in transcript.words
    ]
    beats, hook_score, engine = breakdown_ad_beats(scene_dicts, words_dicts, title="Test Ad")
    assert len(beats) == len(scenes)
    assert beats[0]["beat_type"] == "hook"
    assert beats[-1]["beat_type"] == "cta"
    assert 60 <= hook_score <= 99
    assert engine == "rule-based-fallback"

    # 5. Transmute respecting banned claims & preserving beat timings
    brand = {
        "name": "Aurelia Cove",
        "product": "18k PVD Waterproof Chain",
        "audience": "Daily swimmers and gym-goers",
        "usps": ["Vacuum-bonded 18k gold PVD", "Zero tarnish in ocean or shower"],
        "offer": "Buy 2 Get 1 Free",
        "tone": "Direct luxury UGC",
        "banned_claims": ["solid 24k gold", "indestructible"],
        "cta_default": "Shop Aurelia Cove now",
    }
    transmuted, _ = transmute_beats_for_brand(beats, brand, rip_title="Test Ad")
    assert len(transmuted["beats"]) == len(beats)
    assert len(transmuted["shot_list"]) == len(beats)
    assert transmuted["beats"][0]["start_sec"] == beats[0]["start_sec"]
    assert "solid 24k gold" not in transmuted["full_voiceover"].lower()
    assert all(shot["seedance_prompt"] for shot in transmuted["shot_list"])

    # 6. Silence removal (auto-editor or FFmpeg silencedetect fallback)
    trimmed_path = tmp_path / "trimmed.mp4"
    ae_res = cut_silences(video_path, trimmed_path)
    assert ae_res.output_path.exists()
    assert ae_res.silence_removed_sec > 0.5
    assert ae_res.edited_duration_sec < ae_res.original_duration_sec

    # 7. Real MoviePy v2 assembly with burned-in word-highlighted captions
    variants = assemble_video_variants(
        input_clip_paths=[ae_res.output_path],
        beats=transmuted["beats"],
        output_dir=renders_dir,
        job_slug="unit_test",
        brand_name="Aurelia Cove",
        cta_text="Shop Now",
        caption_style_id="high-contrast-gold",
        aspect_ratios=["9:16"],
        low_res_demo=True,
    )
    assert len(variants) == 1
    assert variants[0].path.exists()
    assert variants[0].size_bytes > 10_000
    assert variants[0].aspect_ratio == "9:16"
