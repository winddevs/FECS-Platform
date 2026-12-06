import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isAuthorizedRevalidation,
  requestRevalidation,
  tagsForSlug,
} from "../server/revalidation";

const env = {
  REVALIDATE_SECRET: "s3cret-value",
  PAYLOAD_SERVER_URL: "http://localhost:8000",
} as NodeJS.ProcessEnv;

describe("lookbook cache revalidation", () => {
  it("only ever revalidates the fixed lookbook tags plus a validated slug", () => {
    assert.deepEqual(tagsForSlug(), ["lookbooks", "lookbooks-sitemap"]);
    assert.deepEqual(tagsForSlug("atelier-01"), [
      "lookbooks",
      "lookbooks-sitemap",
      "lookbook:atelier-01",
    ]);
    assert.deepEqual(tagsForSlug("../carts"), [
      "lookbooks",
      "lookbooks-sitemap",
    ]);
    assert.deepEqual(tagsForSlug("a b"), ["lookbooks", "lookbooks-sitemap"]);
    assert.deepEqual(tagsForSlug("x".repeat(200)), [
      "lookbooks",
      "lookbooks-sitemap",
    ]);
  });

  it("authorizes only the exact secret and fails closed without one", () => {
    assert.equal(
      isAuthorizedRevalidation("s3cret-value", "s3cret-value"),
      true
    );
    assert.equal(
      isAuthorizedRevalidation("s3cret-valuf", "s3cret-value"),
      false
    );
    assert.equal(isAuthorizedRevalidation("", "s3cret-value"), false);
    assert.equal(isAuthorizedRevalidation(null, "s3cret-value"), false);
    assert.equal(isAuthorizedRevalidation("anything", undefined), false);
    assert.equal(isAuthorizedRevalidation("", ""), false);
  });

  it("skips quietly when no secret or no server address is configured", async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    assert.equal(
      await requestRevalidation({ env: {} as NodeJS.ProcessEnv, fetchImpl }),
      "skipped"
    );
    assert.equal(
      await requestRevalidation({
        env: { REVALIDATE_SECRET: "x" } as NodeJS.ProcessEnv,
        fetchImpl,
      }),
      "skipped"
    );
    assert.equal(called, false);
  });

  it("posts the secret and slug to the running server", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const result = await requestRevalidation({
      slug: "atelier-01",
      env,
      fetchImpl,
    });
    assert.equal(result, "sent");
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, "http://localhost:8000/api/revalidate/lookbooks");
    assert.equal(seen[0].init.method, "POST");
    const headers = seen[0].init.headers as Record<string, string>;
    assert.equal(headers["x-revalidate-secret"], "s3cret-value");
    assert.deepEqual(JSON.parse(String(seen[0].init.body)), {
      slug: "atelier-01",
    });
  });

  it("reports failure instead of throwing when the server is unreachable or refuses", async () => {
    const refused = (async () =>
      new Response(null, { status: 401 })) as typeof fetch;
    const down = (async () => {
      throw new Error("ECONNREFUSED");
    }) as typeof fetch;
    assert.equal(
      await requestRevalidation({ env, fetchImpl: refused }),
      "failed"
    );
    assert.equal(await requestRevalidation({ env, fetchImpl: down }), "failed");
  });
});
