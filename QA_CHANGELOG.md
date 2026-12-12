# QA Changelog — Open Ad Ripper

Comprehensive adversarial QA audit, bug-fix, security hardening, UI polish, and standalone repo alignment pass for **Open Ad Ripper** (`https://github.com/utopis/open-ad-ripper`).

---

## Bugs, Holes & Security Issues Found and Fixed

### 1. Backend API, Input Validation & Security
- **500 Internal Server Error on `POST /api/settings` with invalid values (`app/config.py`, `app/main.py`):**
  - *Hole:* `save_env_updates()` wrote unvalidated strings directly to `.env` and `os.environ` before calling `reload_settings()`, causing unhandled `ValueError` (500) on non-numeric `SILENCE_THRESHOLD_DB` / `SILENCE_MIN_DURATION`, invalid `APP_MODE`, invalid URLs, or `.env` newline injection, and leaving `os.environ` corrupted.
  - *Fix:* Added `validate_env_updates()` checking `APP_MODE` (`auto`/`demo`/`live`), `OLLAMA_ENABLED`, numeric bounds (`SILENCE_THRESHOLD_DB` in `[-90, 0]`, `SILENCE_MIN_DURATION` in `[0.05, 10.0]`), URL schemes (`http://`/`https://`), `DATABASE_URL` prefixes, and rejecting newline injection. Invalid updates now return `422 Unprocessable Entity` before touching `.env` or `os.environ`. Also hardened `load_settings()` with safe int/float parsing.
- **500 Internal Server Error on `PUT /api/brand-profiles/{profile_id}` with `null` fields (`app/main.py`, `app/schemas.py`):**
  - *Hole:* `BrandProfileUpdate` allowed explicit `null` values for non-nullable DB columns (`name`, `product`, `audience`, `offer`), causing SQLAlchemy `IntegrityError` (500). `BrandProfileCreate` also accepted whitespace-only strings and `javascript:` website URLs.
  - *Fix:* Added Pydantic validators to strip and reject blank required strings, normalize/reject unsafe `website_url` schemes (`javascript:`, `data:`), and return `422` when explicit `null` values are sent on `PUT`.
- **Local File Disclosure & Weak URL Validation on `POST /api/rip` (`app/schemas.py`, `app/pipeline.py`, `app/adapters/downloader.py`):**
  - *Hole:* `RipRequest` accepted whitespace-only URLs (`"   "`), arbitrary schemes (`ftp://`), and arbitrary local paths like `/etc/passwd` or directories (`Path("/").exists()`), copying non-video files into served media storage.
  - *Fix:* Validated URLs to require non-blank strings and allowed schemes (`http://`, `https://`, `demo://`, `file://`), restricted local file ingestion to existing regular files with video extensions (`.mp4`, `.mov`, `.mkv`, `.webm`, `.m4v`, `.avi`), and added `db.rollback()` on pipeline errors.
- **Unvalidated `caption_style`, `aspect_ratios`, and `clip_paths` on `POST /api/assemble` (`app/schemas.py`, `app/pipeline.py`):**
  - *Hole:* Invalid `caption_style` values, unsupported `aspect_ratios` (e.g. `["99:1"]`), or empty `aspect_ratios: []` were silently accepted; `_resolve_input_clips()` allowed arbitrary filesystem paths outside `MEDIA_DIR`.
  - *Fix:* Validated `caption_style` against `CAPTION_STYLES` and `aspect_ratios` against `ASPECT_RATIO_PRESETS` (non-empty, returning `422` on invalid input), and constrained `_resolve_input_clips()` to files strictly inside `MEDIA_DIR` using `Path.is_relative_to()`.
- **Prefix-Bypass Path Traversal Check in Media, Render Download & SPA Static Routes (`app/main.py`):**
  - *Hole:* `str(target).startswith(str(media_root))` is vulnerable to sibling-directory prefix collisions (e.g. `media_secret`).
  - *Fix:* Replaced all path boundary checks with `Path.is_relative_to(...)` and `.is_file()`.
- **Silent Wrong-Variant Download on `GET /api/render/{job_id}/download` (`app/main.py`):**
  - *Hole:* Requesting an aspect ratio not rendered by a job (e.g. `?aspect_ratio=1:1` when only `9:16` was rendered) silently returned the `9:16` file mislabeled as `1x1.mp4`.
  - *Fix:* Return `404 Not Found` when an explicitly requested `aspect_ratio` is missing from `job.output_files`; default to the first variant only when `aspect_ratio` is omitted.
