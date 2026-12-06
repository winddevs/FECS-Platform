"""Background removal through the pinned Rust U2-Net binary.

The Rust process is deliberately started without a shell and only receives
server-owned paths. It produces one private RGBA PNG for the caller; this module
never makes an image public and never runs a cutout after watermarking.
"""

from __future__ import annotations

import asyncio
import json
import logging
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from .settings import Settings

logger = logging.getLogger(__name__)

_MAX_DIAGNOSTIC_CHARS = 1000


class CutoutError(Exception):
    """Base error for automatic cutout failures."""


class CutoutUnavailableError(CutoutError):
    """The configured binary or model is not installed."""


class CutoutInputError(CutoutError):
    """The input cannot be decoded as a supported raster image."""


class CutoutProcessError(CutoutError):
    """The Rust process failed or returned an invalid result."""


class CutoutTimeoutError(CutoutError):
    """The Rust process exceeded its time budget."""


@dataclass(frozen=True, slots=True)
class CutoutResult:
    image_bytes: bytes
    width: int
    height: int
    model: str


class CutoutEngine(Protocol):
    @property
    def available(self) -> bool: ...

    async def remove_background(self, data: bytes) -> CutoutResult: ...


class CliCutoutEngine:
    """Run the Rust binary once per request.

    Automatic cutout is an operator/admin operation, not a visitor request, so
    model startup cost is bounded by ``cutout_timeout_seconds``. A persistent
    worker is only warranted if measurements show process startup dominates.
    """

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._semaphore = asyncio.Semaphore(1)

    @property
    def available(self) -> bool:
        return self.settings.cutout_binary.is_file()

    async def remove_background(self, data: bytes) -> CutoutResult:
        if not self.available or not self.settings.cutout_model.is_file():
            raise CutoutUnavailableError("Automatic cutout engine is not installed")

        async with self._semaphore:
            return await self._run(data)

    async def _run(self, data: bytes) -> CutoutResult:
        with tempfile.TemporaryDirectory(prefix="biba-cutout-") as directory:
            work = Path(directory)
            source = work / "input.bin"
            destination = work / "output.png"
            source.write_bytes(data)
            command = [
                str(self.settings.cutout_binary),
                "--model",
                str(self.settings.cutout_model),
                "--input",
                str(source),
                "--output",
                str(destination),
                "--max-pixels",
                str(self.settings.cutout_max_pixels),
            ]
            process: asyncio.subprocess.Process | None = None
            try:
                process = await asyncio.create_subprocess_exec(
                    *command,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=self.settings.cutout_timeout_seconds,
                )
            except TimeoutError as exc:
                if process is not None:
                    process.kill()
                    await process.wait()
                raise CutoutTimeoutError("Automatic cutout timed out") from exc

            if process.returncode == 2:
                raise CutoutInputError("Input is not a supported raster image")
            if process.returncode != 0:
                diagnostic = stderr.decode("utf-8", errors="replace")
                logger.error(
                    "cutout process failed with exit %s: %s",
                    process.returncode,
                    diagnostic[:_MAX_DIAGNOSTIC_CHARS],
                )
                raise CutoutProcessError("Automatic cutout failed")

            try:
                report = json.loads(stdout.decode("utf-8"))
                width = int(report["width"])
                height = int(report["height"])
                image_bytes = destination.read_bytes()
            except (
                OSError,
                UnicodeDecodeError,
                json.JSONDecodeError,
                KeyError,
                TypeError,
                ValueError,
            ) as exc:
                raise CutoutProcessError(
                    "Automatic cutout returned an invalid result"
                ) from exc

            if width < 1 or height < 1 or not image_bytes:
                raise CutoutProcessError("Automatic cutout returned an empty result")
            return CutoutResult(
                image_bytes=image_bytes,
                width=width,
                height=height,
                model=self.settings.cutout_model.stem,
            )
