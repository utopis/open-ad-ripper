#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "🚀 Starting Open Ad Ripper — Free AI Ad Ripper & Auto-Editor (AI Commerce Community)..."

if [ ! -f .env ] && [ -f .env.example ]; then
  echo "⚙️  First-time setup detected — creating .env from .env.example..."
  cp .env.example .env
fi

PORT_VAL=$(grep -E '^PORT=' .env 2>/dev/null | tail -n 1 | cut -d'=' -f2 | tr -d '[:space:]' || true)
PORT="${PORT:-${PORT_VAL:-8105}}"

check_port_free() {
  local target_port="$1"
  if command -v lsof >/dev/null 2>&1; then
    if lsof -iTCP:"${target_port}" -sTCP:LISTEN -Pn >/dev/null 2>&1; then
      return 1
    fi
  elif command -v ss >/dev/null 2>&1; then
    if ss -ltn "( sport = :${target_port} )" 2>/dev/null | grep -q ":${target_port}"; then
      return 1
    fi
  elif command -v python3 >/dev/null 2>&1; then
    if ! python3 -c "import socket, sys; s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 0); s.bind(('0.0.0.0', int(sys.argv[1]))); s.close()" "${target_port}" 2>/dev/null; then
      return 1
    fi
  fi
  return 0
}

if ! check_port_free "${PORT}"; then
  echo "❌ Port ${PORT} is already in use."
  echo "   Stop the process listening on port ${PORT}, or set PORT=<another_port> in .env and re-run ./start.sh."
  exit 1
fi

if [ "${USE_DOCKER:-0}" = "1" ]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "❌ Docker is not installed. Grab Docker Desktop free at https://www.docker.com/products/docker-desktop/"
    exit 1
  fi
  echo "🐳 Booting Open Ad Ripper via Docker Compose on port ${PORT}..."
  PORT="$PORT" docker compose up -d --build
  echo ""
  echo "✅ Open Ad Ripper is starting up in Docker!"
  echo "👉 Open http://localhost:${PORT} in your browser"
  exit 0
fi

if ! command -v uv >/dev/null 2>&1; then
  echo "❌ uv is not installed. Install it in one command: curl -LsSf https://astral.sh/uv/install.sh | sh"
  exit 1
fi

if [ ! -d ".venv" ]; then
  echo "📦 Installing Python dependencies with uv..."
  uv sync --extra dev
else
  echo "📦 Verifying Python environment with uv..."
  uv sync --extra dev >/dev/null 2>&1 || uv sync --extra dev
fi

if [ ! -d "web/dist" ] || [ ! -f "web/dist/index.html" ]; then
  if ! command -v npm >/dev/null 2>&1; then
    echo "❌ npm is not installed and web/dist is missing. Install Node.js 20+ from https://nodejs.org"
    exit 1
  fi
  echo "🎨 Building obsidian frontend (web/dist)..."
  (cd web && npm install --no-audit --no-fund && npm run build)
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "⚠️  ffmpeg not found on PATH — synthetic demo renders and silence removal work best with ffmpeg installed (brew install ffmpeg / apt install ffmpeg)."
fi

mkdir -p data/media

echo ""
echo "✅ Open Ad Ripper is ready!"
echo "👉 Open http://localhost:${PORT} in your browser"
echo "💡 Press Ctrl+C to stop the server."
echo ""

exec uv run uvicorn app.main:app --host 0.0.0.0 --port "${PORT}"
