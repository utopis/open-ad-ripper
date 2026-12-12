# Open Ad Ripper — Free Self-Hosted Atria / Opus Clip Alternative

Stop paying **$50–$300/mo** for Atria AI, Foreplay Brief, Opus Clip, or Submagic just to break down winning ads, rewrite scripts for your brand, and auto-cut vertical edits with captions.

**Open Ad Ripper** is a free, open-source, obsidian dark-mode ad ripper, beat breakdown engine, brand script transmuter, and auto-editor built by the **[AI Commerce Community](https://ai-commerce-community.up.railway.app)**. Run it locally on your own Mac or Linux machine for **$0/mo** — no per-seat fees, no credit limits, and nothing touches your live store or ad accounts.

---

## What It Does

- **Rip Any Ad URL into Scenes & Beats:** Downloads reference ads with `yt-dlp`, detects cuts and extracts scene thumbnails with `PySceneDetect`, generates word-level timestamps (`whisperX` / `faster-whisper` with deterministic local fallback), and maps the ad into `{hook, problem, proof, offer, cta}` beats.
- **Brand Profile Transmute Studio:** Rewrites winning beat structures into 100% original scripts tailored to your DTC product, USPs, offer, tone, and banned-claims guardrails while preserving second-by-second pacing.
- **Production Shot Lists & Video Prompts:** Generates shot-by-shot visual direction and copy-ready cinematic video prompts alongside every transmuted script.
- **Auto-Edit Silence Cutting & MoviePy v2 Assembly:** Removes dead air with `auto-editor` (or built-in FFmpeg `silencedetect` fallback), burns word-by-word highlighted captions inside TikTok/Reels safe zones, adds a brand end-card, and exports `9:16`, `4:5`, and `1:1` MP4s.
- **Instant Demo Mode + CSV & JSON Export:** Boots out of the box with clearly labeled synthetic demo data so you can inspect the full local FFmpeg → PySceneDetect → silence-cut → MoviePy v2 pipeline before adding any API keys.

---

## Option 1 · 1-Prompt Setup (Claude Code / Antigravity / Cursor) — Fastest

Paste this single sentence into Claude Code, Antigravity, or Cursor:

> *"Clone `https://github.com/utopis/open-ad-ripper`, run `./start.sh`, and give me the local URL so I can open Open Ad Ripper and start transmuting winning ads."*

> **Built-in AI Agent Skill:** This repo includes [`SKILL.md`](SKILL.md) and [`CLAUDE.md`](CLAUDE.md) so Claude Code, Antigravity, and Cursor can automatically boot the server, configure keys, rip URLs, transmute brand scripts, and render multi-aspect MP4s via the local REST API.

---

## Option 2 · 1-Command Terminal Setup (Mac / Linux)

Make sure **[uv](https://docs.astral.sh/uv/)**, **Node.js 20+**, and **FFmpeg** (`brew install ffmpeg` / `apt install ffmpeg`) are installed, then run:

```bash
git clone https://github.com/utopis/open-ad-ripper.git && cd open-ad-ripper && ./start.sh
```

Then open **`http://localhost:8105`** in your browser.

`./start.sh` automatically copies `.env.example` to `.env` on first run, checks that port `8105` is free, installs Python dependencies with `uv sync`, builds `web/dist` if missing, and starts the app on `http://localhost:8105`.

---

## Option 3 · Docker Setup

Prefer Docker? Make sure **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** is running, then run:

```bash
git clone https://github.com/utopis/open-ad-ripper.git && cd open-ad-ripper
cp .env.example .env
docker compose up --build
```

Or run `USE_DOCKER=1 ./start.sh`. The included `Dockerfile` respects `$PORT` (default `8105`) and runs cleanly on Docker or Railway.

---

## Configuration & Environment Variables

Open Ad Ripper boots in **Demo Mode** with zero API keys required (all seeded records are badged as `DEMO`). To enable live URL downloads, local or cloud LLM scriptwriting, whisperX alignment, or Cloudflare R2 mirroring, edit `.env` or use the **Settings & Connect** page in the UI (secrets are masked on read):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8105` | HTTP port for the web app & API |
| `HOST` | `0.0.0.0` | Bind host address |
| `APP_MODE` | `auto` | `demo`, `live`, or `auto` (switches to `live` when Ollama or a cloud LLM key is configured) |
| `DATABASE_URL` | `sqlite:///./data/ad_ripper.db` | Local SQLite DB (WAL mode); swap to Postgres / Neon (`postgresql+psycopg://...`) anytime |
| `MEDIA_DIR` | `./data/media` | Local directory for ripped videos, scene thumbnails, and rendered MP4s |
| `OLLAMA_ENABLED` | `false` | Set `true` to use local Ollama (`ollama pull llama3.1:8b`) for $0 LLM breakdown & transmutation |
| `OLLAMA_HOST` | `http://localhost:11434` | Local or LAN Ollama server endpoint |
| `OLLAMA_MODEL` | `llama3.1:8b` | Ollama model tag used via `/api/chat` JSON mode |
| `ANTHROPIC_API_KEY` | *(empty)* | Optional Anthropic API key (`console.anthropic.com`) |
| `ANTHROPIC_MODEL` | `claude-3-5-sonnet-latest` | Anthropic model for beat breakdown & script transmutation |
| `GEMINI_API_KEY` | *(empty)* | Optional Gemini API key (`aistudio.google.com`) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model for structured JSON generation |
| `WHISPER_MODEL` | `small` | Model size when optional `full` extra (`whisperX` / `faster-whisper`) is installed |
| `WHISPER_DEVICE` | `cpu` | Whisper inference device (`cpu` or `cuda`) |
| `WHISPER_COMPUTE_TYPE` | `int8` | Whisper compute precision (`int8`, `float16`, `float32`) |
| `SILENCE_THRESHOLD_DB` | `-32` | Silence threshold in dB (`-90` to `0`) for FFmpeg `silencedetect` fallback |
| `SILENCE_MIN_DURATION` | `0.45` | Minimum silence duration in seconds (`0.05` to `10.0`) to trim |
| `R2_ENDPOINT` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_PUBLIC_URL` | *(empty)* | Optional Cloudflare R2 / S3 mirror for rendered MP4s (requires `boto3`) |
| `SWIPE_FILE_API_URL` / `SWIPE_FILE_API_KEY` | *(empty)* | Optional link-back to your self-hosted [Open Ad Spy](https://github.com/utopis/open-ad-spy) instance |

To install optional heavy ML & cloud storage extras (`whisperX`, `faster-whisper`, `auto-editor`, `boto3`, `psycopg`):

```bash
uv pip install -e ".[full]"
```

To reset the demo dataset at any time:

```bash
uv run python -m app.seed
```

---

## Honest Limitations

- **Copyright & Ad-Policy Risk:** Copying a competitor's script word-for-word or reusing their footage violates copyright and ad platform policies. Use Open Ad Ripper strictly for structural pacing analysis and always shoot or generate original brand assets before running paid media.
- **Music-Heavy Audio Alignment:** `whisperX` word alignment accuracy drops on loud, music-heavy ads; the pipeline falls back to `faster-whisper` or deterministic timing so you should review burned captions before publishing.
- **CPU Render Speed:** MoviePy v2 renders are CPU-bound and slower than GPU-accelerated NLEs; well-suited for rapid creative variations and hook testing, not heavy multi-track hero commercials.
- **Optional Extras Not Bundled by Default:** `whisperX`, `faster-whisper`, and `auto-editor` are optional extras to keep first-run setup fast and lightweight. Without them, Open Ad Ripper automatically uses its built-in deterministic transcript fallback and FFmpeg `silencedetect` silence cutter.
- **Template Polish vs. Paid SaaS:** Paid SaaS editors still offer larger animated caption preset packs, built-in stock B-roll libraries, and direct ad-manager publishing.

---

## Want to Turn Those Winning Ads Into 100+ New AI Ads a Week?

Ripping winning structures and auto-cutting edits should be free. **Rebuilding them at scale with AI** is what we do inside the **[AI Commerce Community](https://ai-commerce-community.up.railway.app)**:
- **One Member API Key** plugging our ad engine & flip system into Claude, Antigravity, or Cursor
- **AI B-roll & agentic editing workflows** (zero UGC creators, zero reshoots)
- **Over 50% off frontier video models** + **free Hyperbeam beta** (commission-only creative strategists)
- **40+ 8- and 9-figure e-commerce operators** sharing what's working right now

👉 **[Check out the AI Commerce Community →](https://ai-commerce-community.up.railway.app)**

---

---

## Unlock All 13+ Free E-Commerce Repos & Private AI Agent Skills

This tool is just **1 of 13+ open-source e-commerce SaaS replacements** built by the **[AI Commerce Community](https://ai-commerce-community.up.railway.app)** — covering Creative Analytics, 1st-Party Attribution, Store & Meta Ad Spy, GEO/SEO AI Search, AI Ad Ripper, Creator CRM, Landing Page Builder, MMM Budget Planner, Server-Side Tracking, AI Helpdesk, LTV Cohorts, AI Shopping Agent, and SMS Commerce.

Inside the **[AI Commerce Community](https://ai-commerce-community.up.railway.app)** you get:
- **Every free & member-only e-commerce repo** in one place (with `SKILL.md` agent setups for Claude Code, Antigravity & Cursor)
- **Private agentic ad-creation, AI B-roll, and one-shot creative workflows**
- **50%+ off frontier AI models** and 40+ 8- and 9-figure operators sharing what is working right now

👉 **[Join the AI Commerce Community for all our other repos →](https://ai-commerce-community.up.railway.app)**


## License & Attribution

MIT License — see [LICENSE](LICENSE). Copyright (c) 2026 AI Commerce Community.

Built with upstream open-source projects:
- [`yt-dlp/yt-dlp`](https://github.com/yt-dlp/yt-dlp) — Unlicense (Public Domain) · reference ad video downloads
- [`Breakthrough/PySceneDetect`](https://github.com/Breakthrough/PySceneDetect) — BSD-3-Clause · `ContentDetector` scene cut detection & frame extraction
- [`m-bain/whisperX`](https://github.com/m-bain/whisperX) — BSD-2-Clause · optional word-level aligned transcription
- [`SYSTRAN/faster-whisper`](https://github.com/SYSTRAN/faster-whisper) — MIT · optional secondary transcription fallback
- [`ollama/ollama`](https://github.com/ollama/ollama) — MIT · local LLM JSON-mode beat breakdown & script transmutation
- [`WyattBlue/auto-editor`](https://github.com/WyattBlue/auto-editor) — Unlicense (Public Domain) · optional CLI silence/dead-air removal (with FFmpeg `silencedetect` built-in fallback)
- [`Zulko/moviepy`](https://github.com/Zulko/moviepy) — MIT · programmatic v2 clip assembly, safe-zone caption overlays, and multi-aspect MP4 rendering

Research and original creative production use only; do not republish other brands' copyrighted creatives.
