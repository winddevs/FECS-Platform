from __future__ import annotations

import asyncio
import base64
import json

import httpx

from biba_image_protection.api import create_app, get_engine
from biba_image_protection.detector import DetectionResult, Region
from biba_image_protection.engine import ImageProtectionEngine


def _decode_manifest_header(value: str) -> dict[str, object]:
    padding = "=" * (-len(value) % 4)
    return json.loads(base64.urlsafe_b64decode(value + padding))


def test_native_telemetry_is_disabled() -> None:
    # FastAPI 0.165.1 calls opentelemetry get_logger with positional args,
    # which opentelemetry-api 1.46 rejects. The engine does not need it.
    app = create_app()
    assert app._native_telemetry.enabled() is False


def test_http_protect_and_verify_round_trip(
    engine: ImageProtectionEngine, synthetic_image_bytes: bytes
) -> None:
    app = create_app()
    app.dependency_overrides[get_engine] = lambda: engine

    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://engine.test"
        ) as client:
            health = await client.get("/healthz")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"

            profiles = await client.get("/v1/profiles")
            assert profiles.status_code == 200
            assert len(profiles.json()["profiles"]) == 3

            protected = await client.post(
                "/v1/protect",
                files={"file": ("studio.jpg", synthetic_image_bytes, "image/jpeg")},
                data={"profile": "ecommerce", "visible_mode": "auto"},
            )
            assert protected.status_code == 200, protected.text
            assert protected.headers["content-type"] == "image/png"
            assert protected.headers["x-bibae-protection-status"] == "protected"
            watermark_id = protected.headers["x-bibae-watermark-id"]
            assert watermark_id.startswith("bb_")
            manifest = _decode_manifest_header(protected.headers["x-bibae-manifest"])
            assert manifest["watermark_id"] == watermark_id
            assert manifest["provenance"]["self_verified"] is True

            verified = await client.post(
                "/v1/verify",
                files={"file": ("protected.png", protected.content, "image/png")},
                data={
                    "manifest": json.dumps(manifest),
                    "watermark_id": watermark_id,
                },
            )
            assert verified.status_code == 200, verified.text
            assert verified.json()["valid"] is True
            assert verified.json()["watermark_id"] == watermark_id

    asyncio.run(run())


class DenseDetector:
    provider = "dense-test"

    def __init__(self, regions: tuple[Region, ...]) -> None:
        self.regions = regions

    async def detect(
        self, image_path: object, width: int, height: int
    ) -> DetectionResult:
        return DetectionResult(
            status="ok", provider=self.provider, regions=self.regions
        )


def test_manifest_header_stays_below_http_header_limit(
    settings, synthetic_image_bytes: bytes
) -> None:
    """Node's default HTTP header limit is 16 KB; the manifest must fit."""
    regions = tuple(
        Region(
            label="person",
            confidence=0.9,
            polygon=tuple(
                (
                    float((index * 17 + point * 31) % 1600),
                    float((index * 43 + point * 19) % 2000),
                )
                for point in range(24)
            ),
        )
        for index in range(150)
    )
    engine = ImageProtectionEngine(settings, DenseDetector(regions))
    app = create_app()
    app.dependency_overrides[get_engine] = lambda: engine

    async def run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://engine.test"
        ) as client:
            protected = await client.post(
                "/v1/protect",
                files={"file": ("studio.jpg", synthetic_image_bytes, "image/jpeg")},
                data={"profile": "ecommerce", "visible_mode": "auto"},
            )
            assert protected.status_code == 200, protected.text
            header_value = protected.headers["x-bibae-manifest"]
            assert len(header_value.encode("ascii")) < 16 * 1024
            manifest = _decode_manifest_header(header_value)
            assert manifest["detection"]["region_count"] == len(regions)
            assert all(
                "polygon" not in region
                for region in manifest["detection"].get("regions", [])
            )

    asyncio.run(run())
