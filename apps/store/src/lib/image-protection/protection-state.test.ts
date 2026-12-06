import assert from "node:assert/strict";
import { test } from "node:test";

import type { ProtectionManifest } from "./client";
import { deriveProtectionState } from "./protection-state";

const manifest = (
  overrides: Partial<ProtectionManifest>
): ProtectionManifest => ({
  status: "protected",
  watermark_id: "bb_0123456789abcdef",
  output: {
    width: 100,
    height: 100,
    format: "png",
    mime_type: "image/png",
    bytes: 10,
  },
  provenance: { wm_shape: 128 },
  ...overrides,
});

test("derives visible-only state without inventing a watermark id", () => {
  const state = deriveProtectionState(
    {
      original: manifest({
        status: "visible_only",
        watermark_id: null,
        provenance: { mode: "disabled" },
      }),
    },
    "bb_0123456789abcdef"
  );

  assert.equal(state.protectionStatus, "visible_only");
  assert.equal(state.watermarkId, null);
  assert.equal(state.protectionManifest.watermark_id, null);
});

test("keeps the embedded watermark id when provenance is enabled", () => {
  const state = deriveProtectionState(
    { original: manifest({}) },
    "bb_0123456789abcdef"
  );

  assert.equal(state.protectionStatus, "protected");
  assert.equal(state.watermarkId, "bb_0123456789abcdef");
});

test("gives manual review precedence while retaining embedded provenance", () => {
  const state = deriveProtectionState(
    {
      original: manifest({ status: "manual_review" }),
      card: manifest({ status: "protected" }),
    },
    "bb_0123456789abcdef"
  );

  assert.equal(state.protectionStatus, "manual_review");
  assert.equal(state.watermarkId, "bb_0123456789abcdef");
});

test("marks a low-resolution source for review while keeping its watermark", () => {
  const warning = "bb-18.jpg is 960×1280px; use an image at least 1536px wide.";
  const state = deriveProtectionState(
    { original: manifest({}) },
    "bb_0123456789abcdef",
    warning
  );

  assert.equal(state.protectionStatus, "manual_review");
  assert.equal(state.watermarkId, "bb_0123456789abcdef");
  assert.equal(state.protectionError, warning);
});
