"""HTTP interface used by the Media Pipeline."""

from __future__ import annotations

import base64
import hmac
import json
import re
import secrets
import time
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, File, Form, Header, UploadFile
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, model_validator

from .cutout import (
    CliCutoutEngine,
    CutoutEngine,
    CutoutInputError,
    CutoutProcessError,
    CutoutTimeoutError,
    CutoutUnavailableError,
)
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
_MANIFEST_ID = re.compile(r"[A-Za-z0-9_-]{16,64}")
MAX_MANIFEST_HEADER_BYTES = 15 * 1024
_PROVENANCE_FIELDS = (
    "mode",
    "algorithm",
    "key_id",
    "wm_shape",
    "master_width",
    "master_height",
    "ecc_bytes",
    "color_mode",
    "strength",
    "min_verifiable_width",
    "self_verified",
    "corrected_bytes_at_master",
)


def _truncate_text(value: object, limit: int) -> object:
    return value[:limit] if isinstance(value, str) else value


def _encode_manifest(manifest: dict[str, Any]) -> str:
    encoded = base64.urlsafe_b64encode(
        json.dumps(
            manifest, separators=(",", ":"), ensure_ascii=False
        ).encode("utf-8")
    ).decode("ascii")
    return encoded.rstrip("=")


def _bounded_manifest(
    manifest: dict[str, Any], *, aggressive: bool = False
) -> dict[str, Any]:
    bounded = dict(manifest)
    text_limit = 128 if aggressive else 512
    warning_limit = 256 if aggressive else 1024
    warning_count = 4 if aggressive else 16

    source = manifest.get("source")
    if isinstance(source, dict):
        bounded["source"] = {
            **source,
            "filename": _truncate_text(source.get("filename"), text_limit),
        }

    warnings = manifest.get("warnings")
    if isinstance(warnings, list):
        bounded["warnings"] = [
            _truncate_text(warning, warning_limit)
            for warning in warnings[:warning_count]
        ]

    detection = manifest.get("detection")
    if isinstance(detection, dict):
        regions = detection.get("regions")
        region_count = detection.get("region_count")
        if not isinstance(region_count, int) and isinstance(regions, list):
            region_count = len(regions)
        bounded["detection"] = {
            "status": detection.get("status"),
            "provider": _truncate_text(detection.get("provider"), 256),
            "region_count": region_count if isinstance(region_count, int) else 0,
            "error": _truncate_text(
                detection.get("error"), warning_limit
            ),
        }

    if aggressive:
        provenance = manifest.get("provenance")
        if isinstance(provenance, dict):
            bounded["provenance"] = {
                key: provenance[key]
                for key in _PROVENANCE_FIELDS
                if key in provenance
            }
        visible = manifest.get("visible")
        if isinstance(visible, dict):
            bounded["visible"] = {
                key: visible[key]
                for key in ("mode", "candidate", "opacity")
                if key in visible
            }
    return bounded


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


@lru_cache(maxsize=1)
def get_cutout_engine() -> CutoutEngine:
    return CliCutoutEngine(get_settings())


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
    # The engine keeps the complete result for its caller.  HTTP transports a
    # bounded verification manifest because Node rejects individual response
    # headers larger than 16 KB.  Detection polygons and long diagnostics are
    # deliberately replaced by an audit summary.
    transport_manifest = _bounded_manifest(manifest)
    encoded = _encode_manifest(transport_manifest)
    if len(encoded.encode("ascii")) <= MAX_MANIFEST_HEADER_BYTES:
        return encoded

    transport_manifest = _bounded_manifest(manifest, aggressive=True)
    encoded = _encode_manifest(transport_manifest)
    if len(encoded.encode("ascii")) <= MAX_MANIFEST_HEADER_BYTES:
        return encoded

    raise ProtectionError("Protection manifest is too large for HTTP transport")


