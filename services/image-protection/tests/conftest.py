from __future__ import annotations

import io
import os
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

os.environ.setdefault("BIBAE_ENV", "development")
os.environ.setdefault("BIBAE_DETECTOR_MODE", "disabled")
os.environ.setdefault(
    "BIBAE_WATERMARK_SECRET", "test-secret-that-is-at-least-32-bytes-long"
)
os.environ.setdefault("BIBAE_WATERMARK_KEY_ID", "test-v1")

from biba_image_protection.detector import DetectionResult, Region
from biba_image_protection.engine import ImageProtectionEngine
from biba_image_protection.settings import Settings


@pytest.fixture(scope="session")
def settings() -> Settings:
    return Settings.from_env()


class FakeDetector:
    provider = "fake-detector"

    def __init__(self, regions: tuple[Region, ...] | None = None) -> None:
        self.regions = regions

    async def detect(
        self, image_path: Path, width: int, height: int
    ) -> DetectionResult:
        if self.regions is None:
            regions = (
                Region(
                    label="person",
                    confidence=0.99,
                    polygon=(
                        (width * 0.32, height * 0.04),
                        (width * 0.72, height * 0.04),
                        (width * 0.72, height * 0.96),
                        (width * 0.32, height * 0.96),
                    ),
                ),
            )
        else:
            regions = self.regions
        return DetectionResult(status="ok", provider=self.provider, regions=regions)


@pytest.fixture()
def fake_detector() -> FakeDetector:
    return FakeDetector()


@pytest.fixture()
def engine(settings: Settings) -> ImageProtectionEngine:
    return ImageProtectionEngine(settings, FakeDetector())


@pytest.fixture(scope="session")
def fashion_image_bytes() -> bytes:
    path = (
        Path(__file__).resolve().parents[3]
        / "apps/store/src/endpoints/seed/image-post1.webp"
    )
    if path.exists():
        return path.read_bytes()

    image = Image.new("RGB", (1600, 2000), (222, 216, 208))
    draw = ImageDraw.Draw(image)
    draw.rectangle((450, 100, 1180, 1900), fill=(65, 76, 91))
    draw.ellipse((650, 220, 980, 550), fill=(174, 139, 117))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=95)
    return buffer.getvalue()


@pytest.fixture(scope="session")
def synthetic_image_bytes() -> bytes:
    image = Image.new("RGB", (1600, 2000), (232, 228, 222))
    draw = ImageDraw.Draw(image)
    draw.rectangle((480, 0, 1200, 2000), fill=(70, 80, 90))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=95)
    return buffer.getvalue()
