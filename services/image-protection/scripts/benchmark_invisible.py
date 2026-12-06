#!/usr/bin/env python3
"""Benchmark invisible-watermark strength, color mode and robustness.

Run from services/image-protection:

    python scripts/benchmark_invisible.py --limit 3

The benchmark uses visible_mode=omit so the numbers isolate the hidden layer.
It writes JSON results and prints a compact table.
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
from dataclasses import replace
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from biba_image_protection.detector import DisabledDetector
from biba_image_protection.engine import (
    ImageProtectionEngine,
    ProtectOptions,
    _load_source,
)
from biba_image_protection.settings import Settings

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_IMAGES = sorted(
    (ROOT / "apps/medusa/seed-assets/in-between").glob("*.jpg")
)
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "benchmark-results.json"


def _psnr(source: np.ndarray, output: np.ndarray) -> float:
    mse = float(np.mean((source - output) ** 2))
    if mse == 0:
        return 99.0
    return 20 * np.log10(255.0 / np.sqrt(mse))


def _ssim(source: np.ndarray, output: np.ndarray) -> float:
    source_gray = cv2.cvtColor(source, cv2.COLOR_RGB2GRAY).astype(np.float32)
    output_gray = cv2.cvtColor(output, cv2.COLOR_RGB2GRAY).astype(np.float32)
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2
    mu_x = cv2.GaussianBlur(source_gray, (11, 11), 1.5)
    mu_y = cv2.GaussianBlur(output_gray, (11, 11), 1.5)
    sigma_x = cv2.GaussianBlur(source_gray * source_gray, (11, 11), 1.5) - mu_x**2
    sigma_y = cv2.GaussianBlur(output_gray * output_gray, (11, 11), 1.5) - mu_y**2
    sigma_xy = (
        cv2.GaussianBlur(source_gray * output_gray, (11, 11), 1.5) - mu_x * mu_y
    )
    numerator = (2 * mu_x * mu_y + c1) * (2 * sigma_xy + c2)
    denominator = (mu_x**2 + mu_y**2 + c1) * (sigma_x + sigma_y + c2)
    return float(np.mean(numerator / denominator))


def _encoded(image: Image.Image, width: int, format: str, quality: int) -> bytes:
    height = round(image.height * width / image.width)
    resized = image.resize((width, height), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    if format == "WEBP":
        resized.save(buffer, format="WEBP", quality=quality, method=6)
    else:
        resized.save(buffer, format="JPEG", quality=quality, optimize=True)
    return buffer.getvalue()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--strengths", default="60,80,100,120,150")
    parser.add_argument("--modes", default="rgb,luminance")
    parser.add_argument("--limit", type=int, default=3)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    settings = Settings.from_env()
    strengths = [int(value) for value in args.strengths.split(",") if value]
    modes = [value.strip() for value in args.modes.split(",") if value.strip()]
    images = DEFAULT_IMAGES[: max(0, args.limit)]
    if not images:
        raise SystemExit("No benchmark images found")

    results: list[dict[str, object]] = []
    for path in images:
        source_bytes = path.read_bytes()
        for mode in modes:
            for strength in strengths:
                engine = ImageProtectionEngine(
                    replace(
                        settings,
                        invisible_watermark=True,
                        watermark_d1=strength,
                        watermark_color_mode=mode,
                    ),
                    DisabledDetector(),
                )
                result = asyncio.run(
                    engine.protect(
                        source_bytes,
                        path.name,
                        ProtectOptions(
                            profile_id="ecommerce", visible_mode="omit"
                        ),
                    )
                )
                source_image = _load_source(source_bytes)[0]
                output_image = Image.open(
                    io.BytesIO(result.image_bytes)
                ).convert("RGB")
                if source_image.size != output_image.size:
                    source_image = source_image.resize(
                        output_image.size, Image.Resampling.LANCZOS
                    )
                source = np.asarray(source_image, dtype=np.float32)
                output = np.asarray(output_image, dtype=np.float32)
                master_valid = engine.verify(
                    result.image_bytes, result.manifest
                ).valid
                webp = _encoded(output_image, 1080, "WEBP", 90)
                jpeg = _encoded(output_image, 1080, "JPEG", 85)
                webp_valid = engine.verify(webp, result.manifest).valid
                jpeg_valid = engine.verify(jpeg, result.manifest).valid
                results.append(
                    {
                        "image": path.name,
                        "mode": mode,
                        "d1": strength,
                        "psnr": round(_psnr(source, output), 3),
                        "ssim": round(_ssim(source, output), 5),
                        "changed_pixels": round(
                            float(
                                np.mean(
                                    np.any(source != output, axis=2)
                                )
                            )
                            * 100,
                            3,
                        ),
                        "master_valid": master_valid,
                        "webp1080_valid": webp_valid,
                        "jpeg1080_valid": jpeg_valid,
                    }
                )

    args.output.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("image mode d1 psnr ssim changed% master webp jpeg")
    for row in results:
        print(
            f"{row['image']} {row['mode']} {row['d1']} "
            f"{row['psnr']:.2f} {row['ssim']:.4f} "
            f"{row['changed_pixels']:.2f} "
            f"{row['master_valid']} {row['webp1080_valid']} "
            f"{row['jpeg1080_valid']}"
        )
    print(f"Wrote {args.output}")


if __name__ == "__main__":
    main()