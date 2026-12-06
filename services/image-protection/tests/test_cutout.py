from __future__ import annotations

import asyncio
import io
import stat
from dataclasses import replace
from pathlib import Path

import httpx
import pytest
from PIL import Image

from biba_image_protection.api import create_app, get_cutout_engine, get_settings
from biba_image_protection.cutout import (
    CliCutoutEngine,
    CutoutProcessError,
    CutoutResult,
)
from biba_image_protection.settings import Settings


def _png_bytes() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGBA", (7, 5), (10, 20, 30, 0)).save(buffer, format="PNG")
    return buffer.getvalue()


class FakeCutoutEngine:
    available = True

    async def remove_background(self, data: bytes) -> CutoutResult:
        assert data
        return CutoutResult(
            image_bytes=_png_bytes(),
            width=7,
            height=5,
            model="u2net_human_seg",
        )


def test_cutout_endpoint_is_disabled_by_default(
    settings: Settings, synthetic_image_bytes: bytes
) -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_cutout_engine] = lambda: FakeCutoutEngine()

    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://engine.test"
        ) as client:
            response = await client.post(
                "/v1/cutout",
                files={"file": ("studio.jpg", synthetic_image_bytes, "image/jpeg")},
            )
            assert response.status_code == 503
            assert response.json() == {"error": "Automatic cutout is disabled"}

    asyncio.run(run())


def test_cutout_endpoint_returns_rgba_png_and_dimensions(
    settings: Settings, synthetic_image_bytes: bytes
) -> None:
    enabled = replace(settings, cutout_enabled=True)
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: enabled
    app.dependency_overrides[get_cutout_engine] = lambda: FakeCutoutEngine()

    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://engine.test"
        ) as client:
            response = await client.post(
                "/v1/cutout",
                files={"file": ("studio.jpg", synthetic_image_bytes, "image/jpeg")},
            )
            assert response.status_code == 200, response.text
            assert response.headers["content-type"] == "image/png"
            assert response.headers["x-bibae-cutout-model"] == "u2net_human_seg"
            assert response.headers["x-bibae-cutout-width"] == "7"
            assert response.headers["x-bibae-cutout-height"] == "5"
            assert response.headers["cache-control"] == "no-store"
            with Image.open(io.BytesIO(response.content)) as image:
                assert image.mode == "RGBA"
                assert image.getpixel((0, 0))[3] == 0

    asyncio.run(run())


def test_cli_engine_invokes_the_binary_without_a_shell(
    tmp_path: Path, settings: Settings
) -> None:
    script = tmp_path / "fake-cutout"
    script.write_text(
        "#!/usr/bin/env python3\n"
        "import json, sys\n"
        "from PIL import Image\n"
        "args = dict(zip(sys.argv[1::2], sys.argv[2::2]))\n"
        "Image.new('RGBA', (3, 2), (1, 2, 3, 0)).save(args['--output'])\n"
        "print(json.dumps({'width': 3, 'height': 2}))\n"
    )
    script.chmod(script.stat().st_mode | stat.S_IXUSR)

    engine = CliCutoutEngine(
        replace(
            settings,
            cutout_enabled=True,
            cutout_binary=script,
            cutout_model=tmp_path / "u2net_human_seg.onnx",
            cutout_timeout_seconds=10,
        )
    )
    (tmp_path / "u2net_human_seg.onnx").write_bytes(b"test model")
    result = asyncio.run(engine.remove_background(b"input"))

    assert (result.width, result.height) == (3, 2)
    assert result.model == "u2net_human_seg"
    with Image.open(io.BytesIO(result.image_bytes)) as image:
        assert image.mode == "RGBA"


def test_cli_engine_reports_a_failed_process_without_leaking_stderr(
    tmp_path: Path, settings: Settings
) -> None:
    script = tmp_path / "fake-cutout"
    script.write_text("#!/bin/sh\necho secret-internal-path >&2\nexit 7\n")
    script.chmod(script.stat().st_mode | stat.S_IXUSR)

    engine = CliCutoutEngine(
        replace(
            settings,
            cutout_enabled=True,
            cutout_binary=script,
            cutout_model=tmp_path / "u2net_human_seg.onnx",
        )
    )
    (tmp_path / "u2net_human_seg.onnx").write_bytes(b"test model")
    with pytest.raises(CutoutProcessError) as caught:
        asyncio.run(engine.remove_background(b"input"))
    assert "secret-internal-path" not in str(caught.value)


def test_settings_read_cutout_opt_in_and_paths(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BIBAE_CUTOUT_ENABLED", "true")
    monkeypatch.setenv("BIBAE_CUTOUT_BINARY", "/opt/biba/bin/biba-cutout")
    monkeypatch.setenv("BIBAE_CUTOUT_MODEL", "/opt/biba/models/u2net_human_seg.onnx")
    monkeypatch.setenv("BIBAE_CUTOUT_TIMEOUT_SECONDS", "90")

    settings = Settings.from_env()

    assert settings.cutout_enabled is True
    assert settings.cutout_binary == Path("/opt/biba/bin/biba-cutout")
    assert settings.cutout_model == Path("/opt/biba/models/u2net_human_seg.onnx")
    assert settings.cutout_timeout_seconds == 90


def test_deployment_files_build_and_gate_the_rust_cutout() -> None:
    root = Path(__file__).resolve().parents[3]
    dockerfile = (root / "services/image-protection/Dockerfile").read_text()
    compose = (root / "infra/deploy/backend/docker-compose.yml").read_text()

    assert "FROM rust:" in dockerfile
    assert "cargo build --release --locked" in dockerfile
    assert "u2net_human_seg.onnx" in dockerfile
    assert "BIBAE_CUTOUT_ENABLED" in compose
    assert '"${IMAGE_PROTECTION_CUTOUT_ENABLED:-false}"' in compose