def _manifest_directory() -> Path:
    directory = get_settings().work_dir / "manifests"
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def _store_manifest(manifest_id: str, manifest: dict[str, Any]) -> None:
    directory = _manifest_directory()
    destination = directory / f"{manifest_id}.json"
    temporary = directory / f".{manifest_id}.{secrets.token_hex(4)}.tmp"
    temporary.write_text(
        json.dumps(manifest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    temporary.replace(destination)

    # The full audit copy is useful for later placement/mask review, but the
    # shared work volume must not grow forever.
    cutoff = time.time() - 30 * 24 * 60 * 60
    for candidate in directory.glob("*.json"):
        try:
            if candidate.stat().st_mtime < cutoff:
                candidate.unlink(missing_ok=True)
        except OSError:
            continue


def _read_stored_manifest(manifest_id: str) -> dict[str, Any] | None:
    if not _MANIFEST_ID.fullmatch(manifest_id):
        return None
    path = _manifest_directory() / f"{manifest_id}.json"
    if not path.is_file():
        return None
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return value if isinstance(value, dict) else None


def _error(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": message})


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        # Fail startup when the configured logo cannot be decoded. Without
        # this, /healthz can be green while the first protect request fails.
        get_engine()
        yield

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
        lifespan=lifespan,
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

    @app.exception_handler(CutoutUnavailableError)
    async def cutout_unavailable(
        _request: object, _exc: CutoutUnavailableError
    ) -> JSONResponse:
        return _error(503, "Automatic cutout is not available")

    @app.exception_handler(CutoutInputError)
    async def cutout_input(_request: object, exc: CutoutInputError) -> JSONResponse:
        return _error(422, str(exc))

    @app.exception_handler(CutoutTimeoutError)
    async def cutout_timeout(
        _request: object, _exc: CutoutTimeoutError
    ) -> JSONResponse:
        return _error(504, "Automatic cutout timed out")

    @app.exception_handler(CutoutProcessError)
    async def cutout_failed(_request: object, _exc: CutoutProcessError) -> JSONResponse:
        return _error(500, "Automatic cutout failed")

    @app.get("/healthz")
    async def healthz(
        engine: Annotated[ImageProtectionEngine, Depends(get_engine)],
    ) -> dict[str, object]:
        settings = get_settings()
        return {
            "status": "ok",
            "detector_mode": settings.detector_mode,
            "profiles": sorted(PROFILES),
            "invisible_watermark": settings.invisible_watermark,
            "custom_logo": engine.logo_renderer.is_custom,
            "cutout_enabled": settings.cutout_enabled,
            "cutout_available": (
                settings.cutout_enabled and get_cutout_engine().available
            ),
        }

    @app.get("/v1/profiles")
    async def profiles() -> dict[str, object]:
        return {"profiles": [PROFILES[key].as_dict() for key in sorted(PROFILES)]}

    @app.get("/v1/manifests/{manifest_id}")
    async def stored_manifest(
        manifest_id: str,
        _auth: Annotated[None, Depends(require_api_key)],
    ) -> JSONResponse:
        manifest = _read_stored_manifest(manifest_id)
        if manifest is None:
            return _error(404, "Manifest not found")
        return JSONResponse(manifest, headers={"Cache-Control": "no-store"})

    @app.post("/v1/cutout")
    async def cutout(
        file: Annotated[UploadFile, File()],
        cutout_engine: Annotated[CutoutEngine, Depends(get_cutout_engine)],
        settings: Annotated[Settings, Depends(get_settings)],
        _auth: Annotated[None, Depends(require_api_key)],
    ) -> Response:
        if not settings.cutout_enabled:
            return _error(503, "Automatic cutout is disabled")
        if not cutout_engine.available:
            return _error(503, "Automatic cutout is not available")

        data = await file.read(settings.max_upload_bytes + 1)
        if not data:
            return _error(400, "file is empty")
        if len(data) > settings.max_upload_bytes:
            raise ImageTooLargeError(
                f"Image is larger than {settings.max_upload_bytes} bytes"
            )

        result = await cutout_engine.remove_background(data)
        safe_name = (
            _SAFE_FILENAME.sub("-", file.filename or "image").strip(".-")[:180]
            or "image"
        )
        return Response(
            content=result.image_bytes,
            media_type="image/png",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_name}-cutout.png"',
                "X-BIBAE-Cutout-Model": result.model,
                "X-BIBAE-Cutout-Width": str(result.width),
                "X-BIBAE-Cutout-Height": str(result.height),
                "Cache-Control": "no-store",
            },
        )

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
        allow_unverified_derivative: Annotated[bool, Form()] = False,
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
            allow_unverified_derivative=allow_unverified_derivative,
        )
        result = await engine.protect(data, file.filename or "upload", options)
        manifest_id = secrets.token_urlsafe(18)
        full_manifest = {**result.manifest, "manifest_id": manifest_id}
        _store_manifest(manifest_id, full_manifest)
        safe_name = (
            _SAFE_FILENAME.sub("-", file.filename or "image").strip(".-")[:180]
            or "image"
        )
        headers = {
            "Content-Disposition": f'attachment; filename="{safe_name}-protected.png"',
            "X-BIBAE-Protection-Status": result.status,
            "X-BIBAE-Manifest": _manifest_header(full_manifest),
            "X-BIBAE-Manifest-Id": manifest_id,
            "Cache-Control": "no-store",
        }
        if result.watermark_id is not None:
            headers["X-BIBAE-Watermark-Id"] = result.watermark_id
        return Response(
            content=result.image_bytes,
            media_type="image/png",
            headers=headers,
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
