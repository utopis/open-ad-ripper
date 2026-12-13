"""Deterministic demo dataset seeder (fixed seed=42) exercising the REAL local pipeline."""

from __future__ import annotations

import random
import shutil
from pathlib import Path
from typing import Any

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.adapters.storage import to_media_relpath
from app.adapters.synthetic import generate_scene_card_thumbnail
from app.config import get_settings
from app.db import create_session, init_db
from app.models import Beat, BrandProfile, RenderJob, Rip, Scene, Script, ShotListItem, Word
from app.pipeline import enqueue_render_job, run_rip_pipeline, run_transmute_pipeline

PRECOMPUTED_RIPS: list[dict[str, Any]] = [
    {
        "title": "Stop Buying Jewelry That Turns Your Neck Green (Macro Contrast)",
        "source_url": "https://www.facebook.com/ads/library/?id=demo-solstice-88412",
        "source_platform": "Meta Ad Library",
        "brand_category": "Waterproof Jewelry",
        "advertiser_name": "Solstice Gold Co.",
        "hook_score": 96,
        "days_active": 68,
        "est_spend_tier": "$120K+/mo",
        "bg_hex": "#16141F",
        "accent_hex": "#F59E0B",
        "beats": [
            (
                "hook",
                0.0,
                3.2,
                "If your gold necklaces turn green after two showers, you are literally paying for brass.",
                "STOP PAYING FOR BRASS",
                "Split-frame macro: oxidized green clasp vs gleaming 18k PVD herringbone chain",
                "Hard visual shock in frame 1; 16 words in 3.2s",
            ),
            (
                "problem",
                3.2,
                8.0,
                "Most boutique brands use paper-thin flash plating that rubs off with perfume, sweat, and everyday lotion.",
                "FLASH PLATING FAILS FAST",
                "Creator wipes damp neck after Pilates showing dull chain",
                "Fast jump cuts every 1.4s; relatable everyday annoyance",
            ),
            (
                "proof",
                8.0,
                14.8,
                "Watch this: thirty days in salt water, hot steam, and gym sessions and this 316L PVD herringbone still looks brand new.",
                "30-DAY OCEAN & STEAM PROOF",
                "Real-time water pour + macro shimmer under direct sunlit window",
                "Hold proof shot 2.2s longer than average for visual credibility",
            ),
            (
                "offer",
                14.8,
                20.4,
                "Right now grab any two waterproof pieces and unlock your third stack piece completely free with lifetime coverage.",
                "BUY 2 GET 1 FREE + WARRANTY",
                "Overhead velvet pouch unboxing revealing 3 stacked gold pieces",
                "Stack value visually with clean lower-third badge",
            ),
            (
                "cta",
                20.4,
                24.4,
                "Tap Shop Now to build your everyday waterproof stack before the herringbone restock runs out.",
                "TAP SHOP NOW · SHIPS TODAY",
                "Creator styling layered chains in warm sunset light + directional CTA",
                "Urgent scarcity close inside 9:16 safe zone",
            ),
        ],
    },
    {
        "title": "I Wore This 18k Stack in the Ocean for 90 Days Straight",
        "source_url": "https://www.tiktok.com/@norapearl/video/demo-90day-test",
        "source_platform": "TikTok",
        "brand_category": "Waterproof Jewelry",
        "advertiser_name": "Nora & Pearl",
        "hook_score": 94,
        "days_active": 94,
        "est_spend_tier": "$250K+/mo",
        "bg_hex": "#0F172A",
        "accent_hex": "#38BDF8",
        "beats": [
            (
                "hook",
                0.0,
                2.9,
                "I refused to take off this gold stack for ninety straight days — pool, ocean, sauna, everything.",
                "90 DAYS · ZERO TAKING IT OFF",
                "POV beach dive transition straight to crisp collar-bone close-up",
                "Challenge hook format; high 3-second thumb-stop rate",
            ),
            (
                "problem",
                2.9,
                7.6,
                "Taking off six rings and three necklaces before every shower was the fastest way to lose half my jewelry.",
                "TIRED OF REMOVING JEWELRY?",
                "Quick montage of tangled chains piled beside bathroom sink",
                "Mirror buyer's exact morning ritual frustration",
            ),
            (
                "proof",
                7.6,
                16.2,
                "Because the 18k gold is vacuum-bonded onto surgical stainless steel, chlorine and saltwater cannot touch the finish.",
                "VACUUM-BONDED 18K PVD",
                "Side-by-side day-1 vs day-90 macro inspection with zero tarnish",
                "Include technical mechanism in plain English",
            ),
            (
                "offer",
                16.2,
                23.0,
                "Today our coastal bestseller trio is bundled at thirty percent off plus free express shipping on orders over seventy-five.",
                "30% OFF COASTAL TRIO",
                "Flat-lay bundle reveal with price anchor callout",
                "Anchor against $280 boutique retail equivalent",
            ),
            (
                "cta",
                23.0,
                27.8,
                "Click below to pick your gold length and never take your favorite stack off again.",
                "BUILD YOUR STACK BELOW",
                "Sunlit lifestyle smile + clean end-card overlay",
                "Keep CTA friendly and aspirational",
            ),
        ],
    },
    {
        "title": "Why Your $90 Moisturizer Still Leaves Skin Tight at 3PM",
        "source_url": "https://www.facebook.com/ads/library/?id=demo-dermvela-30291",
        "source_platform": "Meta Ad Library",
        "brand_category": "Clinical Skincare",
        "advertiser_name": "DermVela Clinical",
        "hook_score": 92,
        "days_active": 52,
        "est_spend_tier": "$85K+/mo",
        "bg_hex": "#18181B",
        "accent_hex": "#10B981",
        "beats": [
            (
                "hook",
                0.0,
                3.1,
                "If your ninety-dollar cream still leaves your cheeks tight by three p.m., stop layering heavier oils.",
                "WHY $90 CREAMS FAIL BY 3PM",
                "Direct-to-camera dermatologist-style authority hook with frosted dropper",
                "Contrarian skincare myth-buster grabs high-intent buyers",
            ),
            (
                "problem",
                3.1,
                7.4,
                "Thick occlusives sit on top of a stressed skin barrier without actually replenishing lost ceramides.",
                "SURFACE OIL ≠ BARRIER REPAIR",
                "Macro texture swipe on back of hand comparing greasy balm vs serum",
                "Visual texture contrast drives immediate comprehension",
            ),
            (
                "proof",
                7.4,
                13.8,
                "Our triple-ceramide plus five percent niacinamide serum absorbs in six seconds and locks hydration for twenty-four hours.",
                "ABSORBS IN 6 SECONDS",
                "Close-up cheek drop application showing instant dewy bounce",
                "Real skin lighting with zero beauty filter",
            ),
            (
                "offer",
                13.8,
                18.2,
                "Try the full-size glass-skin duo with our sixty-day empty-bottle guarantee and twenty percent off your first order.",
                "20% OFF + 60-DAY GUARANTEE",
                "Clean studio shelf lineup with clinical badge overlay",
                "De-risk first trial with empty-bottle guarantee",
            ),
            (
                "cta",
                18.2,
                22.0,
                "Tap Shop Now to take the thirty-second skin barrier routine match.",
                "SHOP GLASS-SKIN SERUM",
                "Packshot hero frame with clean bottom CTA guide",
                "Clear low-friction click destination",
            ),
        ],
    },
    {
        "title": "3-Second Dewy Skin Swap (No Heavy Primer Needed)",
        "source_url": "https://www.instagram.com/reel/demo-koraglow-7721",
        "source_platform": "Instagram Reels",
        "brand_category": "Beauty & Cosmetics",
        "advertiser_name": "Kora Glow Studio",
        "hook_score": 89,
        "days_active": 41,
        "est_spend_tier": "$60K+/mo",
        "bg_hex": "#1F1218",
        "accent_hex": "#EC4899",
        "beats": [
            (
                "hook",
                0.0,
                2.6,
                "Watch what happens when I ditch foundation for this peptide glow tint.",
                "DITCH HEAVY FOUNDATION",
                "Half-face bare skin vs instant sheer glow swipe in natural daylight",
                "Ultra-fast 2.6s transformation tease",
            ),
            (
                "problem",
                2.6,
                6.4,
                "By lunchtime heavy matte bases crease around your smile lines and feel suffocating.",
                "NO MORE MIDDAY CREASING",
                "Zoom-in comparison of cakey makeup sponge vs fingertip blend",
                "Relatable everyday pain point",
            ),
            (
                "proof",
                6.4,
                11.8,
                "Two drops melt right in with sheer mineral coverage and squalane so skin still looks like real skin.",
                "REAL SKIN · ZERO CAKE",
                "Sunlight head-turn showing luminous finish across cheekbones",
                "Golden-hour reflection sells the finish better than text",
            ),
            (
                "offer",
                11.8,
                15.6,
                "Free shade-match swaps plus a complimentary mini kabuki brush with every starter kit.",
                "FREE SHADE SWAP + BRUSH",
                "Shade lineup swatch across 4 skin tones",
                "Removes #1 online beauty objection (shade matching)",
            ),
            (
                "cta",
                15.6,
                18.6,
                "Tap below to find your exact shade in twenty seconds.",
                "FIND YOUR SHADE NOW",
                "Creator holding bottle toward lens + CTA arrow",
                "High-CTR interactive framing",
            ),
        ],
    },
    {
        "title": "Founder Story: Why Luxury Brands Mark Up Brass 12x",
        "source_url": "https://www.facebook.com/ads/library/?id=demo-covesalt-55019",
        "source_platform": "Meta Ad Library",
        "brand_category": "Waterproof Jewelry",
        "advertiser_name": "Cove & Salt",
        "hook_score": 95,
        "days_active": 112,
        "est_spend_tier": "$300K+/mo",
        "bg_hex": "#141417",
        "accent_hex": "#EAB308",
        "beats": [
            (
                "hook",
                0.0,
                3.4,
                "Here is the dirty secret mall jewelry brands hope you never notice on the back of the tag.",
                "THE 12X MARKUP SECRET",
                "Founder holding two identical gold chains in minimalist studio",
                "Us-vs-them founder transparency opener (evergreen winner)",
            ),
            (
                "problem",
                3.4,
                9.2,
                "You pay two hundred dollars for designer logo brass that oxidizes the second you wear it on vacation.",
                "$200 FOR PLATED BRASS?!",
                "Price tag teardown graphic overlaid on studio bench",
                "Logical price anchoring triggers curiosity",
            ),
            (
                "proof",
                9.2,
                18.4,
                "We went straight to an 18k PVD surgical-steel studio, tripled the gold micron layer, and stress-tested every clasp in saltwater.",
                "3X MICRON 18K PVD STEEL",
                "B-roll montage of clasp precision, water tank test, and daily wear",
                "Builds deep brand moat in 9 seconds",
            ),
            (
                "offer",
                18.4,
                25.8,
                "No retail middlemen means you get three waterproof staples for the price of one department-store chain, backed for life.",
                "3 PIECES FOR THE PRICE OF 1",
                "Side-by-side price comparison card + velvet travel box",
                "Crystal-clear value equation",
            ),
            (
                "cta",
                25.8,
                31.2,
                "Tap Shop Now to explore our founder's favorite everyday stack with free shipping today.",
                "EXPLORE FOUNDER'S STACK",
                "Founder wearing full layered set + end-card CTA",
                "Evergreen retargeting & cold traffic closer",
            ),
        ],
    },
    {
        "title": "Morning Bloat Gone Before Your Second Coffee (Routine Proof)",
        "source_url": "https://www.tiktok.com/@aurabiome/video/demo-morning-stick",
        "source_platform": "TikTok",
        "brand_category": "Supplements & Wellness",
        "advertiser_name": "AuraBiome Daily",
        "hook_score": 91,
        "days_active": 77,
        "est_spend_tier": "$150K+/mo",
        "bg_hex": "#0B1914",
        "accent_hex": "#34D399",
        "beats": [
            (
                "hook",
                0.0,
                2.8,
                "Stop chugging gritty green sludge that tastes like lawn clippings just to feel less sluggish.",
                "DITCH GRITTY GREENS",
                "Pouring crisp yuzu-ginger hydration stick into ice glass — ASMR fizz",
                "Sensory ASMR pour + taste objection smasher",
            ),
            (
                "problem",
                2.8,
                7.5,
                "Heavy powders clump at the bottom of your shaker and leave you avoiding your morning routine by week two.",
                "WHY POWDERS SIT IN CABINETS",
                "Quick shot of half-used messy tub pushed to back of pantry",
                "Compliance-safe convenience & taste framing",
            ),
            (
                "proof",
                7.5,
                15.0,
                "One pocket stick dissolves crystal clear in five seconds with electrolytes, digestive enzymes, and zero added sugar.",
                "DISSOLVES IN 5 SECONDS",
                "Overhead glass swirl showing zero sediment + clean ingredient callouts",
                "Keep ingredient claims strictly structure-function compliant",
            ),
            (
                "offer",
                15.0,
                21.2,
                "Subscribe today for twenty-five percent off plus a free double-wall glass tumbler on your first starter box.",
                "25% OFF + FREE TUMBLER",
                "Unboxing 30-stick dispenser box beside iced glass tumbler",
                "Free gift with purchase lifts CVR on cold traffic",
            ),
            (
                "cta",
                21.2,
                25.5,
                "Tap Shop Now and upgrade your 8 a.m. hydration ritual in thirty seconds.",
                "CLAIM FREE TUMBLER",
                "Creator clinking ice glass in sunlit kitchen + CTA",
                "Crisp visual finish",
            ),
        ],
    },
    {
        "title": "Heatless Silk Waves in 4 Minutes Flat (Split-Screen Proof)",
        "source_url": "https://www.youtube.com/shorts/demo-velvetstrand-441",
        "source_platform": "YouTube Shorts",
        "brand_category": "Beauty & Haircare",
        "advertiser_name": "Velvet Strand",
        "hook_score": 88,
        "days_active": 49,
        "est_spend_tier": "$75K+/mo",
        "bg_hex": "#1B1325",
        "accent_hex": "#A855F7",
        "beats": [
            (
                "hook",
                0.0,
                2.7,
                "Zero heat damage and salon bounce in the time it takes to brush your teeth.",
                "SALON BOUNCE · ZERO HEAT",
                "Unwrapping silk ribbon to reveal glossy effortless waves in slow-mo",
                "Start with the payoff reveal in frame 1",
            ),
            (
                "problem",
                2.7,
                6.5,
                "Daily four-hundred-degree curling irons fry your ends and still drop flat before lunch.",
                "STOP FRYING YOUR ENDS",
                "Split-screen frizzy heat-damaged ends vs glossy ribbon waves",
                "Strong visual contrast without fear-mongering",
            ),
            (
                "proof",
                6.5,
                12.8,
                "Pure 22-momme mulberry silk glides cleanly with zero tugging so curls hold smoothly from morning commute to dinner.",
                "22-MOMME MULBERRY SILK",
                "Time-lapse wrap tutorial (4 quick steps) with finger-comb bounce test",
                "Fast 4-step demo proves ease of use",
            ),
            (
                "offer",
                12.8,
                17.0,
                "Every silk wave kit includes matching claw clip, travel pouch, and two silk scrunchies for under thirty-nine dollars.",
                "4-PIECE KIT UNDER $39",
                "Clean kit flat-lay with numbered callout tags",
                "High perceived bundle value",
            ),
            (
                "cta",
                17.0,
                20.4,
                "Tap below to choose your shade and wake up to effortless waves tomorrow.",
                "SHOP SILK WAVE KIT",
                "Hair flip in golden light + bottom CTA bar",
                "Clear single action",
            ),
        ],
    },
]


