# Open Ad Ripper — Agent Instructions

This repository ships with a full operator skill in **`SKILL.md`**. Always read `SKILL.md` before running commands or calling the API.

## Quick Start for Coding Agents (Claude Code / Cursor / Antigravity)

1. **Read `SKILL.md`** for exact REST endpoints, `.env` keys, and operator workflows.
2. **Boot the app** with `./start.sh` (defaults to `http://localhost:8105`).
3. **Verify health** via `curl -s http://localhost:8105/api/health` and confirm `"status": "ok"`.
4. **Automate via the local API** (`POST /api/brand-profiles`, `POST /api/rip`, `POST /api/transmute`, `POST /api/assemble`, `POST /api/settings`) rather than manually editing SQLite tables.
5. **Never hardcode secrets** in tracked files — persist API keys only through `.env` or `POST /api/settings`.
