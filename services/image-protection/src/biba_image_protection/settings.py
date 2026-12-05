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
            max_master_side=_env_int("BIBAE_MAX_MASTER_SIDE", 2048, minimum=640),
            min_verifiable_width=_env_int(
                "BIBAE_MIN_VERIFIABLE_WIDTH", 640, minimum=32
            ),
            detector_timeout_seconds=_env_int(
                "BIBAE_DETECTOR_TIMEOUT_SECONDS", 45, minimum=1
            ),
            invisible_watermark=_env_bool("BIBAE_INVISIBLE_WATERMARK", True),
        )


@dataclass(frozen=True, slots=True)
class WatermarkSecurity:
    """Parameters needed to reproduce and verify the embedded bit stream."""

    password_img: int
    password_wm: int
    d1: int = 150
    d2: int = 0
    ecc_bytes: int = 32
