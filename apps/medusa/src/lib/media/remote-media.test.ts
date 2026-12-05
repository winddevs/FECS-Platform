import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isAllowedMediaFetchUrl,
  readResponseBytesWithLimit,
} from "./remote-media";

test("allows only configured media origins and blocks credential URLs", () => {
  const env = {
    MEDUSA_MEDIA_FETCH_ALLOWED_ORIGINS: "https://cdn.example.com",
  };

  assert.equal(
    isAllowedMediaFetchUrl("https://cdn.example.com/look.jpg", env),
    true
  );
  assert.equal(
    isAllowedMediaFetchUrl("https://evil.example.com/look.jpg", env),
    false
  );
  assert.equal(
    isAllowedMediaFetchUrl("https://user:pass@cdn.example.com/look.jpg", env),
    false
  );
  assert.equal(isAllowedMediaFetchUrl("file:///etc/passwd", env), false);
});

test("allows the configured Medusa S3 base but not a prefix-confusion host", () => {
  const env = {
    S3_ENDPOINT: "https://s3.example.com",
    S3_BUCKET: "ecommerce-medusa",
  };

  assert.equal(
    isAllowedMediaFetchUrl(
      "https://s3.example.com/ecommerce-medusa/look.jpg",
      env
    ),
    true
  );
  assert.equal(
    isAllowedMediaFetchUrl(
      "https://s3.example.com/ecommerce-medusa-private/look.jpg",
      env
    ),
    false
  );
});

test("blocks private and metadata addresses unless explicitly enabled", () => {
  const env = {
    MEDUSA_MEDIA_FETCH_ALLOWED_ORIGINS:
      "http://127.0.0.1:9000,http://169.254.169.254,http://localhost:8000",
  };

  assert.equal(
    isAllowedMediaFetchUrl("http://169.254.169.254/latest/meta-data", env),
    false
  );
  assert.equal(
    isAllowedMediaFetchUrl("http://127.0.0.1:9000/bucket/a.jpg", env),
    false
  );
  assert.equal(
    isAllowedMediaFetchUrl("http://127.0.0.1:9000/bucket/a.jpg", {
      ...env,
      MEDUSA_MEDIA_FETCH_ALLOW_PRIVATE: "true",
    }),
    true
  );
});

test("reads response bytes only up to the configured limit", async () => {
  const response = new Response(Uint8Array.from([1, 2, 3]));

  assert.deepEqual(
    [...(await readResponseBytesWithLimit(response, 3))],
    [1, 2, 3]
  );
  await assert.rejects(
    () => readResponseBytesWithLimit(new Response(new Uint8Array(10)), 3),
    /too large/i
  );
});
