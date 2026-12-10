"""Pillow rendering for visible brand marks."""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

Color = tuple[int, int, int]


class LogoRenderer:
    def __init__(
        self, logo_path: Path | None = None, text: str = "BIBAE STUDIOS"
    ) -> None:
        self.logo_path = logo_path
        self.text = text
        self._source: Image.Image | None = None
        if logo_path is not None:
            with Image.open(logo_path) as image:
                self._source = image.convert("RGBA")
                self._source.load()
        self.aspect_ratio = (
            self._source.width / self._source.height if self._source else 6.0
        )

    @property
    def is_custom(self) -> bool:
        return self._source is not None

    def _wordmark(self, width: int, color: Color) -> Image.Image:
        # Render large once for clean antialiasing, then resample.  Pillow's
        # built-in scalable font keeps the service self-contained.
        font = ImageFont.load_default(size=180)
        probe = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
        draw = ImageDraw.Draw(probe)
        bbox = draw.textbbox((0, 0), self.text, font=font)
        text_width = max(1, bbox[2] - bbox[0])
        text_height = max(1, bbox[3] - bbox[1])
        high = Image.new("RGBA", (text_width, text_height), (0, 0, 0, 0))
        high_draw = ImageDraw.Draw(high)
        high_draw.text((-bbox[0], -bbox[1]), self.text, font=font, fill=(*color, 255))
        height = max(1, round(width * text_height / text_width))
        return high.resize((width, height), Image.Resampling.LANCZOS)

    def render(
        self, size: tuple[int, int], opacity: float, color: Color | None = None
    ) -> Image.Image:
        width, height = size
        if self._source is not None:
            source = self._source.resize((width, height), Image.Resampling.LANCZOS)
            alpha = source.getchannel("A")
            logo = Image.new(
                "RGBA", (width, height), (*(color or (17, 17, 17)), 255)
            )
            logo.putalpha(alpha)
        else:
            logo = self._wordmark(width, color or (255, 255, 255))
            if (logo.width, logo.height) != (width, height):
                logo = logo.resize((width, height), Image.Resampling.LANCZOS)

        alpha = logo.getchannel("A")
        alpha = alpha.point(lambda value: round(value * opacity))
        logo.putalpha(alpha)
        return logo


def contrasting_logo_color(image: Image.Image, box: tuple[int, int, int, int]) -> Color:
    """Pick a monochrome mark with enough contrast for the chosen area."""

    patch = image.crop(box).convert("L")
    luminance = float(np.asarray(patch, dtype=np.float32).mean()) / 255.0
    return (17, 17, 17) if luminance > 0.55 else (255, 255, 255)


def composite_logo(
    image: Image.Image,
    logo: Image.Image,
    x: int,
    y: int,
) -> Image.Image:
    base = image.convert("RGBA")
    base.alpha_composite(logo, (x, y))
    return base


def _has_transparency(image: Image.Image) -> bool:
    if image.mode in {"RGBA", "LA"}:
        return image.getchannel("A").getextrema()[0] < 255
    return image.mode == "P" and "transparency" in image.info


def extended_canvas_position(
    image_size: tuple[int, int],
    logo_size: tuple[int, int],
    margin: int,
    horizontal_align: str = "center",
) -> tuple[int, int]:
    image_width, image_height = image_size
    logo_width, _logo_height = logo_size
    if horizontal_align == "left":
        x = margin
    elif horizontal_align == "right":
        x = max(margin, image_width - margin - logo_width)
    else:
        x = max(0, (image_width - logo_width) // 2)
    return x, image_height + margin


def extend_canvas(
    image: Image.Image,
    logo: Image.Image,
    margin: int,
    background: Color = (255, 255, 255),
    horizontal_align: str = "center",
) -> Image.Image:
    """Put the mark in a new border; zero pixels of the original are covered.

    A cutout (an image with real transparency) keeps a transparent border.
    Flattening it onto an opaque colour would put a visible card behind the
    subject on the storefront.
    """
    output_size = (image.width, image.height + logo.height + margin * 2)
    fill = (0, 0, 0, 0) if _has_transparency(image) else (*background, 255)
    canvas = Image.new("RGBA", output_size, fill)
    canvas.alpha_composite(image.convert("RGBA"), (0, 0))
    x, y = extended_canvas_position(
        image.size, logo.size, margin, horizontal_align
    )
    canvas.alpha_composite(logo, (x, y))
    return canvas
