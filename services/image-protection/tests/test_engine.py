from __future__ import annotations

import asyncio
import io
from dataclasses import replace

import numpy as np
import pytest
from PIL import Image

from biba_image_protection.detector import DisabledDetector
from biba_image_protection.engine import (
    ImageProtectionEngine,
    ProtectionError,
    ProtectOptions,
)
from biba_image_protection.placement import (
    choose_safe_placement,
    logo_size_for,
    margin_for,
)
from biba_image_protection.profiles import PROFILES, can_omit_visible, get_profile
from biba_image_protection.provenance import (
    DecodedPayload,
    decode_payload,
    encode_payload,
    new_watermark_id,
)


def test_brand_profiles_match_the_approved_starting_ranges() -> None:
    editorial = get_profile("editorial")
    ecommerce = get_profile("ecommerce")
    social = get_profile("social")

    assert (editorial.logo_width.minimum, editorial.logo_width.maximum) == (0.05, 0.06)
    assert (ecommerce.logo_width.minimum, ecommerce.logo_width.maximum) == (0.06, 0.08)
    assert (social.logo_width.minimum, social.logo_width.maximum) == (0.08, 0.10)
    assert (editorial.opacity.minimum, editorial.opacity.maximum) == (0.20, 0.25)
    assert (ecommerce.opacity.minimum, ecommerce.opacity.maximum) == (0.25, 0.35)
    assert (social.opacity.minimum, social.opacity.maximum) == (0.30, 0.40)
    assert all(profile.invisible_watermark for profile in PROFILES.values())
    assert can_omit_visible(editorial, campaign_approved=False)
    assert can_omit_visible(ecommerce, campaign_approved=False)
    assert not can_omit_visible(social, campaign_approved=False)
    assert can_omit_visible(social, campaign_approved=True)


def test_safe_placement_has_zero_overlap_with_protected_mask() -> None:
    image = Image.new("RGB", (1600, 2000), (230, 228, 224))
    mask = np.zeros((2000, 1600), dtype=bool)
    mask[80:1900, 480:1220] = True
    logo_size = logo_size_for(
        image.size, 6.0, get_profile("ecommerce").logo_width.default
    )
    margin = margin_for(image.width, get_profile("ecommerce").edge_margin.default)

    placement = choose_safe_placement(image, mask, logo_size, margin)

    assert placement is not None
    box = placement.box
    assert not np.any(mask[box.y : box.y + box.height, box.x : box.x + box.width])
    assert box.x >= 0 and box.y >= 0
    assert box.x + box.width <= image.width
    assert box.y + box.height <= image.height


def test_engine_preserves_high_resolution_hero_master(settings, fake_detector) -> None:
    image = Image.new("RGB", (3200, 2400), (228, 222, 214))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=95)
    engine = ImageProtectionEngine(
        replace(settings, invisible_watermark=False, max_master_side=3840),
        fake_detector,
    )

    result = asyncio.run(
        engine.protect(
            buffer.getvalue(),
            "hero.jpg",
            ProtectOptions(profile_id="ecommerce"),
        )
    )

    assert result.manifest["source"]["width"] == 3200
    assert result.manifest["master"] == {"width": 3200, "height": 2400}
    assert result.manifest["output"]["width"] == 3200
    assert result.manifest["output"]["height"] == 2400


def test_engine_places_visible_mark_in_safe_area_and_self_verifies(
    engine: ImageProtectionEngine, synthetic_image_bytes: bytes
) -> None:
    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="editorial"),
        )
    )

    assert result.status == "protected"
    assert result.manifest["visible"]["mode"] == "safe-area"
    assert result.manifest["output"]["width"] == 1600
    assert result.manifest["output"]["height"] == 2000
    assert result.manifest["provenance"]["self_verified"] is True
    assert result.manifest["provenance"]["master_width"] == 1600
    assert result.manifest["provenance"]["master_height"] == 2000

    verified = engine.verify(result.image_bytes, result.manifest, result.watermark_id)
    assert verified.valid
    assert verified.watermark_id == result.watermark_id
    assert verified.error is None


