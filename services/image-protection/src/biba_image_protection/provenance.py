"""Authenticated, error-corrected payloads for invisible watermarks.

The public image never needs to contain a shop name or SKU.  It carries a short
random asset id; the Media Pipeline keeps the id -> product/collection/campaign
mapping.  A truncated HMAC makes forged provenance detectable, while
Reed-Solomon coding repairs bit errors introduced by resizing and compression.
"""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from dataclasses import dataclass

import numpy as np
from reedsolo import RSCodec

from .settings import WatermarkSecurity

_MAGIC = b"\xbb\x01"
_ID_BYTES = 8
_SIGNATURE_BYTES = 6
RAW_PAYLOAD_BYTES = len(_MAGIC) + _ID_BYTES + _SIGNATURE_BYTES
WATERMARK_ID_PATTERN = re.compile(r"^bb_[0-9a-f]{16}$")


@dataclass(frozen=True, slots=True)
class DecodedPayload:
    valid: bool
    watermark_id: str | None
    corrected_bytes: int
    error: str | None = None


def new_watermark_id() -> str:
    return f"bb_{secrets.token_hex(_ID_BYTES)}"


def validate_watermark_id(watermark_id: str) -> str:
    if not WATERMARK_ID_PATTERN.fullmatch(watermark_id):
        raise ValueError(
            "watermark_id must have the form bb_ followed by 16 hex characters"
        )
    return watermark_id


def _id_bytes(watermark_id: str) -> bytes:
    validate_watermark_id(watermark_id)
    return bytes.fromhex(watermark_id.removeprefix("bb_"))


def _signature(watermark_id: bytes, key_id: str, secret: bytes) -> bytes:
    message = b"biba-image-protection\x00" + key_id.encode("utf-8") + watermark_id
    return hmac.new(secret, message, hashlib.sha256).digest()[:_SIGNATURE_BYTES]


def derive_security(secret: bytes, key_id: str) -> WatermarkSecurity:
    """Derive reproducible passwords; the secret itself never enters the image."""

    def password(label: bytes) -> int:
        digest = hmac.new(
            secret, key_id.encode("utf-8") + label, hashlib.sha256
        ).digest()
        return int.from_bytes(digest[:4], "big") % 2_147_483_647

    return WatermarkSecurity(
        password_img=password(b"\x01image"),
        password_wm=password(b"\x02watermark"),
    )


def encode_payload(
    watermark_id: str, key_id: str, secret: bytes, ecc_bytes: int = 16
) -> tuple[np.ndarray, bytes, bytes]:
    """Return (bits, raw_payload, ecc_payload) for the watermark embedder."""

    identifier = _id_bytes(watermark_id)
    raw = _MAGIC + identifier + _signature(identifier, key_id, secret)
    if len(raw) != RAW_PAYLOAD_BYTES:
        raise AssertionError("unexpected provenance payload size")
    encoded = bytes(RSCodec(ecc_bytes).encode(raw))
    bits = np.unpackbits(np.frombuffer(encoded, dtype=np.uint8))
    return bits, raw, encoded


def decode_payload(
    bits: np.ndarray,
    key_id: str,
    secret: bytes,
    ecc_bytes: int = 16,
    expected_watermark_id: str | None = None,
) -> DecodedPayload:
    expected_bits = (RAW_PAYLOAD_BYTES + ecc_bytes) * 8
    if bits.size != expected_bits:
        return DecodedPayload(False, None, 0, "unexpected watermark shape")

    encoded = np.packbits((bits >= 0.5).astype(np.uint8)).tobytes()
    try:
        decoded, _full, errata = RSCodec(ecc_bytes).decode(encoded)
    except Exception:
        return DecodedPayload(False, None, 0, "too many bit errors to recover payload")

    raw = bytes(decoded)
    if len(raw) != RAW_PAYLOAD_BYTES or not raw.startswith(_MAGIC):
        return DecodedPayload(False, None, len(errata), "invalid payload header")

    identifier = raw[len(_MAGIC) : len(_MAGIC) + _ID_BYTES]
    signature = raw[-_SIGNATURE_BYTES:]
    if not hmac.compare_digest(signature, _signature(identifier, key_id, secret)):
        return DecodedPayload(False, None, len(errata), "payload authentication failed")

    watermark_id = f"bb_{identifier.hex()}"
    if expected_watermark_id is not None:
        validate_watermark_id(expected_watermark_id)
        if not hmac.compare_digest(watermark_id, expected_watermark_id):
            return DecodedPayload(
                False,
                watermark_id,
                len(errata),
                "watermark id does not match the expected asset",
            )

    return DecodedPayload(True, watermark_id, len(errata))
