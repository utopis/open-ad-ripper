---
name: open-ad-ripper
description: Operate Open Ad Ripper locally via its FastAPI REST API to rip winning ad URLs into PySceneDetect scenes and beats, manage DTC brand profiles, transmute scripts with shot lists, and auto-edit/render captioned 9:16, 4:5, and 1:1 MP4 ads.
---

# Open Ad Ripper — Agent Operator Skill

Use this skill to boot, configure, and drive **Open Ad Ripper** (`http://localhost:8105`) directly through its local REST API on behalf of a founder or creative strategist.

## 1. Boot & Health Check

```bash
./start.sh
```

- Default URL: `http://localhost:8105` (override via `PORT` in `.env`)
- Health check:

```bash
curl -s http://localhost:8105/api/health | python3 -m json.tool
```

Expect `"status": "ok"`, `"mode": "demo"` or `"live"`, record `counts`, and per-integration readiness (`yt-dlp`, `pyscenedetect`, `whisperx`, `ollama`, `cloud-llm`, `auto-editor`, `moviepy`, `r2-storage`, `swipe-file`).

---

## 2. Live REST API Reference

All endpoints are served at `http://localhost:8105`.

### Health, Dashboard & Presets
- `GET /api/health` — app status, mode (`demo` | `live`), counts, integration statuses
- `GET /api/dashboard` — KPIs, beat average chart, category chart, rip performance, recent rips
- `GET /api/presets` — valid `caption_styles`, `aspect_ratios` (`9:16`, `4:5`, `1:1`), and `beat_types`

### Rips (Ingest & Breakdown)
- `POST /api/rip` — download/rip an ad URL into scenes, word timestamps, and `{hook, problem, proof, offer, cta}` beats
  ```bash
  curl -s -X POST http://localhost:8105/api/rip \
    -H "Content-Type: application/json" \
    -d '{"url":"https://www.tiktok.com/@brand/video/123456","title":"Competitor Hook Test","brand_category":"Skincare","advertiser_name":"GlowCo","use_demo_synthetic":false}'
  ```
  *(Set `"use_demo_synthetic": true` to test the local FFmpeg + PySceneDetect pipeline without downloading external video.)*
- `GET /api/rips?search=&category=&platform=&sort_by=created_at&sort_dir=desc` — list/filter/sort rips
- `GET /api/rips/{rip_id}` — full rip detail with `scenes`, `words`, `beats`, and linked `scripts`
- `DELETE /api/rips/{rip_id}` — delete a rip
- `GET /api/rips/export.csv` — export all rips as CSV
- `GET /api/rips/{rip_id}/beats.csv` — export a rip's beat breakdown as CSV
- `GET /api/rips/{rip_id}/export.json` — export full rip breakdown as JSON

### Brand Profiles
- `GET /api/brand-profiles` — list brand profiles
- `POST /api/brand-profiles` — create a DTC brand profile
  ```bash
  curl -s -X POST http://localhost:8105/api/brand-profiles \
    -H "Content-Type: application/json" \
    -d '{"name":"Kora Hydration","category":"Supplements","product":"Electrolyte Stick Packs","audience":"Runners and busy founders","usps":["Zero sugar","1000mg sodium","Clean citrus taste"],"offer":"25% off starter kit + free shaker","tone":"Direct, authentic founder UGC","banned_claims":["cures hangovers","FDA approved"],"cta_default":"Grab your starter kit today","website_url":"https://example.com"}'
  ```
- `PUT /api/brand-profiles/{profile_id}` — update a brand profile (partial fields allowed; no `null` values)
- `DELETE /api/brand-profiles/{profile_id}` — delete a brand profile
- `GET /api/brand-profiles/export.csv` — export brand profiles as CSV

### Transmute & Scripts
- `POST /api/transmute` — rewrite a ripped ad's beat pacing into a 100% original brand script + shot list
  ```bash
  curl -s -X POST http://localhost:8105/api/transmute \
    -H "Content-Type: application/json" \
    -d '{"rip_id":1,"brand_profile_id":1,"angle":"Founder problem-solution","tone_override":"Punchy TikTok native"}'
  ```
- `GET /api/scripts?rip_id=&brand_profile_id=` — list scripts
- `GET /api/scripts/{script_id}` — full script with `beats_json`, `full_voiceover`, `shot_list`, and `original_beats`
- `DELETE /api/scripts/{script_id}` — delete a script
- `GET /api/scripts/export.csv` — export all scripts as CSV
- `GET /api/scripts/{script_id}/shot-list.csv` — export shot list + video prompts as CSV
- `GET /api/scripts/{script_id}/export.json` — export full script as JSON

### Auto-Edit Assembly & Render Queue
- `POST /api/assemble` — queue (or synchronously run) a MoviePy v2 + silence-cut + captioned MP4 render
  ```bash
  curl -s -X POST http://localhost:8105/api/assemble \
    -H "Content-Type: application/json" \
    -d '{"script_id":1,"use_demo":true,"caption_style":"hormozi-gold","aspect_ratios":["9:16","4:5"],"remove_silence":true,"sync_render":false}'
  ```
- `GET /api/renders` — list all render jobs
- `GET /api/render/{job_id}` — poll render status (`progress_pct`, `stage`, `output_files`, `silence_removed_sec`)
- `GET /api/render/{job_id}/download?aspect_ratio=9:16` — download rendered MP4
- `DELETE /api/render/{job_id}` — delete render job
- `GET /api/renders/export.csv` — export render jobs as CSV
- `GET /api/media/{rel_path}` — serve generated media assets (thumbnails, videos)

