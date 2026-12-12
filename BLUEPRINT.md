## Open Ad Ripper — Architecture Blueprint

**Replaces:** Atria AI scripts, Foreplay Brief, Opus Clip / Submagic / Captions (pro tiers) · **Savings:** $50–$300/mo · **Hosting:** $0–10/mo

### What it replaces & why it's worth building
Open Ad Ripper is a self-hosted creative breakdown & auto-edit pipeline: paste a reference ad, extract its scene structure and beat timing, rewrite an original script for your brand profile, and auto-cut vertical edits with burned captions. Runs locally on Mac or Linux; nothing touches your store.

### Verified repos to wire together
| Repo | Stars | Last push | License | Role in this tool |
|---|---|---|---|---|
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | ★214,804 | 2026-12-12 | Free for business (public domain) (`Unlicense`) | Downloads the reference ad from any link. |
| [Breakthrough/PySceneDetect](https://github.com/Breakthrough/PySceneDetect) | ★5,815 | 2026-12-05 | Free for business (`BSD-3-Clause`) | Detects cuts → beat timeline + thumbnails per scene. |
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | ★26,704 | 2026-11-21 | Free for business (`BSD-2-Clause`) | Transcript with word-level timestamps (needed for captions and beat mapping). |
| [ollama/ollama](https://github.com/ollama/ollama) | ★189,921 | 2026-12-11 | Free for business (`MIT`) | Local LLM that writes the beat sheet and the rewritten script for your product (or swap for Claude via the existing connector). |
| [WyattBlue/auto-editor](https://github.com/WyattBlue/auto-editor) | ★6,399 | 2026-12-08 | Free for business (public domain) (`Unlicense`) | Removes silences/dead air from raw UGC or voiceover takes automatically. |
| [Zulko/moviepy](https://github.com/Zulko/moviepy) | ★15,304 | 2026-08-26 | Free for business (`MIT`) | Programmatic assembly: stitch b-roll + VO, burn captions, export 9:16 / 4:5 / 1:1. |

### Architecture & data flow
1. `rip(url)`: yt-dlp → MP4 → PySceneDetect scenes → whisperX words → JSON `{scenes[{start,end,thumb}], words[]}`.
2. LLM step 1 (breakdown): map words onto scenes → `{hook, problem, proof, offer, cta}` beats with durations and on-screen text.
3. LLM step 2 (transmute): rewrite each beat for the user's brand profile/product, keep timings, output a shot list (and Seedance prompts if needed).
4. Raw takes (creator UGC or AI VO) go through auto-editor to cut silences → clean clips.
5. MoviePy assembler places clips to the beat timeline, adds whisperX-timed captions (word-by-word highlight), logo/end card, and renders three aspect ratios.
6. Outputs + breakdown JSON can be mirrored to Cloudflare R2 and linked back to Open Ad Spy.

### Core API Endpoints
- `POST /api/rip {url}` → returns breakdown JSON.
- `POST /api/transmute {rip_id, brand_profile_id}` → script + shot list.
- `POST /api/assemble {script_id, clip_paths[]}` → render job; `GET /api/render/:id` status.
- Caption styles module (font, size, highlight color, safe-zone margins for TikTok/Reels UI).
- Aspect-ratio presets with safe-zone guides; render queue backed by SQLite/Postgres.

### Hosting & ongoing cost
- $0 running locally on Mac or Linux.
- Optional cloud LLM API keys or Cloudflare R2 storage only when needed.

### Honest gotchas & hard limits
- Copying a competitor's script word-for-word or reusing their footage is a copyright/ad-policy risk — use structure and timing, not their assets.
- whisperX alignment quality drops on music-heavy ads; fall back to faster-whisper segments.
- MoviePy renders are CPU-heavy and slower than a pro editor; fine for variations, not for hero edits.
- Paid tools still win on polished caption templates, AI b-roll libraries and one-click social posting.

---

