"""Protected-region detection.

ImageSorcery is an MCP server, so the engine talks to it through a small
adapter instead of importing model code into the API process.  The detector can
be replaced (or disabled) without changing placement or watermark logic.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol

import numpy as np
from fastmcp import Client

Point = tuple[float, float]


# Prompt-free YOLOE detects scene objects too. These are safe to cover with a
# logo (they are not the model or the merchandise). Unknown labels are kept as
# protected so a new clothing class cannot silently become a valid placement
# area. This keeps the placement constraint conservative.
BACKGROUND_LABELS = frozenset(
    {
        "background",
        "darkness",
        "light",
        "shadow",
        "reflection",
        "wall",
        "floor",
        "ceiling",
        "sky",
        "cloud",
        "curtain",
        "window",
        "door",
        "furniture",
        "chair",
        "seat",
        "table",
        "desk",
        "sofa",
        "bed",
        "lamp",
        "plant",
        "tree",
        "grass",
        "water",
        "building",
        "car",
        "wheel",
        "tire",
        "road",
        "sidewalk",
        "pillar",
        "column",
        "shelf",
        "cabinet",
        "drawer",
        "bench",
        "stool",
        "rug",
        "carpet",
        "tile",
        "wood",
        "stone",
        "marble",
        "brick",
        "sand",
        "snow",
        "mountain",
        "sea",
        "ocean",
        "river",
        "lake",
        "field",
        "garden",
        "fence",
        "stairs",
        "staircase",
        "escalator",
        "elevator",
        "arch",
        "roof",
        "tower",
        "bridge",
    }
)


class DetectorUnavailable(RuntimeError):
    """Raised when protected regions cannot be established safely."""


@dataclass(frozen=True, slots=True)
class Region:
    label: str
    confidence: float
    polygon: tuple[Point, ...]


@dataclass(frozen=True, slots=True)
class DetectionResult:
    status: str
    provider: str
    regions: tuple[Region, ...] = ()
    error: str | None = None

    def as_dict(self) -> dict[str, object]:
        return {
            "status": self.status,
            "provider": self.provider,
            "region_count": len(self.regions),
            "regions": [
                {
                    "label": region.label,
                    "confidence": round(region.confidence, 4),
                    "polygon": [[round(x, 2), round(y, 2)] for x, y in region.polygon],
                }
                for region in self.regions
            ],
            "error": self.error,
        }


class RegionDetector(Protocol):
    async def detect(
        self, image_path: Path, width: int, height: int
    ) -> DetectionResult:
        """Return person/garment regions in the image's pixel coordinates."""


def _structured_data(result: Any) -> dict[str, Any]:
    # FastMCP's `data` can contain Root() placeholders for some tool return
    # types; structured_content holds the actual JSON payload.
    structured = getattr(result, "structured_content", None)
    if isinstance(structured, dict):
        return structured
    data = getattr(result, "data", None)
    if isinstance(data, dict):
        return data
    for item in getattr(result, "content", ()):
        text = getattr(item, "text", None)
        if isinstance(text, str):
            try:
                parsed = json.loads(text)
            except json.JSONDecodeError:
                continue
            if isinstance(parsed, dict):
                return parsed
    raise DetectorUnavailable("ImageSorcery returned an unreadable tool response")


def _polygon_from_object(item: dict[str, Any]) -> tuple[Point, ...] | None:
    polygon = item.get("polygon")
    if isinstance(polygon, list) and len(polygon) >= 3:
        points: list[Point] = []
        for point in polygon:
            if (
                isinstance(point, (list, tuple))
                and len(point) >= 2
                and isinstance(point[0], (int, float))
                and isinstance(point[1], (int, float))
            ):
                points.append((float(point[0]), float(point[1])))
        if len(points) >= 3:
            return tuple(points)

    bbox = item.get("bbox")
    if (
        isinstance(bbox, list)
        and len(bbox) == 4
        and all(isinstance(value, (int, float)) for value in bbox)
    ):
        x1, y1, x2, y2 = (float(value) for value in bbox)
        return ((x1, y1), (x2, y1), (x2, y2), (x1, y2))
    return None


