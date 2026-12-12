"""Media storage adapter: local ./data/media + optional Cloudflare R2 / S3 mirror (lazy boto3)."""

from __future__ import annotations

from pathlib import Path

from app.config import get_settings


def to_media_relpath(file_path: Path | None) -> str | None:
    if not file_path:
        return None
    media_root = get_settings().media_path
    try:
        rel = file_path.resolve().relative_to(media_root.resolve())
        return rel.as_posix()
    except ValueError:
        return file_path.name


def to_media_url(rel_or_abs: str | None) -> str | None:
    if not rel_or_abs:
        return None
    if rel_or_abs.startswith("http://") or rel_or_abs.startswith("https://") or rel_or_abs.startswith("/api/media/"):
        return rel_or_abs
    cleaned = rel_or_abs.lstrip("/")
    return f"/api/media/{cleaned}"


def maybe_mirror_to_r2(local_path: Path, object_key: str) -> str | None:
    """Upload artifact to Cloudflare R2 / S3 if credentials are configured and boto3 is installed."""
    settings = get_settings()
    if not settings.has_r2_storage or not local_path.exists():
        return None
    try:
        import boto3  # type: ignore[import-not-found]
    except ImportError:
        return None

    client = boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
    )
    client.upload_file(str(local_path), settings.r2_bucket, object_key)
    if settings.r2_public_url:
        return f"{settings.r2_public_url.rstrip('/')}/{object_key}"
    return f"{settings.r2_endpoint.rstrip('/')}/{settings.r2_bucket}/{object_key}"
