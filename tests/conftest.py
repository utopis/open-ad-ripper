"""Shared pytest fixtures with isolated SQLite DB & media directory."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="session")
def client(tmp_path_factory: pytest.TempPathFactory) -> TestClient:
    tmp_dir: Path = tmp_path_factory.mktemp("open_ad_ripper_test")
    db_file = tmp_dir / "test_ad_ripper.db"
    media_dir = tmp_dir / "media"
    media_dir.mkdir(parents=True, exist_ok=True)

    os.environ["DATABASE_URL"] = f"sqlite:///{db_file}"
    os.environ["MEDIA_DIR"] = str(media_dir)
    os.environ["APP_MODE"] = "demo"
    os.environ["OLLAMA_ENABLED"] = "false"
    os.environ["ANTHROPIC_API_KEY"] = ""
    os.environ["GEMINI_API_KEY"] = ""

    from app.config import reload_settings
    from app.db import create_session, init_db, reconfigure_database
    from app.seed import seed_demo_data

    reload_settings()
    reconfigure_database(f"sqlite:///{db_file}")
    init_db()

    db = create_session()
    try:
        seed_demo_data(db, force_reset=True)
    finally:
        db.close()

    from app.main import app

    with TestClient(app) as tc:
        yield tc