def test_engine_fails_closed_to_extended_canvas_when_detector_is_disabled(
    settings, synthetic_image_bytes: bytes
) -> None:
    engine = ImageProtectionEngine(settings, DisabledDetector())
    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce"),
        )
    )

    assert result.manifest["visible"]["mode"] == "extended-canvas"
    assert result.manifest["output"]["height"] > 2000
    box = result.manifest["visible"]["box"]
    assert box["y"] >= 2000
    assert result.manifest["warnings"]
    assert engine.verify(result.image_bytes, result.manifest, result.watermark_id).valid


def test_engine_can_omit_visible_mark_only_when_profile_allows_it(
    engine: ImageProtectionEngine, synthetic_image_bytes: bytes
) -> None:
    with pytest.raises(ProtectionError, match="campaign approval"):
        asyncio.run(
            engine.protect(
                synthetic_image_bytes,
                "studio.jpg",
                ProtectOptions(profile_id="social", visible_mode="omit"),
            )
        )

    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce", visible_mode="omit"),
        )
    )
    assert result.manifest["visible"]["mode"] == "omitted"
    assert result.manifest["output"]["width"] == 1600
    assert result.manifest["output"]["height"] == 2000


def test_provenance_payload_is_authenticated_and_error_corrected(settings) -> None:
    watermark_id = new_watermark_id()
    bits, _raw, _encoded = encode_payload(
        watermark_id, settings.watermark_key_id, settings.watermark_secret
    )
    damaged = bits.copy()
    damaged[:12] = 1 - damaged[:12]

    decoded = decode_payload(
        damaged,
        settings.watermark_key_id,
        settings.watermark_secret,
        expected_watermark_id=watermark_id,
    )
    assert decoded.valid
    assert decoded.watermark_id == watermark_id
    assert decoded.corrected_bytes > 0

    wrong_asset = decode_payload(
        bits,
        settings.watermark_key_id,
        settings.watermark_secret,
        expected_watermark_id=new_watermark_id(),
    )
    assert not wrong_asset.valid
    assert "does not match" in (wrong_asset.error or "")

    wrong_key = decode_payload(
        bits,
        "another-key",
        settings.watermark_secret,
    )
    assert not wrong_key.valid


def test_verification_rejects_an_unrelated_image(
    engine: ImageProtectionEngine, synthetic_image_bytes: bytes
) -> None:
    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce"),
        )
    )
    other = Image.new("RGB", (1200, 1200), (250, 250, 250))
    buffer = io.BytesIO()
    other.save(buffer, format="PNG")

    verified = engine.verify(buffer.getvalue(), result.manifest, result.watermark_id)
    assert not verified.valid


def test_engine_settings_are_reproducible(settings) -> None:
    first = replace(settings, watermark_key_id="another-key")
    assert first.watermark_key_id == "another-key"
    assert settings.min_verifiable_width == 640


def test_invisible_watermark_can_be_disabled_for_visual_fidelity(
    settings, synthetic_image_bytes: bytes, fake_detector
) -> None:
    engine = ImageProtectionEngine(
        replace(settings, invisible_watermark=False), fake_detector
    )
    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce"),
        )
    )
    assert result.status == "visible_only"
    assert result.manifest["watermark_id"] is None
    assert result.manifest["provenance"] == {"mode": "disabled"}
    verified = engine.verify(result.image_bytes, result.manifest)
    assert not verified.valid
    assert verified.status == "disabled"
    assert "disabled" in (verified.error or "")


def test_disabling_invisible_provenance_cannot_leave_an_unprotected_image(
    settings, synthetic_image_bytes: bytes, fake_detector
) -> None:
    engine = ImageProtectionEngine(
        replace(settings, invisible_watermark=False), fake_detector
    )

    with pytest.raises(ProtectionError, match="unprotected"):
        asyncio.run(
            engine.protect(
                synthetic_image_bytes,
                "studio.jpg",
                ProtectOptions(profile_id="ecommerce", visible_mode="omit"),
            )
        )


def test_custom_logo_is_tinted_for_contrast() -> None:
    from biba_image_protection.rendering import LogoRenderer

    logo = Image.new("RGBA", (20, 10), (0, 0, 0, 0))
    for x in range(20):
        for y in range(10):
            if 2 <= x < 18 and 2 <= y < 8:
                logo.putpixel((x, y), (12, 34, 56, 255))

    import tempfile
    from pathlib import Path

    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "logo.png"
        logo.save(path)
        renderer = LogoRenderer(path)
        light = renderer.render((20, 10), 1.0, (255, 255, 255))
        dark = renderer.render((20, 10), 1.0, (17, 17, 17))

    assert light.getpixel((5, 5)) == (255, 255, 255, 255)
    assert dark.getpixel((5, 5)) == (17, 17, 17, 255)


