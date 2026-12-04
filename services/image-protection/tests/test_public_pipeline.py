from __future__ import annotations

import asyncio
import io

import numpy as np
import pytest
from PIL import Image

from biba_image_protection.detector import DisabledDetector
from biba_image_protection.engine import ImageProtectionEngine, ProtectOptions


@pytest.fixture(scope="module")
def protected_master(settings, fashion_image_bytes: bytes):
    engine = ImageProtectionEngine(settings, DisabledDetector())
    result = asyncio.run(
        engine.protect(
            fashion_image_bytes,
            "lookbook.webp",
            # Isolate provenance from visible branding in this test.  The
            # public imgproxy-like transform below is what must be survived.
            ProtectOptions(profile_id="ecommerce", visible_mode="omit"),
        )
    )
    return engine, result


def _public_derivative(master: Image.Image, width: int, format: str) -> bytes:
    height = round(master.height * width / master.width)
    resized = master.resize((width, height), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    if format == "WEBP":
        resized.save(buffer, format="WEBP", quality=78, method=6)
    else:
        resized.save(buffer, format="JPEG", quality=85, optimize=True)
    return buffer.getvalue()


def test_public_webp_derivatives_remain_traceable(protected_master) -> None:
    engine, result = protected_master
    master = Image.open(io.BytesIO(result.image_bytes)).convert("RGB")

    for width in (1920, 1200, 1080, 828, 750, 640):
        derivative = _public_derivative(master, width, "WEBP")
        verified = engine.verify(derivative, result.manifest, result.watermark_id)
        assert verified.valid, f"WebP {width}px: {verified.error}"
        assert verified.watermark_id == result.watermark_id
        assert not verified.below_minimum_width


def test_public_jpeg_derivative_remains_traceable(protected_master) -> None:
    engine, result = protected_master
    master = Image.open(io.BytesIO(result.image_bytes)).convert("RGB")
    derivative = _public_derivative(master, 1200, "JPEG")

    verified = engine.verify(derivative, result.manifest, result.watermark_id)
    assert verified.valid, verified.error
    assert verified.watermark_id == result.watermark_id


def test_invisible_watermark_stays_within_visual_difference_budget(
    protected_master, fashion_image_bytes: bytes
) -> None:
    _engine, result = protected_master
    protected = Image.open(io.BytesIO(result.image_bytes)).convert("RGB")
    original = Image.open(io.BytesIO(fashion_image_bytes)).convert("RGB")
    original = original.resize(protected.size, Image.Resampling.LANCZOS)

    mean_absolute_difference = float(
        np.mean(
            np.abs(
                np.asarray(protected, dtype=np.float32)
                - np.asarray(original, dtype=np.float32)
            )
        )
    )
    # This is a regression guard, not a claim of perceptual invisibility.
    # Brand QA should still inspect real fabric textures and skin tones.
    assert mean_absolute_difference < 12.0
