"""Fashion Image Protection Engine.

One protected master is rendered per requested derivative.  The original is
never modified.  The engine applies:
  1. Brand Identity (visible, profile-driven mark)
  2. Asset Protection (hard no-overlap constraint / safe fallback)
  3. Asset Provenance (authenticated invisible watermark)
"""

from __future__ import annotations

import io
import warnings
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from typing import Any

import cv2
import numpy as np
from blind_watermark import WaterMark
from PIL import Image, ImageCms, ImageOps

from .detector import (
    DetectionResult,
    DetectorUnavailable,
    Region,
    RegionDetector,
    mask_from_polygons,
)
from .placement import (
    choose_safe_placement,
    logo_size_for,
    margin_for,
)
from .profiles import (
    ProfileId,
    VisibleMode,
    WatermarkProfile,
    can_omit_visible,
    get_profile,
)
from .provenance import (
    RAW_PAYLOAD_BYTES,
    DecodedPayload,
    decode_payload,
    derive_security,
    encode_payload,
    new_watermark_id,
    validate_watermark_id,
)
from .rendering import (
    LogoRenderer,
    composite_logo,
    contrasting_logo_color,
    extend_canvas,
    extended_canvas_position,
)
from .settings import Settings

try:
    from pillow_heif import register_heif_opener

    register_heif_opener()
except ImportError:
    pass

Image.MAX_IMAGE_PIXELS = 50_000_000
_ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "AVIF", "HEIF", "HEIC", "TIFF", "BMP"}
CUTOUT_SHADOW_GUARD_RATIO = 0.2


class ProtectionError(RuntimeError):
    """Base error for a rejected protection request."""


class UnsupportedImageError(ProtectionError):
    pass


class ImageTooLargeError(UnsupportedImageError):
    pass


@dataclass(frozen=True, slots=True)
class ManualRegion:
    """Normalized rectangle, useful for a manual garment/product selection."""

    x: float
    y: float
    width: float
    height: float
    label: str = "manual"

    def to_polygon(
        self, image_width: int, image_height: int
    ) -> tuple[tuple[float, float], ...]:
        x1 = self.x * image_width
        y1 = self.y * image_height
        x2 = (self.x + self.width) * image_width
        y2 = (self.y + self.height) * image_height
        return ((x1, y1), (x2, y1), (x2, y2), (x1, y2))


@dataclass(frozen=True, slots=True)
class ProtectOptions:
    profile_id: ProfileId = "ecommerce"
    visible_mode: VisibleMode = "auto"
    campaign_allow_visible_omit: bool = False
    watermark_id: str | None = None
    manual_regions: tuple[ManualRegion, ...] = field(default_factory=tuple)
    allow_unverified_derivative: bool = False


@dataclass(frozen=True, slots=True)
class ProtectionResult:
    image_bytes: bytes
    manifest: dict[str, Any]

    @property
    def watermark_id(self) -> str | None:
        value = self.manifest.get("watermark_id")
        return value if isinstance(value, str) else None

    @property
    def status(self) -> str:
        return str(self.manifest["status"])


@dataclass(frozen=True, slots=True)
class VerificationResult:
    valid: bool
    watermark_id: str | None
    corrected_bytes: int
    error: str | None
    below_minimum_width: bool
    status: str | None = None

    def __post_init__(self) -> None:
        if self.status is None:
            object.__setattr__(self, "status", "valid" if self.valid else "invalid")

    def as_dict(self) -> dict[str, object]:
        return {
            "valid": self.valid,
            "status": self.status,
            "watermark_id": self.watermark_id,
            "corrected_bytes": self.corrected_bytes,
            "error": self.error,
            "below_minimum_width": self.below_minimum_width,
        }


def _has_alpha(image: Image.Image) -> bool:
    return image.mode in {"RGBA", "LA"} or (
        image.mode == "P" and "transparency" in image.info
    )


