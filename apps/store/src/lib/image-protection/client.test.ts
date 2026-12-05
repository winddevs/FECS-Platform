import assert from "node:assert/strict";
import { test } from "node:test";

import { protectImage } from "./client";

const compactManifest = {
  status: "protected",
  watermark_id: "bb_0123456789abcdef",
  manifest_id: "manifest-test-123456",
  output: {
    width: 10,
    height: 10,
    format: "png",
    mime_type: "image/png",
    bytes: 10,
  },
  provenance: { wm_shape: 128 },
  detection: { status: "ok", region_count: 1 },
};

const encode = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const input = {
  data: Buffer.from("image"),
  filename: "studio.jpg",
  profile: "ecommerce" as const,
  visibleMode: "auto" as const,
  campaignAllowVisibleOmit: false,
  watermarkId: "bb_0123456789abcdef",
};

test("fetches and stores the full audit manifest after the compact response", async () => {
  const originalFetch = globalThis.fetch;
  process.env.IMAGE_PROTECTION_URL = "http://engine.test";
  process.env.IMAGE_PROTECTION_API_KEY = "test-key";
  const calls: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request) => {
    const target = String(url);
    calls.push(target);
    if (target.endsWith("/v1/protect")) {
      return new Response(Uint8Array.from([1, 2, 3]), {
        status: 200,
        headers: {
          "x-bibae-manifest": encode(compactManifest),
          "x-bibae-manifest-id": "manifest-test-123456",
        },
      });
    }
    if (target.endsWith("/v1/manifests/manifest-test-123456")) {
      return Response.json({
        ...compactManifest,
        detection: {
          status: "ok",
          region_count: 1,
          regions: [
            {
              label: "person",
              confidence: 0.9,
              polygon: [
                [0, 0],
                [1, 0],
                [1, 1],
              ],
            },
          ],
        },
      });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  try {
    const result = await protectImage(input);
    assert.deepEqual(
      (result.manifest.detection as { regions?: unknown[] }).regions?.length,
      1
    );
    assert.deepEqual(calls, [
      "http://engine.test/v1/protect",
      "http://engine.test/v1/manifests/manifest-test-123456",
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("keeps the compact manifest and records when full audit fetch fails", async () => {
  const originalFetch = globalThis.fetch;
  process.env.IMAGE_PROTECTION_URL = "http://engine.test";
  process.env.IMAGE_PROTECTION_API_KEY = "test-key";
  globalThis.fetch = (async (url: string | URL | Request) => {
    if (String(url).endsWith("/v1/protect")) {
      return new Response(Uint8Array.from([1, 2, 3]), {
        status: 200,
        headers: {
          "x-bibae-manifest": encode(compactManifest),
          "x-bibae-manifest-id": "manifest-test-123456",
        },
      });
    }
    return new Response("missing", { status: 404 });
  }) as typeof fetch;

  try {
    const result = await protectImage(input);
    assert.equal(result.manifest.status, "protected");
    assert.match(result.manifest.warnings?.join(" ") ?? "", /audit/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