### Settings & Demo Reset
- `GET /api/settings` — read effective mode, masked `.env` values, and integration readiness
- `POST /api/settings` — persist validated `.env` updates and hot-reload settings
  ```bash
  curl -s -X POST http://localhost:8105/api/settings \
    -H "Content-Type: application/json" \
    -d '{"updates":{"OLLAMA_ENABLED":"true","OLLAMA_MODEL":"llama3.1:8b","APP_MODE":"live"}}'
  ```
- `POST /api/demo/reset` — re-seed the deterministic demo dataset

---

## 3. Environment Variables & Connecting Live Accounts

Configure via `.env` or `POST /api/settings` (secrets are masked on read):

| Variable | Default | What It Unlocks & How to Connect |
|---|---|---|
| `PORT` / `HOST` | `8105` / `0.0.0.0` | Server bind address & port |
| `APP_MODE` | `auto` | `demo`, `live`, or `auto` (auto-switches to `live` once Ollama, Anthropic, or Gemini is configured) |
| `DATABASE_URL` | `sqlite:///./data/ad_ripper.db` | Local SQLite DB; swap to Postgres/Neon (`postgresql+psycopg://...`) with `.[storage]` extra |
| `MEDIA_DIR` | `./data/media` | Storage folder for ripped videos, scene thumbnails, and rendered MP4s |
| `OLLAMA_ENABLED` / `OLLAMA_HOST` / `OLLAMA_MODEL` | `false` / `http://localhost:11434` / `llama3.1:8b` | **$0 local LLM** for beat breakdown & script transmutation. Install [Ollama](https://ollama.com), run `ollama pull llama3.1:8b`, set `OLLAMA_ENABLED=true`. |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | *(empty)* / `claude-3-5-sonnet-latest` | Cloud LLM upgrade via [console.anthropic.com](https://console.anthropic.com) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | *(empty)* / `gemini-2.5-flash` | Cloud LLM upgrade via [aistudio.google.com](https://aistudio.google.com) |
| `WHISPER_MODEL` / `WHISPER_DEVICE` / `WHISPER_COMPUTE_TYPE` | `small` / `cpu` / `int8` | Word-level alignment once `uv pip install -e ".[full]"` is installed |
| `FFMPEG_BIN` / `AUTO_EDITOR_BIN` | `ffmpeg` / `auto-editor` | Binary paths for silence cutting and video assembly |
| `SILENCE_THRESHOLD_DB` / `SILENCE_MIN_DURATION` | `-32` / `0.45` | FFmpeg `silencedetect` tuning (`-90` to `0` dB; `0.05` to `10.0` sec) |
| `R2_ENDPOINT` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_PUBLIC_URL` | *(empty)* | Mirror rendered MP4s to Cloudflare R2 (create token in Cloudflare Dashboard → R2 → Manage R2 API Tokens; requires `.[storage]` extra) |
| `SWIPE_FILE_API_URL` / `SWIPE_FILE_API_KEY` | *(empty)* | Optional sync back to a local [Open Ad Spy](https://github.com/utopis/open-ad-spy) instance |

---

## 4. Operator Workflows for AI Agents

1. **Onboard a Brand & Audit Demo Pipeline:** Call `POST /api/brand-profiles` with the founder's product, USPs, offer, and banned claims, then list existing rips (`GET /api/rips`) and transmute the top hook-score rip (`POST /api/transmute`).
2. **Rip & Transmute a Competitor Reference URL:** Run `POST /api/rip` on a TikTok/YouTube/Meta reference URL, inspect `beats` via `GET /api/rips/{rip_id}`, then generate 3 angle variants (`POST /api/transmute` with different `angle` and `tone_override` values) and export the shot lists (`/api/scripts/{script_id}/shot-list.csv`).
3. **Batch Multi-Aspect Auto-Edit & Caption Render:** Query `GET /api/presets` for valid caption styles, call `POST /api/assemble` with `aspect_ratios: ["9:16", "4:5", "1:1"]` and `remove_silence: true`, poll `GET /api/render/{job_id}` until `status == "completed"`, and download each MP4 via `/api/render/{job_id}/download?aspect_ratio=...`.
4. **Switch from Demo Mode to Private Local Ollama:** Verify Ollama is reachable at `http://localhost:11434`, call `POST /api/settings` with `{"updates": {"OLLAMA_ENABLED": "true", "OLLAMA_MODEL": "llama3.1:8b", "APP_MODE": "live"}}`, and confirm `"mode": "live"` in `GET /api/health`.
5. **Weekly Creative Brief Export:** Pull `GET /api/dashboard` for top-performing hook categories and average beat durations, then download `/api/rips/export.csv` and `/api/scripts/export.csv` to hand off to editors or creators.

---

## 5. Troubleshooting

- **Port 8105 already in use:** Stop the existing listener (`lsof -i :8105`) or set `PORT=8115` in `.env` and re-run `./start.sh`.
- **Missing `uv`, `node`, or `ffmpeg`:**
  - `uv`: `curl -LsSf https://astral.sh/uv/install.sh | sh`
  - `node`: Install Node.js 20+ from `https://nodejs.org`
  - `ffmpeg`: `brew install ffmpeg` (macOS) or `sudo apt install ffmpeg` (Linux)
- **Frontend not built (`web/dist` missing):** Run `cd web && npm install && npm run build`.
- **Reset local database / demo data:** Call `POST /api/demo/reset` or delete `data/ad_ripper.db` and run `uv run python -m app.seed`.