def _to_srgb(image: Image.Image) -> Image.Image:
    has_alpha = _has_alpha(image)
    if has_alpha and image.mode != "RGBA":
        image = image.convert("RGBA")
    elif not has_alpha and image.mode != "RGB":
        image = image.convert("RGB")

    icc_profile = image.info.get("icc_profile")
    if icc_profile:
        try:
            source = ImageCms.ImageCmsProfile(io.BytesIO(icc_profile))
            target = ImageCms.createProfile("sRGB")
            image = ImageCms.profileToProfile(
                image,
                source,
                target,
                outputMode="RGBA" if has_alpha else "RGB",
            )
        except (ImageCms.PyCMSError, OSError, ValueError):
            # A bad profile must not block protection.  The pixel data is kept.
            pass
    return image


def _canonical_size(width: int, height: int, max_side: int) -> tuple[int, int]:
    longest = max(width, height)
    if longest <= max_side:
        return width, height
    scale = max_side / longest
    return max(1, round(width * scale)), max(1, round(height * scale))


def _to_cv_image(image: Image.Image) -> np.ndarray:
    if image.mode == "RGBA":
        rgba = np.asarray(image)
        if rgba[:, :, 3].min() == 255:
            return cv2.cvtColor(rgba[:, :, :3], cv2.COLOR_RGB2BGR)
        return cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA)
    return cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)


def _from_cv_image(image: np.ndarray) -> Image.Image:
    clipped = np.clip(image, 0, 255).astype(np.uint8)
    if clipped.ndim == 3 and clipped.shape[2] == 4:
        return Image.fromarray(cv2.cvtColor(clipped, cv2.COLOR_BGRA2RGBA), "RGBA")
    return Image.fromarray(cv2.cvtColor(clipped, cv2.COLOR_BGR2RGB), "RGB")


def _dhash(image: Image.Image) -> str:
    """Small perceptual fingerprint for near-duplicate lookup, not proof."""
    gray = image.convert("L").resize((9, 8), Image.Resampling.LANCZOS)
    pixels = np.asarray(gray, dtype=np.int16)
    bits = (pixels[:, 1:] > pixels[:, :-1]).flatten()
    value = 0
    for bit in bits:
        value = (value << 1) | int(bit)
    return f"{value:016x}"


def _load_source(data: bytes) -> tuple[Image.Image, str]:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as opened:
                image_format = opened.format or "UNKNOWN"
                if image_format not in _ALLOWED_FORMATS:
                    raise UnsupportedImageError(
                        f"Unsupported image format {image_format}; use JPEG, PNG, WebP, AVIF or HEIC"
                    )
                if getattr(opened, "is_animated", False):
                    raise UnsupportedImageError(
                        "Animated images need a dedicated video/GIF protection pipeline"
                    )
                oriented = ImageOps.exif_transpose(opened)
                oriented.load()
                image = Image.fromarray(np.asarray(oriented))
                image.info = dict(oriented.info)
    except UnsupportedImageError:
        raise
    except Exception as exc:
        raise UnsupportedImageError(f"Cannot decode image: {exc}") from exc

    return _to_srgb(image), image_format


