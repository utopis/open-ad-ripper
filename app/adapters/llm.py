"""LLM adapters for beat breakdown & brand transmutation: Ollama HTTP, Anthropic, Gemini, and deterministic fallback."""

from __future__ import annotations

import json
import re
from typing import Any

import httpx

from app.config import get_settings

BEAT_SEQUENCE = ["hook", "problem", "proof", "offer", "cta"]


def _extract_json_block(raw: str) -> dict[str, Any] | None:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                return None
    return None


def _call_ollama_json(system_prompt: str, user_prompt: str) -> tuple[dict[str, Any] | None, str]:
    settings = get_settings()
    if not settings.ollama_enabled:
        return None, ""
    url = f"{settings.ollama_host.rstrip('/')}/api/chat"
    payload = {
        "model": settings.ollama_model,
        "format": "json",
        "stream": False,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    try:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            content = data.get("message", {}).get("content", "")
            parsed = _extract_json_block(content)
            if parsed:
                return parsed, f"ollama/{settings.ollama_model}"
    except Exception:
        return None, ""
    return None, ""


def _call_anthropic_json(system_prompt: str, user_prompt: str) -> tuple[dict[str, Any] | None, str]:
    settings = get_settings()
    if not settings.anthropic_api_key.strip():
        return None, ""
    headers = {
        "x-api-key": settings.anthropic_api_key.strip(),
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
    }
    payload = {
        "model": settings.anthropic_model,
        "max_tokens": 2200,
        "system": system_prompt + "\nReturn strictly valid JSON with no markdown prose.",
        "messages": [{"role": "user", "content": user_prompt}],
    }
    try:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post("https://api.anthropic.com/v1/messages", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            blocks = data.get("content", [])
            content = "".join(b.get("text", "") for b in blocks if b.get("type") == "text")
            parsed = _extract_json_block(content)
            if parsed:
                return parsed, f"anthropic/{settings.anthropic_model}"
    except Exception:
        return None, ""
    return None, ""


def _call_gemini_json(system_prompt: str, user_prompt: str) -> tuple[dict[str, Any] | None, str]:
    settings = get_settings()
    if not settings.gemini_api_key.strip():
        return None, ""
    model = settings.gemini_model
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={settings.gemini_api_key.strip()}"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"parts": [{"text": user_prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    try:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                content = "".join(p.get("text", "") for p in parts)
                parsed = _extract_json_block(content)
                if parsed:
                    return parsed, f"gemini/{model}"
    except Exception:
        return None, ""
    return None, ""


def call_configured_llm_json(system_prompt: str, user_prompt: str) -> tuple[dict[str, Any] | None, str]:
    """Attempt Anthropic -> Gemini -> Ollama based on configured env keys; never calls external APIs if unset."""
    for fn in (_call_anthropic_json, _call_gemini_json, _call_ollama_json):
        parsed, engine = fn(system_prompt, user_prompt)
        if parsed is not None:
            return parsed, engine
    return None, "rule-based-fallback"


def _assign_beat_types(scene_count: int) -> list[str]:
    if scene_count <= 0:
        return ["hook"]
    if scene_count == 1:
        return ["hook"]
    if scene_count == 2:
        return ["hook", "cta"]
    if scene_count == 3:
        return ["hook", "proof", "cta"]
    if scene_count == 4:
        return ["hook", "problem", "proof", "cta"]
    if scene_count == 5:
        return ["hook", "problem", "proof", "offer", "cta"]
    # For >5 scenes, keep hook first, cta last, distribute problem/proof/offer in middle
    types = ["hook"]
    mid_count = scene_count - 2
    for i in range(mid_count):
        ratio = i / max(1, mid_count)
        if ratio < 0.28:
            types.append("problem")
        elif ratio < 0.72:
            types.append("proof")
        else:
            types.append("offer")
    types.append("cta")
    return types


def breakdown_ad_beats(
    scenes: list[dict[str, Any]],
    words: list[dict[str, Any]],
    title: str = "",
    category: str = "DTC Ecommerce",
    force_fallback: bool = False,
) -> tuple[list[dict[str, Any]], int, str]:
    """Step 1 (LLM): Map words onto detected scenes into {hook, problem, proof, offer, cta} beats."""
    system_prompt = (
        "You are a senior 8-figure DTC creative strategist. Map the detected scenes and word-level "
        "transcript into structured performance-ad beats: hook, problem, proof, offer, cta. "
        "Keep exact start_sec and end_sec timings. Return JSON: "
        '{"hook_score": 88, "beats": [{"beat_type": "hook", "start_sec": 0.0, "end_sec": 3.0, '
        '"spoken_text": "...", "on_screen_text": "...", "visual_direction": "...", "pacing_notes": "..."}]}'
    )
    user_prompt = json.dumps(
        {
            "title": title,
            "category": category,
            "scenes": [
                {
                    "scene_index": s["scene_index"],
                    "start_sec": s["start_sec"],
                    "end_sec": s["end_sec"],
                    "visual_summary": s.get("visual_summary", ""),
                }
                for s in scenes
            ],
            "transcript_words": words[:250],
        }
    )

    parsed, engine = (None, "rule-based-fallback") if force_fallback else call_configured_llm_json(system_prompt, user_prompt)
    if parsed and isinstance(parsed.get("beats"), list) and parsed["beats"]:
        clean_beats: list[dict[str, Any]] = []
        for idx, b in enumerate(parsed["beats"]):
            start_s = round(float(b.get("start_sec", 0.0)), 2)
            end_s = round(float(b.get("end_sec", start_s + 2.5)), 2)
            b_type = str(b.get("beat_type", "proof")).lower()
            if b_type not in BEAT_SEQUENCE:
                b_type = BEAT_SEQUENCE[min(idx, len(BEAT_SEQUENCE) - 1)]
            clean_beats.append(
                {
                    "beat_index": idx,
                    "beat_type": b_type,
                    "start_sec": start_s,
                    "end_sec": end_s,
                    "duration_sec": round(max(0.2, end_s - start_s), 2),
                    "spoken_text": str(b.get("spoken_text", "")).strip(),
                    "on_screen_text": str(b.get("on_screen_text", "")).strip()[:240],
                    "visual_direction": str(b.get("visual_direction", "")).strip(),
                    "pacing_notes": str(b.get("pacing_notes", "Fast cut pacing")).strip()[:200],
                }
            )
        hook_score = max(55, min(99, int(parsed.get("hook_score", 88))))
        return clean_beats, hook_score, engine

    # Deterministic rule-based fallback mapping words directly onto PySceneDetect scene boundaries
    beat_types = _assign_beat_types(len(scenes))
    pacing_by_type = {
        "hook": "0–3s thumb-stop pattern interrupt; bold kinetic caption on frame 1",
        "problem": "Relatable agitation; tight jump-cuts every 1.2s",
        "proof": "Visual demonstration + macro texture proof; keep hands/product centered",
        "offer": "Stack value & risk reversal clearly inside 9:16 safe zone",
        "cta": "Single clear directional CTA with visual arrow to Shop button",
    }
    direction_by_type = {
        "hook": "Macro visual contrast + immediate spoken pattern interrupt",
        "problem": "Close-up showing common failure mode of legacy alternatives",
        "proof": "Live durability/results proof shot in bright natural light",
        "offer": "Bundle unboxing flat-lay + animated guarantee callout",
        "cta": "Lifestyle hero shot with crisp brand end-card overlay",
    }

    beats: list[dict[str, Any]] = []
    for idx, sc in enumerate(scenes):
        s_start = round(float(sc["start_sec"]), 2)
        s_end = round(float(sc["end_sec"]), 2)
        b_type = beat_types[idx]
        scene_words = [
            w["text"]
            for w in words
            if float(w["start_sec"]) >= s_start - 0.15 and float(w["start_sec"]) < s_end - 0.05
        ]
        spoken = " ".join(scene_words).strip()
        if not spoken:
            spoken = f"Structured {b_type} beat aligned to scene {idx + 1}."
        ost_tokens = spoken.replace(".", "").replace(",", "").split()[:5]
        on_screen = " ".join(ost_tokens).upper()

        beats.append(
            {
                "beat_index": idx,
                "beat_type": b_type,
                "start_sec": s_start,
                "end_sec": s_end,
                "duration_sec": round(max(0.2, s_end - s_start), 2),
                "spoken_text": spoken,
                "on_screen_text": on_screen,
                "visual_direction": sc.get("visual_summary") or direction_by_type[b_type],
                "pacing_notes": pacing_by_type[b_type],
            }
        )

    # Deterministic hook score from hook duration and word density
    hook_dur = beats[0]["duration_sec"] if beats else 3.0
    hook_words = len(beats[0]["spoken_text"].split()) if beats else 10
    score = 84 + (6 if 2.0 <= hook_dur <= 3.5 else 2) + (4 if 7 <= hook_words <= 15 else 1)
    return beats, min(97, score), "rule-based-fallback"


def _sanitize_banned_claims(text: str, banned_claims: list[str]) -> str:
    cleaned = text
    for claim in banned_claims:
        term = claim.strip()
        if not term:
            continue
        cleaned = re.sub(re.escape(term), "[compliant phrasing]", cleaned, flags=re.IGNORECASE)
    return cleaned


def transmute_beats_for_brand(
    original_beats: list[dict[str, Any]],
    brand_profile: dict[str, Any],
    rip_title: str,
    angle: str | None = None,
    tone_override: str | None = None,
    force_fallback: bool = False,
) -> tuple[dict[str, Any], str]:
    """Step 2 (LLM): Rewrite each beat for the brand profile keeping exact timings + Seedance shot list."""
    chosen_angle = angle or "Structural Pacing Flip · Problem-Proof-Offer"
    chosen_tone = tone_override or brand_profile.get("tone") or "Direct, high-conviction UGC"
    banned = brand_profile.get("banned_claims") or []

    system_prompt = (
        "You are an elite DTC direct-response scriptwriter & creative director. "
        "Rewrite the ad beats for the user's brand profile while strictly preserving the original "
        "start_sec, end_sec, and duration_sec pacing. NEVER copy competitor wording verbatim; create "
        "100% original copy. Avoid all banned_claims. Output JSON with keys: "
        '"title", "hook_variant", "beats" (list of {beat_index, beat_type, start_sec, end_sec, duration_sec, '
        'rewritten_spoken, rewritten_on_screen, rationale}), and "shot_list" (list of {shot_index, beat_type, '
        'start_sec, end_sec, duration_sec, shot_type, visual_action, on_screen_text, audio_vo, '
        'seedance_prompt, broll_notes}). Make every seedance_prompt cinematic with camera motion, lighting, '
        "subject action, and 9:16 vertical framing."
    )
    user_prompt = json.dumps(
        {
            "reference_title": rip_title,
            "angle": chosen_angle,
            "tone": chosen_tone,
            "brand_profile": brand_profile,
            "original_beats": original_beats,
        }
    )

    parsed, engine = (None, "rule-based-fallback") if force_fallback else call_configured_llm_json(system_prompt, user_prompt)
    if parsed and isinstance(parsed.get("beats"), list) and parsed["beats"]:
        beats_out = [b for b in parsed["beats"] if isinstance(b, dict)]
        if beats_out:
            for b in beats_out:
                b["rewritten_spoken"] = _sanitize_banned_claims(str(b.get("rewritten_spoken", "")), banned)
                b["rewritten_on_screen"] = _sanitize_banned_claims(str(b.get("rewritten_on_screen", "")), banned)
            shot_list = [s for s in (parsed.get("shot_list") or []) if isinstance(s, dict)]
            full_vo = " ".join(str(b.get("rewritten_spoken", "")).strip() for b in beats_out).strip()
            return {
                "title": str(parsed.get("title") or f"{brand_profile['name']} — {chosen_angle}")[:220],
                "angle": chosen_angle,
                "tone": chosen_tone,
                "hook_variant": str(parsed.get("hook_variant") or beats_out[0].get("rewritten_spoken", ""))[:260],
                "beats": beats_out,
                "shot_list": shot_list,
                "full_voiceover": full_vo,
            }, engine

    # Deterministic, high-signal DTC copywriting fallback customized to brand_profile
    brand_name = brand_profile.get("name", "Your Brand")
    product = brand_profile.get("product", "Flagship Product")
    audience = brand_profile.get("audience", "everyday buyers")
    usps = brand_profile.get("usps") or ["Engineered for daily performance", "Backed by 30-day guarantee"]
    offer = brand_profile.get("offer", "20% off your first bundle + free shipping")
    cta_default = brand_profile.get("cta_default", f"Shop {brand_name} today")

    usp_primary = usps[0] if len(usps) > 0 else "built to outperform legacy brands"
    usp_secondary = usps[1] if len(usps) > 1 else "built to deliver consistent everyday results"
    usp_tertiary = usps[2] if len(usps) > 2 else "crafted for effortless everyday wear"

    templates: dict[str, tuple[str, str, str, str, str]] = {
        "hook": (
            f"Still settling for overpriced basics? Here is why {brand_name}'s {product} is replacing every staple in my routine.",
            f"STOP OVERPAYING FOR {product.upper()[:24]}",
            "Pattern-interrupt opener matched to original 0–3s hook cadence",
            "Handheld Macro Opening",
            f"Vertical 9:16 commercial macro shot, rapid whip-pan onto {product} by {brand_name} resting on warm travertine stone, golden morning sunlight catching crisp edges, shallow depth of field 85mm lens, subtle handheld energy, photorealistic luxury DTC aesthetic.",
        ),
        "problem": (
            f"Most options made for {audience.split(',')[0].lower()} look great on day one, then fail the moment real life hits.",
            "WHY ORDINARY OPTIONS FAIL FAST",
            "Agitates the exact frustration without copying competitor lines",
            "Tight UGC Reaction Cut",
            f"Vertical 9:16 editorial close-up, creator holding worn-out generic alternative next to pristine {product}, soft window key light, subtle rack focus from frustration to solution, crisp modern commercial color grade.",
        ),
        "proof": (
            f"{brand_name} solves it with {usp_primary.lower()} — plus {usp_secondary.lower()} so it holds up every single day.",
            f"{usp_primary.upper()[:34]}",
            "Visual proof moment timed to original credibility beat",
            "Live Stress-Test Demo",
            f"Vertical 9:16 slow-motion 120fps proof shot demonstrating {product} in action highlighting {usp_primary}, crisp specular highlights, clean obsidian studio backdrop with rim light, tactile hyper-real detail.",
        ),
        "offer": (
            f"We made it effortless to switch: {offer}, and {usp_tertiary.lower()}.",
            offer.upper()[:36],
            "Value-stack & risk reversal timed to original offer beat",
            "Overhead Bundle Unboxing",
            f"Vertical 9:16 smooth overhead dolly push-in over sleek matte-black packaging opening to reveal {product} bundle, crisp typography safe space in lower third, soft studio diffusion, high-converting luxury unboxing feel.",
        ),
        "cta": (
            f"{cta_default} — tap below while this batch of {product} is still in stock.",
            cta_default.upper()[:32],
            "Urgent, compliant close matching original CTA duration",
            "Hero Lifestyle + End Card",
            f"Vertical 9:16 confident lifestyle portrait with {product} featured naturally in warm golden-hour backlight, subtle slow zoom-in leaving clean lower safe-zone space for animated brand end-card and Shop Now arrow.",
        ),
    }

    rewritten_beats: list[dict[str, Any]] = []
    shot_list: list[dict[str, Any]] = []

    for idx, ob in enumerate(original_beats):
        b_type = str(ob.get("beat_type", "proof")).lower()
        if b_type not in templates:
            b_type = "proof"
        spoken_tpl, ost_tpl, rationale, shot_type, seedance_tpl = templates[b_type]

        # Vary secondary proof beats if an ad has multiple proof scenes
        if b_type == "proof" and idx > 2:
            spoken_tpl = f"Repeat buyers keep switching to {brand_name} because {usp_secondary.lower()}."
            ost_tpl = "VERIFIED CUSTOMER PROOF"

        spoken_clean = _sanitize_banned_claims(spoken_tpl, banned)
        ost_clean = _sanitize_banned_claims(ost_tpl, banned)

        start_s = round(float(ob.get("start_sec", 0.0)), 2)
        end_s = round(float(ob.get("end_sec", start_s + 2.5)), 2)
        dur_s = round(max(0.2, end_s - start_s), 2)

        rewritten_beats.append(
            {
                "beat_index": idx,
                "beat_type": b_type,
                "start_sec": start_s,
                "end_sec": end_s,
                "duration_sec": dur_s,
                "original_spoken": ob.get("spoken_text", ""),
                "original_on_screen": ob.get("on_screen_text", ""),
                "rewritten_spoken": spoken_clean,
                "rewritten_on_screen": ost_clean,
                "rationale": rationale,
            }
        )

        shot_list.append(
            {
                "shot_index": idx,
                "beat_type": b_type,
                "start_sec": start_s,
                "end_sec": end_s,
                "duration_sec": dur_s,
                "shot_type": shot_type,
                "visual_action": f"Film {product} ({b_type} beat, {dur_s:.1f}s): {rationale}.",
                "on_screen_text": ost_clean,
                "audio_vo": spoken_clean,
                "seedance_prompt": seedance_tpl,
                "broll_notes": f"Keep text inside TikTok/Reels safe zone; deliver in {chosen_tone.lower()} cadence.",
            }
        )

    full_vo = " ".join(b["rewritten_spoken"] for b in rewritten_beats).strip()
    hook_variant = rewritten_beats[0]["rewritten_spoken"] if rewritten_beats else ""

    return {
        "title": f"{brand_name} × {rip_title[:60]} ({chosen_angle.split('·')[0].strip()})",
        "angle": chosen_angle,
        "tone": chosen_tone,
        "hook_variant": hook_variant,
        "beats": rewritten_beats,
        "shot_list": shot_list,
        "full_voiceover": full_vo,
    }, "rule-based-fallback"