def test_watermark_strength_is_configurable_and_verifiable(
    settings, synthetic_image_bytes: bytes, fake_detector
) -> None:
    engine = ImageProtectionEngine(
        replace(
            settings,
            watermark_d1=80,
            watermark_d2=0,
            watermark_ecc_bytes=16,
            watermark_color_mode="luminance",
        ),
        fake_detector,
    )

    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce", visible_mode="omit"),
        )
    )

    assert result.status == "protected"
    assert result.manifest["provenance"]["strength"] == {"d1": 80, "d2": 0}
    assert result.manifest["provenance"]["ecc_bytes"] == 16
    verified = engine.verify(result.image_bytes, result.manifest)
    assert verified.valid, verified.error
    assert verified.watermark_id == result.watermark_id

    source = Image.open(io.BytesIO(synthetic_image_bytes)).convert("RGB")
    protected = Image.open(io.BytesIO(result.image_bytes)).convert("RGB")
    source_chroma = float(np.mean(np.ptp(np.asarray(source), axis=2)))
    protected_chroma = float(np.mean(np.ptp(np.asarray(protected), axis=2)))
    assert protected_chroma > source_chroma * 0.5


def test_luminance_mode_preserves_chroma_when_roundtrip_is_reliable(
    settings, synthetic_image_bytes: bytes, fake_detector
) -> None:
    engine = ImageProtectionEngine(
        replace(
            settings,
            watermark_d1=35,
            watermark_d2=0,
            watermark_ecc_bytes=16,
            watermark_color_mode="luminance",
        ),
        fake_detector,
    )

    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce", visible_mode="omit"),
        )
    )

    assert result.manifest["provenance"]["color_mode"] == "luminance"
    source = Image.open(io.BytesIO(synthetic_image_bytes)).convert("RGB")
    protected = Image.open(io.BytesIO(result.image_bytes)).convert("RGB")
    source_chroma = float(np.mean(np.ptp(np.asarray(source), axis=2)))
    protected_chroma = float(np.mean(np.ptp(np.asarray(protected), axis=2)))
    assert protected_chroma > source_chroma * 0.5
    assert engine.verify(result.image_bytes, result.manifest).valid


def test_manifest_contains_perceptual_fingerprints(
    engine: ImageProtectionEngine, synthetic_image_bytes: bytes
) -> None:
    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce"),
        )
    )

    fingerprint = result.manifest["fingerprint"]
    assert fingerprint["algorithm"] == "dhash-64"
    assert len(fingerprint["source"]) == 16
    assert len(fingerprint["protected"]) == 16


def _transparent_cutout_bytes() -> bytes:
    """A full-body style cutout: opaque subject, fully transparent surroundings."""
    image = Image.new("RGBA", (1600, 2048), (0, 0, 0, 0))
    subject = Image.new("RGBA", (500, 1700), (40, 44, 52, 255))
    image.paste(subject, (550, 180))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def test_extended_canvas_keeps_cutouts_transparent(settings) -> None:
    """Regression: the fallback used to flatten a cutout onto opaque white.

    That produced a white card behind the model on the storefront. Alpha must
    survive both in the original area and in the added border.
    """
    engine = ImageProtectionEngine(settings, DisabledDetector())
    result = asyncio.run(
        engine.protect(
            _transparent_cutout_bytes(),
            "cutout.png",
            ProtectOptions(profile_id="editorial"),
        )
    )
    assert result.manifest["visible"]["mode"] == "extended-canvas"
    output = Image.open(io.BytesIO(result.image_bytes)).convert("RGBA")
    # Original area: a corner far from the subject is still fully transparent.
    assert output.getpixel((10, 10))[3] == 0
    assert output.getpixel((output.width - 10, 2048 - 10))[3] == 0
    # Added border: only the faint logo may be visible; the rest stays clear.
    border_alpha = np.asarray(output.getchannel("A"))[2048:, :]
    assert border_alpha.size > 0
    assert (border_alpha == 0).mean() > 0.9
    assert int(border_alpha.max()) < 128


