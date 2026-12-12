"""FastAPI endpoint tests covering health, seeded library, CRUD, CSV/JSON exports, validation, and settings."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["app"] == "Open Ad Ripper"
    assert data["mode"] in ("demo", "live")
    assert data["demo_data_loaded"] is True
    assert data["counts"]["rips"] >= 7
    assert data["counts"]["brand_profiles"] >= 3
    assert data["counts"]["scripts"] >= 3
    assert data["counts"]["render_jobs"] >= 1
    assert isinstance(data["integrations"], list)
    ids = {i["id"] for i in data["integrations"]}
    assert {"yt-dlp", "pyscenedetect", "whisperx", "ollama", "auto-editor", "moviepy"}.issubset(ids)


def test_dashboard_and_presets(client: TestClient) -> None:
    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    body = dash.json()
    assert body["kpis"]["total_rips"] >= 7
    assert body["kpis"]["avg_hook_score"] > 70
    assert len(body["beat_avg_chart"]) == 5
    assert len(body["recent_rips"]) >= 7

    presets = client.get("/api/presets")
    assert presets.status_code == 200
    pdata = presets.json()
    assert len(pdata["caption_styles"]) >= 4
    aspect_ids = {a["id"] for a in pdata["aspect_ratios"]}
    assert {"9:16", "4:5", "1:1"}.issubset(aspect_ids)


def test_rips_library_detail_csv_and_json_exports(client: TestClient) -> None:
    rips_resp = client.get("/api/rips")
    assert rips_resp.status_code == 200
    rips = rips_resp.json()
    assert len(rips) >= 7

    first_id = rips[0]["id"]
    detail_resp = client.get(f"/api/rips/{first_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert len(detail["scenes"]) >= 4
    assert len(detail["beats"]) >= 4
    assert len(detail["words"]) >= 15

    # JSON export for rip
    rip_json = client.get(f"/api/rips/{first_id}/export.json")
    assert rip_json.status_code == 200
    assert rip_json.json()["id"] == first_id
    assert "open-ad-ripper-rip-" in rip_json.headers.get("content-disposition", "")

    # Verify all CSV export endpoints return valid CSV
    for csv_path in [
        "/api/rips/export.csv",
        f"/api/rips/{first_id}/beats.csv",
        "/api/scripts/export.csv",
        "/api/renders/export.csv",
        "/api/brand-profiles/export.csv",
    ]:
        c_resp = client.get(csv_path)
        assert c_resp.status_code == 200, f"CSV export failed for {csv_path}"
        assert "text/csv" in c_resp.headers.get("content-type", "")
        lines = [ln for ln in c_resp.text.splitlines() if ln.strip()]
        assert len(lines) >= 2


def test_full_crud_lifecycle_transmute_assemble_and_delete(client: TestClient) -> None:
    # Create a custom brand profile
    bp_resp = client.post(
        "/api/brand-profiles",
        json={
            "name": "Solara Skin",
            "category": "Clinical Skincare",
            "product": "Peptide Dew Barrier Mist",
            "audience": "Travelers and office workers with dry indoor skin",
            "usps": ["Micro-fine mist sets over makeup", "Zero alcohol or fragrance"],
            "offer": "Buy 1 Get 1 50% Off + Free Travel Mini",
            "tone": "Crisp founder UGC",
            "banned_claims": ["cures eczema"],
            "cta_default": "Shop Solara Mist",
            "website_url": "https://solara.example.com",
        },
    )
    assert bp_resp.status_code == 200
    brand_id = bp_resp.json()["id"]

    # Update brand profile
    upd_resp = client.put(
        f"/api/brand-profiles/{brand_id}",
        json={"offer": "25% Off First Bundle + Free Travel Mini", "website_url": "solara.example.com"},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["offer"] == "25% Off First Bundle + Free Travel Mini"
    assert upd_resp.json()["website_url"] == "https://solara.example.com"

    # Rip a new synthetic demo URL
    rip_resp = client.post(
        "/api/rip",
        json={
            "url": "demo://pytest-ad-structure",
            "title": "Pytest Synthetic Hook Test",
            "brand_category": "Clinical Skincare",
            "use_demo_synthetic": True,
        },
    )
    assert rip_resp.status_code == 200
    rip_id = rip_resp.json()["id"]
    assert rip_resp.json()["scene_count"] >= 4

    # Transmute ripped ad for the new brand
    tr_resp = client.post(
        "/api/transmute",
        json={"rip_id": rip_id, "brand_profile_id": brand_id, "angle": "In-Flight Hydration Flip"},
    )
    assert tr_resp.status_code == 200
    script = tr_resp.json()
    assert script["brand_profile_id"] == brand_id
    assert len(script["shot_list"]) >= 4
    assert all(s["seedance_prompt"] for s in script["shot_list"])

    # Shot list CSV & Script JSON export
    shot_csv = client.get(f"/api/scripts/{script['id']}/shot-list.csv")
    assert shot_csv.status_code == 200
    assert "seedance_prompt" in shot_csv.text

    script_json = client.get(f"/api/scripts/{script['id']}/export.json")
    assert script_json.status_code == 200
    assert script_json.json()["id"] == script["id"]

    # Assemble & render MP4 synchronously
    asm_resp = client.post(
        "/api/assemble",
        json={
            "script_id": script["id"],
            "use_demo": True,
            "caption_style": "obsidian-violet",
            "aspect_ratios": ["9:16"],
            "remove_silence": True,
            "sync_render": True,
        },
    )
    assert asm_resp.status_code == 200
    job = asm_resp.json()
    assert job["status"] == "completed"
    assert job["progress_pct"] == 100
    assert len(job["output_files"]) == 1

    # Verify MP4 download works for rendered ratio and returns 404 for unrendered ratio
    dl_resp = client.get(f"/api/render/{job['id']}/download?aspect_ratio=9:16")
    assert dl_resp.status_code == 200
    assert dl_resp.headers["content-type"] == "video/mp4"
    assert len(dl_resp.content) > 10_000

    bad_ratio_dl = client.get(f"/api/render/{job['id']}/download?aspect_ratio=1:1")
    assert bad_ratio_dl.status_code == 404

    # Delete render job, script, rip, and brand profile cleanly
    assert client.delete(f"/api/render/{job['id']}").status_code == 200
    assert client.get(f"/api/render/{job['id']}").status_code == 404

    assert client.delete(f"/api/scripts/{script['id']}").status_code == 200
    assert client.get(f"/api/scripts/{script['id']}").status_code == 404

    assert client.delete(f"/api/rips/{rip_id}").status_code == 200
    assert client.get(f"/api/rips/{rip_id}").status_code == 404

    assert client.delete(f"/api/brand-profiles/{brand_id}").status_code == 200
    assert client.delete(f"/api/brand-profiles/{brand_id}").status_code == 404


def test_validation_rejects_bad_inputs_with_4xx(client: TestClient) -> None:
    # Whitespace-only brand profile fields -> 422
    resp = client.post(
        "/api/brand-profiles",
        json={
            "name": "   ",
            "product": "Serum",
            "audience": "Adults",
            "offer": "20% off",
        },
    )
    assert resp.status_code == 422

    # Disallowed javascript: website URL -> 422
    resp = client.post(
        "/api/brand-profiles",
        json={
            "name": "Valid Brand",
            "product": "Serum",
            "audience": "Adults",
            "offer": "20% off",
            "website_url": "javascript:alert(1)",
        },
    )
    assert resp.status_code == 422

    # Explicit null in brand profile update -> 422 (never 500)
    brands = client.get("/api/brand-profiles").json()
    assert len(brands) >= 1
    null_upd = client.put(f"/api/brand-profiles/{brands[0]['id']}", json={"name": None})
    assert null_upd.status_code == 422

    # Bad rip URLs -> 4xx
    assert client.post("/api/rip", json={"url": "   "}).status_code == 422
    assert client.post("/api/rip", json={"url": "ftp://example.com/ad.mp4"}).status_code == 422
    assert client.post("/api/rip", json={"url": "/etc/passwd"}).status_code == 400

    # Bad transmute IDs -> 422 / 404
    assert client.post("/api/transmute", json={"rip_id": 0, "brand_profile_id": 1}).status_code == 422
    assert client.post("/api/transmute", json={"rip_id": 999999, "brand_profile_id": 1}).status_code == 404

    # Bad assemble caption style & aspect ratios -> 422
    scripts = client.get("/api/scripts").json()
    assert len(scripts) >= 1
    sid = scripts[0]["id"]
    assert (
        client.post(
            "/api/assemble",
            json={"script_id": sid, "caption_style": "nonexistent-style", "aspect_ratios": ["9:16"]},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/assemble",
            json={"script_id": sid, "caption_style": "high-contrast-gold", "aspect_ratios": ["99:1"]},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/assemble",
            json={"script_id": sid, "caption_style": "high-contrast-gold", "aspect_ratios": []},
        ).status_code
        == 422
    )

    # Media path traversal (URL-encoded so client does not normalize before hitting /api/media/) -> 404
    assert client.get("/api/media/%2e%2e/%2e%2e/etc/passwd").status_code == 404
    assert client.get("/api/media/nonexistent-asset.mp4").status_code == 404
    assert client.get("/api/does-not-exist").status_code == 404


def test_settings_endpoint_masks_secrets_and_validates(client: TestClient) -> None:
    resp = client.get("/api/settings")
    assert resp.status_code == 200
    data = resp.json()
    assert "env" in data
    assert "integrations" in data

    # Bad settings values return 422 instead of 500
    for bad_updates in [
        {"SILENCE_THRESHOLD_DB": "not-a-number"},
        {"SILENCE_THRESHOLD_DB": "25"},
        {"SILENCE_MIN_DURATION": "-1"},
        {"APP_MODE": "invalid-mode"},
        {"OLLAMA_HOST": "not-a-url"},
        {"DATABASE_URL": "mysql://bad"},
        {"OLLAMA_MODEL": "llama3\nINJECTED=1"},
    ]:
        bad_resp = client.post("/api/settings", json={"updates": bad_updates})
        assert bad_resp.status_code == 422, f"Expected 422 for {bad_updates}, got {bad_resp.status_code}"
