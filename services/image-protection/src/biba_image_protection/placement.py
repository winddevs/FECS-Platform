"""Deterministic, hard-constrained logo placement."""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image


@dataclass(frozen=True, slots=True)
class Box:
    x: int
    y: int
    width: int
    height: int

    def intersects(self, other: Box) -> bool:
        return not (
            self.x + self.width <= other.x
            or other.x + other.width <= self.x
            or self.y + self.height <= other.y
            or other.y + other.height <= self.y
        )


@dataclass(frozen=True, slots=True)
class Placement:
    box: Box
    candidate: str
    busyness: float


def expand_mask(mask: np.ndarray, image_width: int, ratio: float = 0.01) -> np.ndarray:
    """Add a safety gutter around detected regions."""

    size = max(3, int(round(image_width * ratio)) | 1)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    return cv2.dilate(mask.astype(np.uint8), kernel, iterations=1).astype(bool)


def logo_size_for(
    image_size: tuple[int, int], logo_aspect_ratio: float, width_ratio: float
) -> tuple[int, int]:
    width, _height = image_size
    logo_width = max(24, int(round(width * width_ratio)))
    logo_height = max(12, int(round(logo_width / logo_aspect_ratio)))
    return logo_width, logo_height


def margin_for(image_width: int, ratio: float) -> int:
    return max(4, int(round(image_width * ratio)))


def _candidate_boxes(
    image_size: tuple[int, int], logo_size: tuple[int, int], margin: int
) -> list[tuple[str, Box]]:
    image_width, image_height = image_size
    logo_width, logo_height = logo_size
    right = image_width - margin - logo_width
    bottom = image_height - margin - logo_height
    center_x = (image_width - logo_width) // 2
    center_y = (image_height - logo_height) // 2

    candidates = [
        ("bottom-right", Box(right, bottom, logo_width, logo_height)),
        ("bottom-left", Box(margin, bottom, logo_width, logo_height)),
        ("top-right", Box(right, margin, logo_width, logo_height)),
        ("top-left", Box(margin, margin, logo_width, logo_height)),
        ("bottom-center", Box(center_x, bottom, logo_width, logo_height)),
        ("top-center", Box(center_x, margin, logo_width, logo_height)),
        ("right-center", Box(right, center_y, logo_width, logo_height)),
        ("left-center", Box(margin, center_y, logo_width, logo_height)),
    ]
    unique: list[tuple[str, Box]] = []
    seen: set[tuple[int, int, int, int]] = set()
    for name, box in candidates:
        key = (box.x, box.y, box.width, box.height)
        if key not in seen:
            seen.add(key)
            unique.append((name, box))
    return unique


def _fits(image_size: tuple[int, int], box: Box) -> bool:
    image_width, image_height = image_size
    return (
        box.x >= 0
        and box.y >= 0
        and box.x + box.width <= image_width
        and box.y + box.height <= image_height
    )


def _busyness(image: Image.Image, box: Box) -> float:
    """Lower is calmer: a plain studio wall should beat fabric texture."""

    patch = image.crop((box.x, box.y, box.x + box.width, box.y + box.height))
    gray = np.asarray(patch.convert("L"), dtype=np.float32)
    if gray.size == 0:
        return 1.0
    std = float(np.std(gray)) / 255.0
    gradient_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    gradient_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    edge_energy = (
        float(np.mean(np.abs(gradient_x)) + np.mean(np.abs(gradient_y))) / 510.0
    )
    return min(1.0, std * 0.65 + edge_energy * 0.35)


def choose_safe_placement(
    image: Image.Image,
    protected_mask: np.ndarray,
    logo_size: tuple[int, int],
    margin: int,
) -> Placement | None:
    """Choose the calmest candidate with zero protected-pixel overlap.

    The overlap check is deliberately a hard constraint.  There is no score
    trade-off that can make covering a detected person or garment acceptable.
    """

    image_size = image.size
    mask = expand_mask(protected_mask, image_size[0])
    best: Placement | None = None
    for index, (name, box) in enumerate(
        _candidate_boxes(image_size, logo_size, margin)
    ):
        if not _fits(image_size, box):
            continue
        protected_pixels = mask[box.y : box.y + box.height, box.x : box.x + box.width]
        if protected_pixels.size == 0 or bool(np.any(protected_pixels)):
            continue
        busyness = _busyness(image, box)
        # Earlier candidates win exact ties, keeping the familiar bottom-right
        # placement when several areas are equally calm.
        score = busyness + index * 1e-6
        if best is None or score < best.busyness:
            best = Placement(box=box, candidate=name, busyness=busyness)
    return best


def extended_canvas_size(
    image_size: tuple[int, int], logo_size: tuple[int, int], margin: int
) -> tuple[int, int]:
    return image_size[0], image_size[1] + logo_size[1] + margin * 2
