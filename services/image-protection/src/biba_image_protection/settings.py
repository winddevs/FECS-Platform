"""Runtime configuration for the image protection engine."""

from __future__ import annotations

import os
import tempfile
from dataclasses import dataclass
from pathlib import Path

_LOCAL_SECRET = "local-development-only-change-me-32-bytes"


def _env_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError(
        f"{name} must be one of: 1, 0, true, false, yes, no, on, off"
    )


def _env_int(name: str, default: int, minimum: int = 1) -> int:
    raw = os.getenv(name)
    if raw is None:
        return default
    value = int(raw)
    if value < minimum:
        raise ValueError(f"{name} must be >= {minimum}")
    return value


@dataclass(frozen=True, slots=True)
class Settings:
    environment: str
    api_key: str | None
    detector_mode: str
    imagesorcery_url: str
    imagesorcery_model: str
    logo_path: Path | None
    work_dir: Path
    watermark_secret: bytes
    watermark_key_id: str
    max_upload_bytes: int
    max_master_side: int
    min_verifiable_width: int
    detector_timeout_seconds: int
    invisible_watermark: bool = True
    watermark_d1: int = 150
    watermark_d2: int = 0
    watermark_ecc_bytes: int = 32
    watermark_color_mode: str = "rgb"
    cutout_enabled: bool = False
    cutout_binary: Path = Path("/usr/local/bin/biba-cutout")
    cutout_model: Path = Path("/opt/biba/models/u2net_human_seg.onnx")
    cutout_timeout_seconds: int = 120
    cutout_max_pixels: int = 40_000_000

    def __post_init__(self) -> None:
        if not 0 <= self.watermark_d2 <= self.watermark_d1 <= 255:
            raise ValueError(
                "BIBAE_WATERMARK_D2 and BIBAE_WATERMARK_D1 must satisfy "
                "0 <= d2 <= d1 <= 255"
            )
        if not 1 <= self.watermark_ecc_bytes <= 128:
            raise ValueError(
                "BIBAE_WATERMARK_ECC_BYTES must be between 1 and 128"
            )
        if self.watermark_color_mode not in {"rgb", "luminance"}:
            raise ValueError(
                "BIBAE_WATERMARK_COLOR_MODE must be 'rgb' or 'luminance'"
            )

    @classmethod
    def from_env(cls) -> Settings:
        environment = os.getenv("BIBAE_ENV", "development").strip().lower()
        secret_text = os.getenv("BIBAE_WATERMARK_SECRET", _LOCAL_SECRET)
        if environment == "production" and (
            secret_text == _LOCAL_SECRET or len(secret_text.encode("utf-8")) < 32
        ):
            raise ValueError(
                "BIBAE_WATERMARK_SECRET must be a non-default secret of at least 32 bytes in production"
            )
        api_key = os.getenv("BIBAE_API_KEY") or None
        if environment == "production" and not api_key:
            raise ValueError("BIBAE_API_KEY is required in production")

        logo = os.getenv("BIBAE_LOGO_PATH")
        work_dir = Path(
            os.getenv(
                "BIBAE_WORK_DIR",
                str(Path(tempfile.gettempdir()) / "biba-image-protection"),
            )
        )
        work_dir.mkdir(parents=True, exist_ok=True)

        return cls(
            environment=environment,
            api_key=api_key,
            detector_mode=os.getenv("BIBAE_DETECTOR_MODE", "imagesorcery")
            .strip()
            .lower(),
            imagesorcery_url=os.getenv(
                "BIBAE_IMAGESORCERY_URL", "http://127.0.0.1:8000/mcp"
            ),
            imagesorcery_model=os.getenv(
                "BIBAE_IMAGESORCERY_MODEL", "yoloe-11s-seg-pf.pt"
            ),
            logo_path=Path(logo) if logo else None,
            work_dir=work_dir,
            watermark_secret=secret_text.encode("utf-8"),
            watermark_key_id=os.getenv("BIBAE_WATERMARK_KEY_ID", "local-v1"),
            max_upload_bytes=_env_int(
                "BIBAE_MAX_UPLOAD_BYTES", 50 * 1024 * 1024, minimum=1024
            ),
            # 3840 keeps a 4K-class master so retina hero crops do not have to
            # upscale a 2048px derivative. The input pixel budget still caps
            # memory use for very large uploads.
            max_master_side=_env_int("BIBAE_MAX_MASTER_SIDE", 3840, minimum=640),
            min_verifiable_width=_env_int(
                "BIBAE_MIN_VERIFIABLE_WIDTH", 640, minimum=32
            ),
            detector_timeout_seconds=_env_int(
                "BIBAE_DETECTOR_TIMEOUT_SECONDS", 45, minimum=1
            ),
            invisible_watermark=_env_bool("BIBAE_INVISIBLE_WATERMARK", True),
            watermark_d1=_env_int("BIBAE_WATERMARK_D1", 150, minimum=1),
            watermark_d2=_env_int("BIBAE_WATERMARK_D2", 0, minimum=0),
            watermark_ecc_bytes=_env_int(
                "BIBAE_WATERMARK_ECC_BYTES", 32, minimum=1
            ),
            watermark_color_mode=os.getenv(
                "BIBAE_WATERMARK_COLOR_MODE", "rgb"
            )
            .strip()
            .lower(),
            cutout_enabled=_env_bool("BIBAE_CUTOUT_ENABLED", False),
            cutout_binary=Path(
                os.getenv("BIBAE_CUTOUT_BINARY", "/usr/local/bin/biba-cutout")
            ),
            cutout_model=Path(
                os.getenv(
                    "BIBAE_CUTOUT_MODEL",
                    "/opt/biba/models/u2net_human_seg.onnx",
                )
            ),
            cutout_timeout_seconds=_env_int(
                "BIBAE_CUTOUT_TIMEOUT_SECONDS", 120, minimum=5
            ),
            cutout_max_pixels=_env_int(
                "BIBAE_CUTOUT_MAX_PIXELS", 40_000_000, minimum=1_000_000
            ),
        )


@dataclass(frozen=True, slots=True)
class WatermarkSecurity:
    """Parameters needed to reproduce and verify the embedded bit stream."""

    password_img: int
    password_wm: int
    d1: int = 150
    d2: int = 0
    ecc_bytes: int = 32