- **SQLite Concurrency Locking During Background Renders (`app/db.py`):**
  - *Hole:* SQLite connections lacked WAL mode, busy timeout, and `PRAGMA foreign_keys=ON`, risking `database is locked` errors while background render threads wrote progress alongside UI polling.
  - *Fix:* Enabled SQLite `timeout=30`, `PRAGMA journal_mode=WAL`, `PRAGMA busy_timeout=30000`, and `PRAGMA foreign_keys=ON`.
- **FFmpeg Missing / Audio-less Clip Crash in Silence Cutter (`app/adapters/auto_editor.py`):**
  - *Hole:* `cut_silences()` crashed if `ffmpeg` was unavailable or if a clip had no audio stream matching `[0:a]`.
  - *Fix:* Added graceful passthrough fallback when `ffmpeg` is missing or filtergraph trimming fails.
- **Malformed LLM Output Resilience & Copy Cleanliness (`app/adapters/llm.py`, `app/pipeline.py`):**
  - *Hole:* Non-dict items or non-numeric timestamps from LLM JSON could crash `run_transmute_pipeline()`, and fallback copy contained an ungrounded `"10,000+ 5-STAR REVIEWS"` / `"thousands of repeat buyers"` claim.
  - *Fix:* Hardened LLM JSON parsing and numeric coercion, and replaced fabricated review count copy with neutral, non-fabricated phrasing.
- **Incomplete CRUD & Export Coverage (`app/main.py`):**
  - *Hole:* Scripts and render jobs could not be deleted via API, and there were no JSON export endpoints for individual rips or scripts.
  - *Fix:* Added `DELETE /api/scripts/{script_id}`, `DELETE /api/render/{job_id}`, `GET /api/rips/{rip_id}/export.json`, and `GET /api/scripts/{script_id}/export.json`.

### 2. Startup Script & Standalone Repo Consistency
- **Missing Port-in-Use Check in `start.sh` (`start.sh`):**
  - *Hole:* `./start.sh` did not check whether port `8105` was already bound before starting.
  - *Fix:* Added `check_port_free()` (using `lsof`, `ss`, or Python socket bind fallback) that exits with code `1` and a clear actionable message when port `8105` is already in use.
- **Legacy Naming & Path References Removed:**
  - Replaced all old `Free Ad Ripper`, `free-ad-ripper`, `free_ad_ripper`, `free-tools/`, and monorepo path references across `README.md`, `start.sh`, `pyproject.toml`, `docker-compose.yml`, `.env.example`, `BLUEPRINT.md`, `app/`, `tests/`, and `web/` with **Open Ad Ripper** / `open-ad-ripper` / `https://github.com/utopis/open-ad-ripper`.
  - Rewrote `README.md` in the `open-ad-spy` style with Option 1 (1-Prompt Setup), Option 2 (1-Command Terminal Setup), Option 3 (Docker Compose), full config/env table, honest limitations, AI Commerce Community CTA, and accurate upstream open-source attribution.

### 3. Frontend UI, Responsiveness, Theme Persistence & Error/Empty States
- **Broken Mobile Layout at 375px (`Sidebar.tsx`, `TopBar.tsx`, `App.tsx`, all pages):**
  - *Hole:* Persistent `w-64` sidebar squeezed page content to ~119px on 375px mobile screens; several toolbars and inputs overflowed horizontally.
  - *Fix:* Converted `Sidebar` into a responsive desktop sidebar (`lg:flex`) + mobile slide-over drawer triggered by a hamburger button in `TopBar`, with responsive spacing (`p-4 sm:p-6`), wrapping action bars, and fluid input widths down to 375px.
- **Light/Dark Theme Not Persisted (`App.tsx`, `web/index.html`):**
  - *Hole:* Theme toggle reset to dark mode on every page reload.
  - *Fix:* Persisted theme preference in `localStorage` (`open-ad-ripper-theme`) with an inline `<head>` bootstrap script to avoid theme flash on load, and fixed light-mode contrast issues across cards, badges, Recharts axes/tooltips, and error banners.
- **Missing Global & Per-Page Loading, Error & Empty States (`App.tsx`, all 7 pages):**
  - *Hole:* `loadAll()`, `handleOpenRip()`, `api.getScript()`, `handleTransmute()`, `handleLaunchRender()`, `handleQuickDemoRender()`, `handleSubmit()`, `handleDelete()`, `loadSettings()`, `handleSave()`, and `handleResetDemo()` lacked `try/catch` error banners or loading skeletons; empty tables/lists/charts rendered blank spaces; FastAPI 422 validation error arrays displayed as `[object Object]`.
  - *Fix:* Added structured FastAPI validation error formatting in `api/client.ts`, global skeleton loader + retryable error banner in `App.tsx`, inline error alerts and clear empty states with action buttons on every list, table, and chart, plus 2-step confirmation on all destructive actions (delete rip/script/render/brand profile and reset demo dataset).