def test_extended_canvas_still_uses_white_border_for_opaque_photos(
    settings, synthetic_image_bytes: bytes
) -> None:
    engine = ImageProtectionEngine(settings, DisabledDetector())
    result = asyncio.run(
        engine.protect(
            synthetic_image_bytes,
            "studio.jpg",
            ProtectOptions(profile_id="ecommerce"),
        )
    )
    output = Image.open(io.BytesIO(result.image_bytes)).convert("RGBA")
    assert result.manifest["visible"]["mode"] == "extended-canvas"
    assert output.getpixel((5, output.height - 5))[3] == 255


def test_small_derivative_falls_back_to_visible_only_when_unverifiable(
    settings, fake_detector, monkeypatch
) -> None:
    image = Image.new("RGBA", (400, 300), (40, 44, 52, 180))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")

    def fail_extraction(*args, **kwargs):
        return DecodedPayload(False, None, 0, "too many bit errors")

    monkeypatch.setattr(
        ImageProtectionEngine, "_extract_provenance", fail_extraction
    )
    engine = ImageProtectionEngine(settings, fake_detector)
    result = asyncio.run(
        engine.protect(
            buffer.getvalue(),
            "thumbnail.png",
            ProtectOptions(profile_id="editorial"),
        )
    )

    assert result.status == "visible_only"
    assert result.watermark_id is None
    assert result.manifest["provenance"] == {
        "mode": "disabled",
        "reason": "below_min_verifiable_width",
        "min_verifiable_width": settings.min_verifiable_width,
    }
    assert any(
        "below_min_verifiable_width" in warning
        for warning in result.manifest["warnings"]
    )


def test_large_derivative_still_rejects_unverifiable_provenance(
    settings, fake_detector, monkeypatch
) -> None:
    image = Image.new("RGB", (1200, 1600), (40, 44, 52))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG")

    def fail_extraction(*args, **kwargs):
        return DecodedPayload(False, None, 0, "too many bit errors")

    monkeypatch.setattr(
        ImageProtectionEngine, "_extract_provenance", fail_extraction
    )
    engine = ImageProtectionEngine(settings, fake_detector)

    with pytest.raises(ProtectionError, match="Internal provenance"):
        asyncio.run(
            engine.protect(
                buffer.getvalue(),
                "master.jpg",
                ProtectOptions(profile_id="editorial"),
            )
        )


def test_large_derivative_can_fall_back_to_visible_only_when_allowed(
    settings, fake_detector, monkeypatch
) -> None:
    image = Image.new("RGB", (768, 1024), (40, 44, 52))
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG")

    def fail_extraction(*args, **kwargs):
        return DecodedPayload(False, None, 0, "too many bit errors")

    monkeypatch.setattr(
        ImageProtectionEngine, "_extract_provenance", fail_extraction
    )
    engine = ImageProtectionEngine(settings, fake_detector)
    result = asyncio.run(
        engine.protect(
            buffer.getvalue(),
            "card.jpg",
            ProtectOptions(
                profile_id="editorial",
                allow_unverified_derivative=True,
            ),
        )
    )

    assert result.status == "visible_only"
    assert result.watermark_id is None
    assert result.manifest["provenance"] == {
        "mode": "disabled",
        "reason": "unverified_derivative",
        "min_verifiable_width": settings.min_verifiable_width,
    }


def test_cutout_logo_stays_out_of_the_contact_shadow_zone(
    settings, fake_detector
) -> None:
    engine = ImageProtectionEngine(settings, fake_detector)
    result = asyncio.run(
        engine.protect(
            _transparent_cutout_bytes(),
            "cutout.png",
            ProtectOptions(profile_id="editorial"),
        )
    )

    assert result.manifest["visible"]["mode"] == "safe-area"
    assert result.manifest["output"]["height"] == 2048
    box = result.manifest["visible"]["box"]
    assert box["y"] + box["height"] <= 2048 * 0.8


def test_extended_canvas_places_logo_away_from_subject_center(
    settings,
) -> None:
    engine = ImageProtectionEngine(settings, DisabledDetector())
    result = asyncio.run(
        engine.protect(
            _transparent_cutout_bytes(),
            "cutout.png",
            ProtectOptions(profile_id="editorial"),
        )
    )

    assert result.manifest["visible"]["mode"] == "extended-canvas"
    box = result.manifest["visible"]["box"]
    centered_x = (1600 - box["width"]) // 2
    assert box["x"] != centered_x
    assert box["y"] >= 2048
