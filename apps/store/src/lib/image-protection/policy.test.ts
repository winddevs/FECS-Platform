import assert from "node:assert/strict";
import { test } from "node:test";

import {
  assertMediaCanBeStored,
  isProtectedRasterImage,
  UnsupportedMediaProtectionError,
} from "./policy";

test("recognises formats the raster engine can protect", () => {
  assert.equal(isProtectedRasterImage("image/jpeg"), true);
  assert.equal(isProtectedRasterImage("image/png"), true);
  assert.equal(isProtectedRasterImage("image/webp"), true);
  assert.equal(isProtectedRasterImage("image/gif"), false);
  assert.equal(isProtectedRasterImage("image/svg+xml"), false);
  assert.equal(isProtectedRasterImage("video/mp4"), false);
});

test("rejects unsupported formats instead of silently publishing them", () => {
  assert.throws(
    () =>
      assertMediaCanBeStored({
        protectionEnabled: true,
        allowUnprotected: false,
        mimeType: "video/mp4",
      }),
    UnsupportedMediaProtectionError
  );
  assert.throws(
    () =>
      assertMediaCanBeStored({
        protectionEnabled: true,
        allowUnprotected: false,
        mimeType: "image/gif",
      }),
    /GIF, SVG and video/
  );
});

test("allows raster images and explicitly approved pass-through", () => {
  assert.doesNotThrow(() =>
    assertMediaCanBeStored({
      protectionEnabled: true,
      allowUnprotected: false,
      mimeType: "image/jpeg",
    })
  );
  assert.doesNotThrow(() =>
    assertMediaCanBeStored({
      protectionEnabled: true,
      allowUnprotected: true,
      mimeType: "video/mp4",
    })
  );
  assert.doesNotThrow(() =>
    assertMediaCanBeStored({
      protectionEnabled: false,
      allowUnprotected: false,
      mimeType: "image/svg+xml",
    })
  );
});
