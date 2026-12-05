"""HTTP interface used by the Media Pipeline."""

from __future__ import annotations

import base64
import hmac
import json
import re
from functools import lru_cache
from typing import Annotated, Any

from fastapi import Depends, FastAPI, File, Form, Header, UploadFile
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, model_validator

from .detector import DisabledDetector, ImageSorceryMCPDetector, RegionDetector
from .engine import (
    ImageProtectionEngine,
    ImageTooLargeError,
    ManualRegion,
    ProtectionError,
    ProtectOptions,
    UnsupportedImageError,
)
from .profiles import PROFILES, ProfileId, VisibleMode
from .settings import Settings

_SAFE_FILENAME = re.compile(r"[^A-Za-z0-9._-]+")


class ManualRegionModel(BaseModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)
    label: str = Field(default="manual", max_length=64)

    @model_validator(mode="after")
    def within_image(self) -> ManualRegionModel:
        if self.x + self.width > 1 or self.y + self.height > 1:
            raise ValueError("manual region must fit inside the image")
        return self

    def to_domain(self) -> ManualRegion:
        return ManualRegion(
            x=self.x,
            y=self.y,
            width=self.width,
            height=self.height,
            label=self.label,
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings.from_env()


@lru_cache(maxsize=1)
def get_detector() -> RegionDetector:
    settings = get_settings()
    if settings.detector_mode in {"disabled", "none"}:
        return DisabledDetector()
    if settings.detector_mode != "imagesorcery":
        raise ValueError("BIBAE_DETECTOR_MODE must be 'imagesorcery' or 'disabled'")
    return ImageSorceryMCPDetector(
        url=settings.imagesorcery_url,
        model_name=settings.imagesorcery_model,
        timeout_seconds=settings.detector_timeout_seconds,
    )


@lru_cache(maxsize=1)
def get_engine() -> ImageProtectionEngine:
    return ImageProtectionEngine(get_settings(), get_detector())


def require_api_key(
    x_api_key: Annotated[str | None, Header(alias="x-api-key")] = None,
) -> None:
    expected = get_settings().api_key
    if expected is None:
        return
    if not x_api_key or not hmac.compare_digest(x_api_key, expected):
        raise PermissionError("Invalid API key")


def _parse_manual_regions(raw: str | None) -> tuple[ManualRegion, ...]:
    if not raw:
        return ()
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ProtectionError("manual_regions must be valid JSON") from exc
    if not isinstance(value, list) or len(value) > 32:
        raise ProtectionError("manual_regions must be an array of at most 32 regions")
    try:
        return tuple(
            ManualRegionModel.model_validate(item).to_domain() for item in value
        )
    except Exception as exc:
        raise ProtectionError(f"Invalid manual_regions: {exc}") from exc


def _parse_manifest(raw: str) -> dict[str, Any]:
    try:
        value = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ProtectionError("manifest must be valid JSON") from exc
    if not isinstance(value, dict):
        raise ProtectionError("manifest must be a JSON object")
    return value


def _manifest_header(manifest: dict[str, Any]) -> str:
    # Keep the response header below Node's default 16 KB header limit.
    # Detection polygons can be very large, while verification only needs the
    # provenance block. The full detection result remains on the engine's
    # ProtectionResult; the transport manifest carries a compact audit summary.
    detection = manifest.get("detection")
    transport_manifest = manifest
    if isinstance(detection, dict):
        transport_manifest = {
            **manifest,
            "detection": {
                "status": detection.get("status"),
                "provider": detection.get("provider"),
                "region_count": detection.get("region_count", 0),
                "error": detection.get("error"),
            },
        }
    encoded = base64.urlsafe_b64encode(
        json.dumps(
            transport_manifest, separators=(",", ":"), ensure_ascii=False
        ).encode("utf-8")
    ).decode("ascii")
    return encoded.rstrip("=")


def _error(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": message})


def create_app() -> FastAPI:
    app = FastAPI(
        title="BiBae Fashion Image Protection Engine",
        version="0.1.0",
        description=(
            "Profile-driven visible branding, hard-constrained garment-safe "
            "placement, and authenticated invisible provenance."
        ),
        # The engine is an internal service; native FastAPI telemetry is both
        # unnecessary and incompatible with opentelemetry-api 1.46's
        # keyword-only get_logger signature.
        telemetry={
            "tracing": False,
            "metrics": False,
            "logs": False,
            "operation_spans": False,
        },
    )

    @app.exception_handler(PermissionError)
    async def permission_error(_request: object, exc: PermissionError) -> JSONResponse:
        return _error(401, str(exc))

    @app.exception_handler(ImageTooLargeError)
    async def image_too_large(
        _request: object, exc: ImageTooLargeError
    ) -> JSONResponse:
        return _error(413, str(exc))

    @app.exception_handler(UnsupportedImageError)
    async def unsupported_image(
        _request: object, exc: UnsupportedImageError
    ) -> JSONResponse:
        return _error(415, str(exc))

    @app.exception_handler(ProtectionError)
    async def protection_error(_request: object, exc: ProtectionError) -> JSONResponse:
        return _error(422, str(exc))

    @app.get("/healthz")
    async def healthz() -> dict[str, object]:
        settings = get_settings()
        return {
            "status": "ok",
            "detector_mode": settings.detector_mode,
            "profiles": sorted(PROFILES),
        }

    @app.get("/v1/profiles")
    async def profiles() -> dict[str, object]:
        return {"profiles": [PROFILES[key].as_dict() for key in sorted(PROFILES)]}

    @app.post("/v1/protect")
    async def protect(
        file: Annotated[UploadFile, File()],
        engine: Annotated[ImageProtectionEngine, Depends(get_engine)],
        _auth: Annotated[None, Depends(require_api_key)],
        profile: Annotated[ProfileId, Form()] = "ecommerce",
        visible_mode: Annotated[VisibleMode, Form()] = "auto",
        campaign_allow_visible_omit: Annotated[bool, Form()] = False,
        watermark_id: Annotated[str | None, Form()] = None,
        manual_regions: Annotated[str | None, Form()] = None,
    ) -> Response:
        data = await file.read(get_settings().max_upload_bytes + 1)
        if not data:
            return _error(400, "file is empty")
        options = ProtectOptions(
            profile_id=profile,
            visible_mode=visible_mode,
            campaign_allow_visible_omit=campaign_allow_visible_omit,
            watermark_id=watermark_id,
            manual_regions=_parse_manual_regions(manual_regions),
        )
        result = await engine.protect(data, file.filename or "upload", options)
        safe_name = _SAFE_FILENAME.sub("-", file.filename or "image").strip(".-")
        if not safe_name:
            safe_name = "image"
        return Response(
            content=result.image_bytes,
            media_type="image/png",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_name}-protected.png"',
                "X-BIBAE-Watermark-Id": result.watermark_id,
                "X-BIBAE-Protection-Status": result.status,
                "X-BIBAE-Manifest": _manifest_header(result.manifest),
                "Cache-Control": "no-store",
            },
        )

    @app.post("/v1/verify")
    async def verify(
        file: Annotated[UploadFile, File()],
        manifest: Annotated[str, Form()],
        engine: Annotated[ImageProtectionEngine, Depends(get_engine)],
        _auth: Annotated[None, Depends(require_api_key)],
        watermark_id: Annotated[str | None, Form()] = None,
    ) -> dict[str, object]:
        data = await file.read(get_settings().max_upload_bytes + 1)
        if not data:
            return {"valid": False, "error": "file is empty"}
        parsed = _parse_manifest(manifest)
        result = engine.verify(data, parsed, expected_watermark_id=watermark_id)
        return result.as_dict()

    @app.get("/")
    async def root() -> dict[str, str]:
        return {
            "service": "biba-image-protection",
            "profiles": "/v1/profiles",
            "health": "/healthz",
        }

    return app


app = create_app()
