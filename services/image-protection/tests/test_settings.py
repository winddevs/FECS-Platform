from __future__ import annotations

import pytest

from biba_image_protection.settings import Settings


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