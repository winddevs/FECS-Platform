from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

import pytest

from biba_image_protection.detector import (
    DetectorUnavailable,
    ImageSorceryMCPDetector,
    mask_from_polygons,
)


class FakeMCPClient:
    """Small stand-in for the streamable-HTTP MCP client."""

    calls: list[tuple[str, dict[str, object]]] = []

    def __init__(self, url: str, timeout: int) -> None:
        self.url = url
        self.timeout = timeout

    async def __aenter__(self) -> FakeMCPClient:
        return self

    async def __aexit__(self, *args: object) -> bool:
        return False

    async def call_tool(
        self, name: str, arguments: dict[str, object], timeout: int
    ) -> SimpleNamespace:
        self.calls.append((name, arguments))
        return SimpleNamespace(
            data={
                "detections": [
                    {
                        "class": "person",
                        "confidence": 0.91,
                        "polygon": [[10, 20], [90, 20], [90, 180], [10, 180]],
                    },
                    {
                        "class": "darkness",
                        "confidence": 0.8,
                        "polygon": [[0, 0], [200, 0], [200, 200], [0, 200]],
                    },
                    {
                        "class": "seat",
                        "confidence": 0.7,
                        "polygon": [[100, 100], [190, 100], [190, 190], [100, 190]],
                    },
                ]
            }
        )


def test_imagesorcery_detector_requests_segmentation_geometry_once(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeMCPClient.calls = []
    monkeypatch.setattr("biba_image_protection.detector.Client", FakeMCPClient)
    detector = ImageSorceryMCPDetector(
        url="http://imagesorcery.test/mcp", timeout_seconds=5
    )

    result = __import__("asyncio").run(
        detector.detect(Path("/work/look.png"), 200, 200)
    )

    assert result.status == "ok"
    assert len(result.regions) == 1
    assert result.regions[0].label == "person"
    assert len(FakeMCPClient.calls) == 1
    name, arguments = FakeMCPClient.calls[0]
    assert name == "detect"
    assert arguments["return_geometry"] is True
    assert arguments["geometry_format"] == "polygon"
    assert arguments["input_path"] == "/work/look.png"
    assert arguments["model_name"] == "yoloe-11s-seg-pf.pt"

    mask = mask_from_polygons(result.regions, 200, 200)
    assert mask[20:181, 10:91].all()
    assert not mask[0:10, 0:10].any()


def test_imagesorcery_failures_are_fail_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    class BrokenClient(FakeMCPClient):
        async def __aenter__(self) -> BrokenClient:
            raise OSError("connection refused")

    monkeypatch.setattr("biba_image_protection.detector.Client", BrokenClient)
    detector = ImageSorceryMCPDetector(url="http://imagesorcery.test/mcp")

    with pytest.raises(DetectorUnavailable, match="detection failed"):
        __import__("asyncio").run(detector.detect(Path("/work/look.png"), 200, 200))


def test_imagesorcery_empty_scene_is_not_a_detector_failure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class EmptySceneClient(FakeMCPClient):
        async def call_tool(
            self, name: str, arguments: dict[str, object], timeout: int
        ) -> SimpleNamespace:
            if arguments["return_geometry"]:
                raise RuntimeError(
                    "Model 'yoloe-11s-seg.pt' does not support segmentation, "
                    "but return_geometry=True was requested."
                )
            return SimpleNamespace(data={"detections": []})

    monkeypatch.setattr("biba_image_protection.detector.Client", EmptySceneClient)
    detector = ImageSorceryMCPDetector(url="http://imagesorcery.test/mcp")

    result = __import__("asyncio").run(
        detector.detect(Path("/work/look.png"), 200, 200)
    )

    assert result.status == "ok"
    assert result.regions == ()


def test_imagesorcery_real_detection_without_geometry_fails_closed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class NoGeometryClient(FakeMCPClient):
        async def call_tool(
            self, name: str, arguments: dict[str, object], timeout: int
        ) -> SimpleNamespace:
            if arguments["return_geometry"]:
                raise RuntimeError(
                    "Model does not support segmentation, "
                    "but return_geometry=True was requested."
                )
            return SimpleNamespace(
                data={
                    "detections": [
                        {"class": "person", "confidence": 0.9, "bbox": [1, 2, 30, 40]}
                    ]
                }
            )

    monkeypatch.setattr("biba_image_protection.detector.Client", NoGeometryClient)
    detector = ImageSorceryMCPDetector(url="http://imagesorcery.test/mcp")

    with pytest.raises(DetectorUnavailable, match="without segmentation masks"):
        __import__("asyncio").run(detector.detect(Path("/work/look.png"), 200, 200))