def _seed_words_from_beats(rip_id: int, beats_spec: list[tuple[Any, ...]]) -> list[Word]:
    rng = random.Random(42 + rip_id)
    words: list[Word] = []
    idx = 0
    for b in beats_spec:
        start_s, end_s, spoken = float(b[1]), float(b[2]), str(b[3])
        tokens = spoken.split()
        if not tokens:
            continue
        usable = max(0.4, (end_s - start_s) - 0.12)
        step = usable / len(tokens)
        for j, tok in enumerate(tokens):
            ws = round(start_s + j * step, 2)
            we = round(min(end_s, ws + step - 0.02), 2)
            conf = round(0.92 + rng.random() * 0.07, 2)
            words.append(
                Word(
                    rip_id=rip_id,
                    word_index=idx,
                    text=tok,
                    start_sec=ws,
                    end_sec=max(ws + 0.05, we),
                    confidence=conf,
                )
            )
            idx += 1
    return words


def seed_demo_data(db: Session, force_reset: bool = False) -> dict[str, int]:
    """Seed deterministic 8-figure DTC demo dataset and exercise the real local pipeline."""
    existing_rips = db.query(Rip).count()
    existing_brands = db.query(BrandProfile).count()
    if not force_reset and existing_rips > 0 and existing_brands > 0:
        return {
            "brand_profiles": existing_brands,
            "rips": existing_rips,
            "scripts": db.query(Script).count(),
            "render_jobs": db.query(RenderJob).count(),
        }

    if force_reset:
        for model in (RenderJob, ShotListItem, Script, Beat, Word, Scene, Rip, BrandProfile):
            db.execute(delete(model))
        db.commit()
        media_root = get_settings().media_path
        if media_root.exists():
            shutil.rmtree(media_root, ignore_errors=True)
        media_root.mkdir(parents=True, exist_ok=True)

    # 1. Seed 3 realistic 7-9 figure DTC Brand Profiles
    aurelia = BrandProfile(
        name="Aurelia Cove",
        category="Waterproof Jewelry",
        product="18k Gold PVD Waterproof Herringbone & Everyday Stack",
        audience="Style-conscious women 22–42 who gym, travel, and swim daily without removing jewelry",
        usps=[
            "316L surgical stainless steel vacuum-bonded with real 18k gold PVD",
            "100% waterproof, sweatproof, ocean & shower safe — zero green skin",
            "Backed by our Lifetime Color & Tarnish Warranty",
            "Hypoallergenic & nickel-free for sensitive skin",
        ],
        offer="Buy 2 Get 1 Free + Free Velvet Travel Pouch + Free Express Shipping ($75+)",
        tone="Confident, effortless luxury UGC — zero fluff, visual proof first",
        banned_claims=["solid 24k gold", "indestructible", "never scratches"],
        cta_default="Build your waterproof stack today",
        website_url="https://aureliacove.example.com",
        is_demo=True,
    )
    lumiderm = BrandProfile(
        name="LumiDerm Labs",
        category="Clinical Skincare",
        product="Triple-Ceramide + 5% Niacinamide Glass-Skin Barrier Serum",
        audience="Skincare buyers 25–48 tired of 8-step routines and midday barrier tightness",
        usps=[
            "Absorbs in 6 seconds with zero sticky or pilling residue under SPF",
            "Clinically formulated with 3 bio-identical ceramides + 5% niacinamide",
            "Fragrance-free, dermatologist-tested for reactive skin",
            "60-day empty-bottle clear-barrier guarantee",
        ],
        offer="20% Off Starter Duo + Free Barrier Travel Mini + 60-Day Guarantee",
        tone="Calm clinical authority meets warm relatable creator proof",
        banned_claims=["cures acne", "FDA approved drug", "erases wrinkles permanently"],
        cta_default="Claim 20% off your barrier duo",
        website_url="https://lumidermlabs.example.com",
        is_demo=True,
    )
    veloce = BrandProfile(
        name="Veloce Daily",
        category="Supplements & Wellness",
        product="Yuzu-Ginger Clean Electrolyte & Digestive Enzyme Stick Pack",
        audience="Busy founders, commuters, and fitness regulars 24–45 wanting crisp daily hydration",
        usps=[
            "Dissolves crystal clear in 5 seconds — zero chalky greens grit",
            "Balanced sodium-potassium electrolytes + plant digestive enzymes",
            "Zero added sugar, 10 calories per pocket stick",
            "30-day taste-love guarantee",
        ],
        offer="25% Off Subscribe & Save + Free Double-Wall Glass Tumbler",
        tone="Energetic morning-routine UGC with crisp ASMR visual hooks",
        banned_claims=["cures IBS", "guaranteed weight loss", "treats medical conditions"],
        cta_default="Claim your free glass tumbler",
        website_url="https://velocedaily.example.com",
        is_demo=True,
    )
    db.add_all([aurelia, lumiderm, veloce])
    db.commit()
    db.refresh(aurelia)
    db.refresh(lumiderm)
    db.refresh(veloce)

    # 2. REAL local pipeline execution on a synthetic multi-scene 9:16 video
    #    (FFmpeg multi-scene synthetic ad -> REAL PySceneDetect -> Fallback transcript ->
    #     Beat breakdown -> Brand Transmute -> REAL FFmpeg silencedetect -> REAL MoviePy v2 render)
    live_rip = run_rip_pipeline(
        db=db,
        url="demo://aurelia-waterproof-shower-test",
        title="Waterproof 18k Chain Shower Test (Real Local Pipeline)",
        brand_category="Waterproof Jewelry",
        advertiser_name="Synthetic Reference Capture",
        use_demo_synthetic=True,
        is_demo=True,
    )

    live_script = run_transmute_pipeline(
        db=db,
        rip_id=live_rip.id,
        brand_profile_id=aurelia.id,
        angle="Ocean & Shower Proof Flip · Visual Demonstration",
        tone_override=aurelia.tone,
        is_demo=True,
    )

    # Run synchronous MoviePy v2 + FFmpeg silence removal render for 9:16 demo output
    enqueue_render_job(
        db=db,
        script_id=live_script.id,
        use_demo=True,
        caption_style="hormozi-gold",
        aspect_ratios=["9:16"],
        remove_silence=True,
        sync_render=True,
        is_demo=True,
    )

    # 3. Seed 7 pre-computed winning DTC rips with real Pillow scene thumbnails
    media_root = get_settings().media_path
    seeded_rips: list[Rip] = [live_rip]

    for r_idx, spec in enumerate(PRECOMPUTED_RIPS, start=2):
        beats_spec = spec["beats"]
        total_dur = round(float(beats_spec[-1][2]), 2)
        full_transcript = " ".join(str(b[3]) for b in beats_spec)
        rip_dir = media_root / "rips" / f"seeded_rip_{r_idx:02d}"
        thumbs_dir = rip_dir / "thumbs"
        thumbs_dir.mkdir(parents=True, exist_ok=True)

        first_thumb_rel: str | None = None
        scene_thumbs: list[str] = []
        for s_idx, b in enumerate(beats_spec):
            b_type, s_start, s_end, spoken, ost, visual_dir, _ = b
            thumb_file = thumbs_dir / f"scene_{s_idx:02d}.png"
            generate_scene_card_thumbnail(
                output_path=thumb_file,
                beat_type=b_type,
                headline=ost,
                subline=visual_dir,
                brand_label=spec["advertiser_name"],
                bg_hex=spec["bg_hex"],
                accent_hex=spec["accent_hex"],
            )
            rel = to_media_relpath(thumb_file) or ""
            scene_thumbs.append(rel)
            if s_idx == 0:
                real = Path(__file__).resolve().parent / "data" / "demo_creatives" / f"rip-{r_idx:02d}.webp"
                if real.exists():
                    # Real ad creative frame (shared demo pack) as the hero scene thumbnail
                    from PIL import Image

                    Image.open(real).convert("RGB").save(thumb_file, "PNG")
            if first_thumb_rel is None:
                first_thumb_rel = rel

        rip = Rip(
            title=spec["title"],
            source_url=spec["source_url"],
            source_platform=spec["source_platform"],
            brand_category=spec["brand_category"],
            advertiser_name=spec["advertiser_name"],
            hook_text=str(beats_spec[0][3]),
            hook_score=int(spec["hook_score"]),
            duration_sec=total_dur,
            aspect_ratio="9:16",
            width=1080,
            height=1920,
            fps=30.0,
            status="completed",
            video_path=live_rip.video_path,  # allows immediate demo assembly preview on any rip
            thumbnail_path=first_thumb_rel,
            transcript_text=full_transcript,
            transcript_engine="whisperx-precomputed-demo",
            llm_engine="rule-based-fallback",
            days_active=int(spec["days_active"]),
            est_spend_tier=spec["est_spend_tier"],
            is_demo=True,
        )
        db.add(rip)
        db.flush()

        for s_idx, b in enumerate(beats_spec):
            b_type, s_start, s_end, spoken, ost, visual_dir, pacing = b
            dur = round(float(s_end) - float(s_start), 2)
            db.add(
                Scene(
                    rip_id=rip.id,
                    scene_index=s_idx,
                    start_sec=float(s_start),
                    end_sec=float(s_end),
                    duration_sec=dur,
                    thumbnail_path=scene_thumbs[s_idx],
                    visual_summary=visual_dir,
                    dominant_color=spec["accent_hex"],
                )
            )
            db.add(
                Beat(
                    rip_id=rip.id,
                    beat_index=s_idx,
                    beat_type=b_type,
                    start_sec=float(s_start),
                    end_sec=float(s_end),
                    duration_sec=dur,
                    spoken_text=spoken,
                    on_screen_text=ost,
                    visual_direction=visual_dir,
                    pacing_notes=pacing,
                )
            )

        for w in _seed_words_from_beats(rip.id, beats_spec):
            db.add(w)

        db.commit()
        db.refresh(rip)
        seeded_rips.append(rip)

    # 4. Pre-transmute 2 more scripts across Aurelia Cove & LumiDerm Labs
    if len(seeded_rips) >= 4:
        run_transmute_pipeline(
            db=db,
            rip_id=seeded_rips[1].id,  # Solstice Gold macro contrast rip
            brand_profile_id=aurelia.id,
            angle="Anti-Tarnish Macro Contrast Flip",
            is_demo=True,
        )
        run_transmute_pipeline(
            db=db,
            rip_id=seeded_rips[3].id,  # DermVela clinical barrier rip
            brand_profile_id=lumiderm.id,
            angle="3PM Skin Tightness Contrarian Flip",
            is_demo=True,
        )

    return {
        "brand_profiles": db.query(BrandProfile).count(),
        "rips": db.query(Rip).count(),
        "scripts": db.query(Script).count(),
        "render_jobs": db.query(RenderJob).count(),
    }


def main() -> None:
    init_db()
    db = create_session()
    try:
        counts = seed_demo_data(db, force_reset=True)
        print(
            "Seeded Open Ad Ripper demo dataset: "
            f"{counts['brand_profiles']} brand profiles, "
            f"{counts['rips']} rips, "
            f"{counts['scripts']} scripts, "
            f"{counts['render_jobs']} real rendered MP4 job(s)."
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