class ImageProtectionEngine:
    def __init__(
        self,
        settings: Settings,
        detector: RegionDetector,
        logo_renderer: LogoRenderer | None = None,
    ) -> None:
        self.settings = settings
        self.detector = detector
        self.logo_renderer = logo_renderer or LogoRenderer(settings.logo_path)
        self.security = replace(
            derive_security(settings.watermark_secret, settings.watermark_key_id),
            d1=settings.watermark_d1,
            d2=settings.watermark_d2,
            ecc_bytes=settings.watermark_ecc_bytes,
        )

    def _manual_regions(
        self, regions: tuple[ManualRegion, ...], width: int, height: int
    ) -> tuple[Region, ...]:
        return tuple(
            Region(
                label=region.label,
                confidence=1.0,
                polygon=region.to_polygon(width, height),
            )
            for region in regions
        )

    async def _detect(
        self,
        image: Image.Image,
        manual_regions: tuple[ManualRegion, ...],
    ) -> DetectionResult:
        path = self.settings.work_dir / f"detect-{new_watermark_id()}.png"
        try:
            image.save(path, format="PNG")
            try:
                return await self.detector.detect(path, image.width, image.height)
            except DetectorUnavailable as exc:
                return DetectionResult(
                    status="failed",
                    provider=getattr(self.detector, "provider", "unknown"),
                    error=str(exc),
                )
            except Exception as exc:
                return DetectionResult(
                    status="failed",
                    provider=getattr(self.detector, "provider", "unknown"),
                    error=f"Unexpected detector failure: {exc}",
                )
        finally:
            path.unlink(missing_ok=True)

    def _watermark_channel(
        self, image: Image.Image, color_mode: str | None = None
    ) -> np.ndarray:
        """Use RGB or luminance-only pixels for the hidden watermark."""
        cv_image = _to_cv_image(image)
        mode = self.settings.watermark_color_mode if color_mode is None else color_mode
        if mode != "luminance":
            return cv_image
        if cv_image.ndim == 3 and cv_image.shape[2] == 4:
            cv_image = cv_image[:, :, :3]
        ycc = cv2.cvtColor(cv_image, cv2.COLOR_BGR2YCrCb)
        return cv2.cvtColor(ycc[:, :, 0], cv2.COLOR_GRAY2BGR)

    def _embed_provenance(
        self,
        image: Image.Image,
        watermark_id: str,
        color_mode: str | None = None,
    ) -> tuple[Image.Image, int, str]:
        bits, _raw, _encoded = encode_payload(
            watermark_id,
            self.settings.watermark_key_id,
            self.settings.watermark_secret,
            self.security.ecc_bytes,
        )
        mode = self.settings.watermark_color_mode if color_mode is None else color_mode
        luminance_mode = mode == "luminance"
        original_cv = _to_cv_image(image)
        cv_image = self._watermark_channel(image, mode)
        alpha = None
        if luminance_mode and original_cv.ndim == 3 and original_cv.shape[2] == 4:
            alpha = original_cv[:, :, 3]
        embedder = WaterMark(
            password_img=self.security.password_img,
            password_wm=self.security.password_wm,
            block_shape=(4, 4),
            processes=1,
        )
        embedder.bwm_core.d1 = self.security.d1
        embedder.bwm_core.d2 = self.security.d2
        embedder.read_img(img=cv_image)
        embedder.read_wm(bits.copy(), mode="bit")
        embedded = embedder.embed()
        if luminance_mode:
            # Keep the source chroma. The self-check below falls back to RGB
            # if this Y-only representation cannot survive the RGB round-trip.
            ycc = cv2.cvtColor(original_cv[:, :, :3], cv2.COLOR_BGR2YCrCb)
            ycc[:, :, 0] = embedded[:, :, 0] if embedded.ndim == 3 else embedded
            embedded = cv2.cvtColor(ycc, cv2.COLOR_YCrCb2BGR)
            if alpha is not None:
                embedded = cv2.cvtColor(embedded, cv2.COLOR_BGR2BGRA)
                embedded[:, :, 3] = alpha
        return _from_cv_image(embedded), int(bits.size), mode

    def _extract_provenance(
        self,
        image: Image.Image,
        wm_shape: int,
        expected_watermark_id: str | None = None,
        *,
        ecc_bytes: int | None = None,
        d1: int | None = None,
        d2: int | None = None,
        color_mode: str | None = None,
    ) -> DecodedPayload:
        extractor = WaterMark(
            password_img=self.security.password_img,
            password_wm=self.security.password_wm,
            block_shape=(4, 4),
            processes=1,
        )
        extractor.bwm_core.d1 = self.security.d1 if d1 is None else d1
        extractor.bwm_core.d2 = self.security.d2 if d2 is None else d2
        bits = extractor.extract(
            embed_img=self._watermark_channel(image, color_mode),
            wm_shape=wm_shape,
            mode="bit",
        )
        return decode_payload(
            bits,
            self.settings.watermark_key_id,
            self.settings.watermark_secret,
            self.security.ecc_bytes if ecc_bytes is None else ecc_bytes,
            expected_watermark_id,
        )

    def _visible_mark(
        self,
        image: Image.Image,
        profile: WatermarkProfile,
        detection: DetectionResult,
        manual_regions: tuple[Region, ...],
        visible_mode: VisibleMode,
    ) -> tuple[Image.Image, dict[str, object], list[str]]:
        warnings: list[str] = []
        if visible_mode == "omit":
            return image, {"mode": "omitted"}, warnings

        logo_size = logo_size_for(
            image.size, self.logo_renderer.aspect_ratio, profile.logo_width.default
        )
        margin = margin_for(image.width, profile.edge_margin.default)
        protected_regions = tuple(detection.regions) + tuple(manual_regions)
        if detection.status == "ok":
            protected_mask = mask_from_polygons(
                protected_regions, image.width, image.height
            )
        else:
            # Fail closed: an unknown detector state must never be treated as an
            # empty image.  The safe fallback puts the mark outside the original.
            protected_mask = np.ones((image.height, image.width), dtype=bool)
            if detection.error:
                warnings.append(detection.error)

        # A cutout's shadow lives below the subject and is not part of the
        # detector's person mask. Reserve the bottom band so a safe-area mark
        # cannot cover the contact shadow and make the composite look fake.
        if _has_alpha(image) and image.getchannel("A").getextrema()[0] < 255:
            shadow_rows = max(
                1, round(image.height * CUTOUT_SHADOW_GUARD_RATIO)
            )
            protected_mask[-shadow_rows:, :] = True

        placement = None
        if profile.avoid_protected_regions:
            placement = choose_safe_placement(image, protected_mask, logo_size, margin)
        else:
            placement = choose_safe_placement(
                image, np.zeros_like(protected_mask), logo_size, margin
            )

        if placement is not None:
            color = contrasting_logo_color(
                image,
                (
                    placement.box.x,
                    placement.box.y,
                    placement.box.x + placement.box.width,
                    placement.box.y + placement.box.height,
                ),
            )
            logo = self.logo_renderer.render(
                (placement.box.width, placement.box.height),
                profile.opacity.default,
                color,
            )
            output = composite_logo(image, logo, placement.box.x, placement.box.y)
            return (
                output,
                {
                    "mode": "safe-area",
                    "candidate": placement.candidate,
                    "box": {
                        "x": placement.box.x,
                        "y": placement.box.y,
                        "width": placement.box.width,
                        "height": placement.box.height,
                    },
                    "opacity": profile.opacity.default,
                    "logo_width_ratio": profile.logo_width.default,
                    "edge_margin_ratio": profile.edge_margin.default,
                    "busyness": round(placement.busyness, 5),
                    "protected_region_count": len(protected_regions),
                },
                warnings,
            )

        if profile.fallback == "manual-review":
            warnings.append("No safe logo area; manual review is required")
            return image, {"mode": "manual-review"}, warnings

        border_logo = self.logo_renderer.render(
            logo_size, profile.opacity.default, (17, 17, 17)
        )
        if np.any(protected_mask):
            protected_columns = np.flatnonzero(protected_mask.any(axis=0))
            subject_center = (
                (protected_columns[0] + protected_columns[-1]) / 2
                if protected_columns.size
                else image.width / 2
            )
        else:
            subject_center = image.width / 2
        footer_align = "left" if subject_center > image.width / 2 else "right"
        output = extend_canvas(
            image,
            border_logo,
            margin,
            horizontal_align=footer_align,
        )
        logo_x, logo_y = extended_canvas_position(
            image.size, logo_size, margin, footer_align
        )
        warnings.append("No safe logo area; the mark was placed on an extended canvas")
        return (
            output,
            {
                "mode": "extended-canvas",
                "box": {
                    "x": logo_x,
                    "y": logo_y,
                    "width": logo_size[0],
                    "height": logo_size[1],
                },
                "opacity": profile.opacity.default,
                "logo_width_ratio": profile.logo_width.default,
                "edge_margin_ratio": profile.edge_margin.default,
                "protected_region_count": len(protected_regions),
            },
            warnings,
        )

    async def protect(
        self,
        data: bytes,
        filename: str,
        options: ProtectOptions | None = None,
    ) -> ProtectionResult:
        if len(data) > self.settings.max_upload_bytes:
            raise ImageTooLargeError(
                f"Image is larger than {self.settings.max_upload_bytes} bytes"
            )
        options = options or ProtectOptions()
        profile = get_profile(options.profile_id)
        invisible_enabled = (
            profile.invisible_watermark and self.settings.invisible_watermark
        )
        if options.visible_mode == "omit" and not can_omit_visible(
            profile, options.campaign_allow_visible_omit
        ):
            raise ProtectionError(
                "This profile requires campaign approval before the visible mark can be omitted"
            )
        if options.visible_mode == "omit" and not invisible_enabled:
            raise ProtectionError(
                "Refusing to create an unprotected image: enable the visible mark "
                "or invisible provenance"
            )

        watermark_id: str | None = None
        if invisible_enabled:
            watermark_id = options.watermark_id or new_watermark_id()
            validate_watermark_id(watermark_id)

        source, source_format = _load_source(data)
        master_size = _canonical_size(
            source.width, source.height, self.settings.max_master_side
        )
        if master_size != source.size:
            source = source.resize(master_size, Image.Resampling.LANCZOS)

        detection = (
            DetectionResult(
                status="not_required",
                provider=getattr(self.detector, "provider", "unknown"),
            )
            if options.visible_mode == "omit"
            else await self._detect(source, options.manual_regions)
        )
        manual_regions = self._manual_regions(
            options.manual_regions, source.width, source.height
        )
        visible_image, visible_manifest, warnings = self._visible_mark(
            source, profile, detection, manual_regions, options.visible_mode
        )

        if invisible_enabled:
            assert watermark_id is not None
            protected_image, wm_shape, color_mode = self._embed_provenance(
                visible_image, watermark_id
            )
            self_check = self._extract_provenance(
                protected_image,
                wm_shape,
                expected_watermark_id=watermark_id,
                color_mode=color_mode,
            )
            if not self_check.valid and color_mode == "luminance":
                # Y-only embedding loses a little information when converted
                # back to RGB. Fall back to the more robust RGB embed rather
                # than shipping a master whose provenance cannot be read.
                warnings.append(
                    "Luminance-only provenance was not robust; "
                    "the RGB provenance mode was used instead"
                )
                protected_image, wm_shape, color_mode = self._embed_provenance(
                    visible_image, watermark_id, color_mode="rgb"
                )
                self_check = self._extract_provenance(
                    protected_image,
                    wm_shape,
                    expected_watermark_id=watermark_id,
                    color_mode=color_mode,
                )
            if not self_check.valid:
                below_minimum = source.width < self.settings.min_verifiable_width
                if not below_minimum and not options.allow_unverified_derivative:
                    raise ProtectionError(
                        f"Internal provenance verification failed: {self_check.error}"
                    )
                # A resized derivative can lose the invisible payload even
                # though the master is valid. Keep the visible mark and be
                # explicit that this derivative has no provenance instead of
                # failing the master and every other size with it.
                reason = (
                    "below_min_verifiable_width"
                    if below_minimum
                    else "unverified_derivative"
                )
                warnings.append(
                    "Invisible provenance could not be verified for this "
                    f"derivative ({reason}); the visible watermark was retained"
                )
                protected_image = visible_image
                watermark_id = None
                invisible_enabled = False
                provenance_manifest = {
                    "mode": "disabled",
                    "reason": reason,
                    "min_verifiable_width": self.settings.min_verifiable_width,
                }
            else:
                provenance_manifest = {
                    "algorithm": "blind-watermark-0.4.4/dwt-dct-svd+reed-solomon",
                    "key_id": self.settings.watermark_key_id,
                    "wm_shape": wm_shape,
                    "master_width": protected_image.width,
                    "master_height": protected_image.height,
                    "ecc_bytes": self.security.ecc_bytes,
                    "color_mode": color_mode,
                    "strength": {"d1": self.security.d1, "d2": self.security.d2},
                    "min_verifiable_width": self.settings.min_verifiable_width,
                    "self_verified": self_check.valid,
                    "corrected_bytes_at_master": self_check.corrected_bytes,
                }
        else:
            # Product imagery can prioritise visual fidelity. The visible brand
            # mark remains, while the invisible provenance layer is disabled.
            protected_image = visible_image
            provenance_manifest = {"mode": "disabled"}

        buffer = io.BytesIO()
        protected_image.save(buffer, format="PNG", compress_level=6)
        output_bytes = buffer.getvalue()

        status = (
            "manual_review"
            if visible_manifest["mode"] == "manual-review"
            else "visible_only"
            if not invisible_enabled
            else "protected"
        )
        if invisible_enabled and source.width < self.settings.min_verifiable_width:
            warnings.append(
                f"Master width is below {self.settings.min_verifiable_width}px; "
                "provenance verification is not guaranteed at this size"
            )

        manifest: dict[str, Any] = {
            "schema_version": 1,
            "status": status,
            "watermark_id": watermark_id,
            "profile": profile.id,
            "created_at": datetime.now(UTC).isoformat(),
            "source": {
                "filename": filename,
                "format": source_format,
                "width": source.width,
                "height": source.height,
            },
            "master": {"width": source.width, "height": source.height},
            "output": {
                "width": protected_image.width,
                "height": protected_image.height,
                "format": "png",
                "mime_type": "image/png",
                "bytes": len(output_bytes),
            },
            "visible": visible_manifest,
            "detection": detection.as_dict(),
            "fingerprint": {
                "algorithm": "dhash-64",
                "source": _dhash(source),
                "protected": _dhash(protected_image),
            },
            "provenance": provenance_manifest,
            "warnings": warnings,
        }
        return ProtectionResult(image_bytes=output_bytes, manifest=manifest)

    def verify(
        self,
        data: bytes,
        manifest: dict[str, Any],
        expected_watermark_id: str | None = None,
    ) -> VerificationResult:
        if len(data) > self.settings.max_upload_bytes:
            return VerificationResult(False, None, 0, "image is too large", False)
        provenance = manifest.get("provenance")
        if not isinstance(provenance, dict):
            return VerificationResult(
                False, None, 0, "manifest has no provenance", False
            )
        if provenance.get("mode") == "disabled":
            return VerificationResult(
                False,
                None,
                0,
                "invisible provenance is disabled for this asset",
                False,
                "disabled",
            )

        try:
            wm_shape = int(provenance["wm_shape"])
            master_width = int(provenance["master_width"])
            master_height = int(provenance["master_height"])
            minimum_width = int(
                provenance.get(
                    "min_verifiable_width", self.settings.min_verifiable_width
                )
            )
            ecc_bytes = int(provenance.get("ecc_bytes", self.security.ecc_bytes))
            strength = provenance.get("strength", {})
            if not isinstance(strength, dict):
                raise TypeError("strength must be an object")
            d1 = int(strength.get("d1", self.security.d1))
            d2 = int(strength.get("d2", self.security.d2))
            key_id = str(provenance.get("key_id", self.settings.watermark_key_id))
            color_mode = str(
                provenance.get("color_mode", self.settings.watermark_color_mode)
            )
        except (KeyError, TypeError, ValueError):
            return VerificationResult(
                False, None, 0, "invalid provenance manifest", False
            )
        if key_id != self.settings.watermark_key_id:
            return VerificationResult(False, None, 0, "unknown watermark key id", False)
        if color_mode not in {"rgb", "luminance"}:
            return VerificationResult(
                False, None, 0, "unsupported watermark color mode", False
            )
        if not 1 <= ecc_bytes <= 128 or not 0 <= d2 <= d1 <= 255:
            return VerificationResult(
                False, None, 0, "unsupported watermark parameters", False
            )
        if wm_shape != (RAW_PAYLOAD_BYTES + ecc_bytes) * 8:
            return VerificationResult(
                False, None, 0, "watermark shape does not match manifest", False
            )
        if (
            not 1 <= master_width <= 10_000
            or not 1 <= master_height <= 10_000
            or master_width * master_height > Image.MAX_IMAGE_PIXELS
            or minimum_width < 1
        ):
            return VerificationResult(False, None, 0, "unsafe master dimensions", False)

        try:
            image, _format = _load_source(data)
        except UnsupportedImageError as exc:
            return VerificationResult(False, None, 0, str(exc), False)

        below_minimum = image.width < minimum_width
        if image.size != (master_width, master_height):
            image = image.resize(
                (master_width, master_height), Image.Resampling.LANCZOS
            )
        if image.mode == "RGBA":
            background = Image.new("RGBA", image.size, (255, 255, 255, 255))
            background.alpha_composite(image)
            image = background.convert("RGB")

        decoded = self._extract_provenance(
            image,
            wm_shape,
            expected_watermark_id=expected_watermark_id,
            ecc_bytes=ecc_bytes,
            d1=d1,
            d2=d2,
            color_mode=color_mode,
        )
        return VerificationResult(
            valid=decoded.valid,
            watermark_id=decoded.watermark_id,
            corrected_bytes=decoded.corrected_bytes,
            error=decoded.error,
            below_minimum_width=below_minimum,
        )
