from __future__ import annotations

from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]


def test_backend_compose_runs_image_protection_on_private_network() -> None:
    compose = yaml.safe_load(
        (ROOT / "infra/deploy/backend/docker-compose.yml").read_text()
    )
    services = compose["services"]

    assert "image-protection" in services
    assert "imagesorcery" in services

    engine = services["image-protection"]
    detector = services["imagesorcery"]

    assert engine["environment"]["BIBAE_DETECTOR_MODE"] == "imagesorcery"
    assert (
        engine["environment"]["BIBAE_IMAGESORCERY_URL"]
        == "http://imagesorcery:8000/mcp"
    )
    assert "yoloe-11s-seg-pf.pt" in engine["environment"]["BIBAE_IMAGESORCERY_MODEL"]
    assert engine["environment"]["BIBAE_WATERMARK_KEY_ID"]
    assert (
        engine["environment"]["BIBAE_MAX_MASTER_SIDE"]
        == "${IMAGE_PROTECTION_MAX_MASTER_SIDE:-3840}"
    )
    assert (
        engine["environment"]["BIBAE_INVISIBLE_WATERMARK"]
        == "${IMAGE_PROTECTION_INVISIBLE_WATERMARK:-false}"
    )
    assert (
        engine["environment"]["BIBAE_DETECTOR_TIMEOUT_SECONDS"]
        == "${IMAGE_PROTECTION_DETECTOR_TIMEOUT_SECONDS:-60}"
    )
    assert engine["environment"]["BIBAE_LOGO_PATH"] == "/app/assets/logo.png"
    assert engine["depends_on"]["imagesorcery"]["condition"] == "service_healthy"
    assert any(
        "BACKEND_PRIVATE_IP" in str(port) and "8090:8080" in str(port)
        for port in engine["ports"]
    )
    assert "ports" not in detector
    assert detector["expose"] == ["8000"] or detector["expose"] == [8000]

    volumes = compose["volumes"]
    assert "image_protection_work" in volumes
    assert "imagesorcery_models" in volumes


def test_logo_asset_is_present_and_decodable() -> None:
    from biba_image_protection.rendering import LogoRenderer

    logo = ROOT / "services/image-protection/assets/logo.png"
    renderer = LogoRenderer(logo)

    assert logo.is_file()
    assert renderer.is_custom
    assert renderer.aspect_ratio > 0


def test_deploy_script_builds_ships_and_configures_image_protection() -> None:
    script = (ROOT / "scripts/deploy.sh").read_text()

    assert "fecs-image-protection" in script
    assert "fecs-imagesorcery" in script
    assert "IMAGE_PROTECTION_API_KEY" in script
    assert "IMAGE_PROTECTION_WATERMARK_SECRET" in script
    assert "image-protection)" in script
    assert "IMAGE_PROTECTION_URL" in script
    assert "8090" in script


def test_backend_and_store_env_templates_keep_protection_opt_in() -> None:
    deploy_script = (ROOT / "scripts/deploy.sh").read_text()
    store_template = (ROOT / "apps/store/.env.template").read_text()

    assert "IMAGE_PROTECTION_ENABLED=false" in deploy_script
    assert "IMAGE_PROTECTION_URL=" in store_template
    assert "IMAGE_PROTECTION_TIMEOUT_MS=180000" in deploy_script
    assert "IMAGE_PROTECTION_TIMEOUT_MS=180000" in store_template