- **Missing UI Features & Bugs Fixed:**
  - Added missing `website_url` input and link display in `BrandProfilesPage.tsx`.
  - Wired `rip.scripts` display and quick-open navigation in `RipDetailPage.tsx`, reset `selectedBeatIdx` when switching rips, and added Export JSON buttons on `RipDetailPage` and `TransmuteStudioPage`.
  - Fixed stale `selectedRipId` / `selectedBrandId` / `activeScriptId` pointing to deleted records in `TransmuteStudioPage.tsx`.
  - Fixed table column sort toggle bug and added table-view Delete button in `RipLibraryPage.tsx`.
  - Fixed `TopBar` badge logic so `LIVE MODE` displays accurately even when seeded demo records exist, and added explicit `DEMO` badges on demo items across cards and tables.
  - Replaced full 7-endpoint polling every 2s in `RenderQueuePage.tsx` with a lightweight `/api/renders` background poll (`refreshRendersOnly`), added render job deletion, and extended safe-zone guides to `4:5` and `1:1` previews.
  - Added `SILENCE_MIN_DURATION`, `R2_PUBLIC_URL`, and `<select>` controls for `APP_MODE` and `OLLAMA_ENABLED` in `SettingsPage.tsx`.
  - Added safe `copyToClipboard()` fallback for non-HTTPS contexts.

---

## Final Verification Results (Actual Observed Output)

### 1. Python Automated Test Suite (`uv run pytest -q`)
```text
.......                                                                  [100%]
7 passed, 565 warnings in 10.34s
```
*(Warnings are upstream deprecation notices from `moviepy` NumPy 2.5 array reshape and `starlette.testclient` `httpx` notice.)*

### 2. Frontend TypeScript Typecheck & Production Build (`cd web && npm install --no-audit --no-fund && npm run build`)
```text
> open-ad-ripper-web@1.0.0 build
> tsc --noEmit && vite build

✓ 2008 modules transformed.
dist/index.html                   1.18 kB │ gzip:   0.61 kB
dist/assets/index-BIxoSl0b.css   33.86 kB │ gzip:   6.51 kB
dist/assets/index-CKbyfak6.js   682.95 kB │ gzip: 186.36 kB
✓ built in 2.49s
```

### 3. Live Server (`./start.sh` on Port 8105) & `curl` Endpoint Verification
- `./start.sh` created `.env` from `.env.example`, verified `.venv`, and started Uvicorn on `http://0.0.0.0:8105`.
- Second concurrent `./start.sh` invocation exited non-zero with: `❌ Port 8105 is already in use.`
- Verified via `curl` against `http://127.0.0.1:8105`:
  - `GET /` → `200` (serves Open Ad Ripper HTML)
  - `GET /api/health`, `GET /api/dashboard`, `GET /api/presets` → `200`
  - `GET /api/rips` (search + sort), `GET /api/rips/export.csv` → `200`
  - `POST /api/brand-profiles`, `PUT /api/brand-profiles/{id}`, `GET /api/brand-profiles/export.csv`, `DELETE /api/brand-profiles/{id}` → `200`; `PUT` with `{"name": null}` → `422`; `POST` blank name → `422`
  - `POST /api/rip` (synthetic), `GET /api/rips/{id}`, `GET /api/rips/{id}/beats.csv`, `GET /api/rips/{id}/export.json`, `DELETE /api/rips/{id}` → `200`; blank URL → `422`; `/etc/passwd` → `400`
  - `POST /api/transmute`, `GET /api/scripts/export.csv`, `GET /api/scripts/{id}/shot-list.csv`, `GET /api/scripts/{id}/export.json`, `DELETE /api/scripts/{id}` → `200`
  - `POST /api/assemble` (sync render), `GET /api/render/{id}`, `GET /api/render/{id}/download?aspect_ratio=9:16` (422,731-byte MP4), `GET /api/renders/export.csv`, `DELETE /api/render/{id}` → `200`; bad `caption_style` → `422`; bad `aspect_ratios` → `422`; unrendered ratio download → `404`
  - `GET /api/settings` → `200`; bad `SILENCE_THRESHOLD_DB` / `APP_MODE` → `422`
  - `GET /api/media/%2e%2e/%2e%2e/etc/passwd` → `404`
- Server stopped and port `8105` verified free (`PORT 8105 IS FREE`).
