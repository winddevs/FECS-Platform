import assert from "node:assert/strict";
import { test } from "node:test";

test("refuses to store R2 originals without a private originals bucket", async () => {
  process.env.IMAGE_PROTECTION_URL = "http://127.0.0.1:8090";
  process.env.S3_ENDPOINT = "https://account.r2.cloudflarestorage.com";
  process.env.S3_BUCKET = "public-bucket";
  delete process.env.S3_ORIGINALS_BUCKET;
  process.env.S3_REGION = "auto";
  process.env.S3_ACCESS_KEY_ID = "test";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret";

  const modulePath = "./storage";
  const { putOriginalObject, requiresSeparateOriginalBucket } = await import(
    modulePath
  );
  assert.equal(requiresSeparateOriginalBucket(), true);
  await assert.rejects(
    () => putOriginalObject("look.jpg", Buffer.from("original"), "image/jpeg"),
    /S3_ORIGINALS_BUCKET/
  );
});
