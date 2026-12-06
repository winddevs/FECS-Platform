import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isSafePublicMediaUrl,
  mediaRevision,
  releaseKey,
  validateMediaForRole,
} from "../media-policy";

describe("lookbook media policy", () => {
  const now = "2026-12-06T10:00:00.000Z";

  it("rejects private originals and signed URLs", () => {
    assert.equal(
      isSafePublicMediaUrl("https://cdn.example.com/cms/media/look.png?v=1"),
      true
    );
    assert.equal(
      isSafePublicMediaUrl("https://cdn.example.com/cms/originals/look.png"),
      false
    );
    assert.equal(
      isSafePublicMediaUrl(
        "https://cdn.example.com/cms/media/look.png?X-Amz-Signature=abc"
      ),
      false
    );
  });

  it("requires protected status, a manifest and a public derivative", () => {
    assert.deepEqual(
      validateMediaForRole(
        {
          id: "m1",
          url: "https://cdn.example.com/cms/media/look.png",
          updatedAt: now,
          protectionStatus: "protected",
          protectionManifest: { version: 1 },
          mimeType: "image/png",
          width: 1600,
          height: 2400,
        },
        "model"
      ),
      []
    );

    const issues = validateMediaForRole(
      {
        id: "m1",
        url: "https://cdn.example.com/cms/originals/look.png",
        updatedAt: now,
        protectionStatus: "pending",
        protectionManifest: null,
        mimeType: "image/jpeg",
        width: 1600,
        height: 2400,
      },
      "model"
    );
    assert.ok(issues.includes("PROTECTION_DISABLED"));
    assert.ok(issues.includes("MISSING_MANIFEST"));
    assert.ok(issues.includes("ALPHA_INVALID"));
    assert.ok(issues.includes("ORIGINAL_NOT_PRIVATE"));
  });

  it("uses stable role keys and immutable media revisions", () => {
    assert.equal(releaseKey({ role: "cover", mediaId: "m1" }), "cover:m1");
    assert.equal(mediaRevision({ updatedAt: now }), now);
    assert.equal(mediaRevision({}), "unknown");
  });
});
