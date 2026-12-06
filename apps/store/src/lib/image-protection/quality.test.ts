import assert from "node:assert/strict";
import { test } from "node:test";

import type { ProtectionManifest } from "./client";
import {
  DEFAULT_PRODUCT_IMAGE_MIN_WIDTH,
  productImageMinWidth,
  productImageQualityWarning,
  sourceDimensionsFromManifest,
} from "./quality";

const manifest = (source?: unknown): ProtectionManifest =>
  ({
    status: "protected",
    watermark_id: "bb_0123456789abcdef",
    output: {
      width: 120,
      height: 160,
      format: "png",
      mime_type: "image/png",
      bytes: 10,
    },
    provenance: {},
    source,
  }) as ProtectionManifest;

test("warns when a product image is below the high-resolution threshold", () => {
  const warning = productImageQualityWarning({
    filename: "bb-18.jpg",
    width: 960,
    height: 1280,
  });

  assert.match(warning ?? "", /bb-18\.jpg/);
  assert.match(warning ?? "", /960/);
  assert.match(warning ?? "", /1280/);
  assert.match(warning ?? "", /1536/);
});

test("accepts images at or above the high-resolution threshold", () => {
  assert.equal(
    productImageQualityWarning({
      filename: "look.jpg",
      width: DEFAULT_PRODUCT_IMAGE_MIN_WIDTH,
      height: 2048,
    }),
    null
  );
});

test("reads source dimensions from the engine manifest", () => {
  assert.deepEqual(
    sourceDimensionsFromManifest(
      manifest({ width: 960, height: 1280, filename: "bb-18.jpg" })
    ),
    { width: 960, height: 1280 }
  );
  assert.equal(sourceDimensionsFromManifest(manifest()), null);
  assert.equal(sourceDimensionsFromManifest(manifest({ width: 0 })), null);
});

test("allows overriding the minimum width with a sane fallback", () => {
  assert.equal(productImageMinWidth("1200"), 1200);
  assert.equal(
    productImageMinWidth("invalid"),
    DEFAULT_PRODUCT_IMAGE_MIN_WIDTH
  );
  assert.equal(
    productImageMinWidth(undefined),
    DEFAULT_PRODUCT_IMAGE_MIN_WIDTH
  );
});
