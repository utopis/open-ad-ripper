# Stage 1: Build the React + Vite frontend
FROM node:22-slim AS web-builder
WORKDIR /build/web

COPY web/package.json web/package-lock.json* ./
RUN npm install
COPY web/ ./
RUN npm run build

# Stage 2: Python 3.13 + uv + ffmpeg runtime
FROM python:3.13-slim AS runtime
WORKDIR /app

# ffmpeg + fonts + OpenCV runtime libs for PySceneDetect and MoviePy
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    fonts-liberation \
    libglib2.0-0 \
    libgl1 \
    && rm -rf /var/lib/apt/lists/*

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /usr/local/bin/

# Install Python dependencies first for layer caching
COPY pyproject.toml README.md ./
RUN uv venv /app/.venv && uv pip install --python /app/.venv/bin/python -e .

# Copy backend code and built frontend
COPY app ./app
COPY --from=web-builder /build/web/dist ./web/dist

ENV PATH="/app/.venv/bin:$PATH"
ENV PORT=8105
ENV HOST=0.0.0.0
ENV FORWARDED_ALLOW_IPS="127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7"

EXPOSE 8105

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8105}"]