@dataclass(slots=True)
class ImageSorceryMCPDetector:
    url: str
    model_name: str = "yoloe-11s-seg-pf.pt"
    confidence: float = 0.35
    timeout_seconds: int = 45
    provider: str = field(init=False)

    def __post_init__(self) -> None:
        self.provider = f"imagesorcery-mcp:{self.model_name}"

    async def detect(
        self, image_path: Path, width: int, height: int
    ) -> DetectionResult:
        regions: list[Region] = []
        try:
            async with Client(self.url, timeout=self.timeout_seconds) as client:
                try:
                    result = await client.call_tool(
                        "detect",
                        {
                            "input_path": str(image_path),
                            "confidence": self.confidence,
                            "model_name": self.model_name,
                            "return_geometry": True,
                            "geometry_format": "polygon",
                        },
                        timeout=self.timeout_seconds,
                    )
                except Exception as exc:
                    if "does not support segmentation" not in str(exc).lower():
                        raise
                    # ImageSorcery raises this when the model returns no
                    # boxes at all (masks is None), not only when the model
                    # is the wrong type. Distinguish an empty scene from a
                    # real detection without geometry before failing closed.
                    probe = await client.call_tool(
                        "detect",
                        {
                            "input_path": str(image_path),
                            "confidence": self.confidence,
                            "model_name": self.model_name,
                            "return_geometry": False,
                        },
                        timeout=self.timeout_seconds,
                    )
                    probe_data = _structured_data(probe)
                    probe_detections = probe_data.get("detections", [])
                    if isinstance(probe_detections, list) and probe_detections:
                        raise DetectorUnavailable(
                            "ImageSorcery returned detections without "
                            "segmentation masks; refusing to place a logo"
                        ) from exc
                    return DetectionResult(
                        status="ok", provider=self.provider, regions=()
                    )

                data = _structured_data(result)
                detections = data.get("detections", [])
                if not isinstance(detections, list):
                    raise DetectorUnavailable(
                        "ImageSorcery returned an invalid detection list"
                    )
                for item in detections:
                    if not isinstance(item, dict):
                        continue
                    polygon = _polygon_from_object(item)
                    if polygon is None:
                        continue
                    confidence = item.get("confidence", 0.0)
                    label = str(item.get("class", item.get("label", "object")))
                    if label.lower() in BACKGROUND_LABELS:
                        continue
                    regions.append(
                        Region(
                            label=label,
                            confidence=(
                                float(confidence)
                                if isinstance(confidence, (int, float))
                                else 0.0
                            ),
                            polygon=polygon,
                        )
                    )
        except DetectorUnavailable:
            raise
        except Exception as exc:
            raise DetectorUnavailable(f"ImageSorcery detection failed: {exc}") from exc

        return DetectionResult(
            status="ok", provider=self.provider, regions=tuple(regions)
        )


class DisabledDetector:
    """Explicitly disables auto-detection; visible watermark must use the safe fallback."""

    provider = "disabled"

    async def detect(
        self, image_path: Path, width: int, height: int
    ) -> DetectionResult:
        return DetectionResult(
            status="disabled",
            provider=self.provider,
            error="Automatic protected-region detection is disabled",
        )


def mask_from_polygons(
    regions: tuple[Region, ...], width: int, height: int
) -> np.ndarray:
    """Rasterize protected polygons into a boolean mask."""

    import cv2

    mask = np.zeros((height, width), dtype=np.uint8)
    for region in regions:
        points = np.array(
            [
                [
                    int(round(min(max(x, 0.0), width - 1))),
                    int(round(min(max(y, 0.0), height - 1))),
                ]
                for x, y in region.polygon
            ],
            dtype=np.int32,
        )
        if len(points) >= 3:
            cv2.fillPoly(mask, [points], 1)
    return mask.astype(bool)
