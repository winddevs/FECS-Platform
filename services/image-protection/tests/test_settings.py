from __future__ import annotations

import pytest

from biba_image_protection.settings import Settings


def test_settings_default_master_side_supports_retina_heroes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("BIBAE_MAX_MASTER_SIDE", raising=False)

    assert Settings.from_env().max_master_side == 3840


def test_settings_read_explicit_invisible_watermark_false(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BIBAE_INVISIBLE_WATERMARK", "false")

    assert Settings.from_env().invisible_watermark is False


def test_settings_reject_an_unrecognized_boolean(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BIBAE_INVISIBLE_WATERMARK", "ture")

    with pytest.raises(ValueError, match="BIBAE_INVISIBLE_WATERMARK"):
        Settings.from_env()


def test_settings_read_watermark_strength_and_color_mode(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BIBAE_WATERMARK_D1", "80")
    monkeypatch.setenv("BIBAE_WATERMARK_D2", "0")
    monkeypatch.setenv("BIBAE_WATERMARK_ECC_BYTES", "16")
    monkeypatch.setenv("BIBAE_WATERMARK_COLOR_MODE", "luminance")

    settings = Settings.from_env()

    assert settings.watermark_d1 == 80
    assert settings.watermark_d2 == 0
    assert settings.watermark_ecc_bytes == 16
    assert settings.watermark_color_mode == "luminance"


def test_settings_reject_invalid_watermark_parameters(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BIBAE_WATERMARK_D1", "100")
    monkeypatch.setenv("BIBAE_WATERMARK_D2", "101")
    with pytest.raises(ValueError, match="WATERMARK_D2"):
        Settings.from_env()

    monkeypatch.setenv("BIBAE_WATERMARK_D2", "0")
    monkeypatch.setenv("BIBAE_WATERMARK_ECC_BYTES", "129")
    with pytest.raises(ValueError, match="WATERMARK_ECC_BYTES"):
        Settings.from_env()

    monkeypatch.setenv("BIBAE_WATERMARK_ECC_BYTES", "32")
    monkeypatch.setenv("BIBAE_WATERMARK_COLOR_MODE", "cmyk")
    with pytest.raises(ValueError, match="WATERMARK_COLOR_MODE"):
        Settings.from_env()