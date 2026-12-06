import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

const listen = async (server: Server): Promise<number> => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
};

const close = async (server: Server): Promise<void> => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
};

test("marks an uploaded low-resolution product image for review", async () => {
  const s3 = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { ETag: '"test-etag"' });
      res.end();
    });
  });
  const engine = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, {
        "content-type": "image/png",
        "x-bibae-manifest": Buffer.from(
          JSON.stringify({
            status: "protected",
            watermark_id: "bb_0123456789abcdef",
            source: {
              filename: "bb-18.jpg",
              width: 960,
              height: 1280,
            },
            output: {
              width: 960,
              height: 1280,
              format: "png",
              mime_type: "image/png",
              bytes: 3,
            },
            provenance: { wm_shape: 128 },
          })
        ).toString("base64url"),
      });
      res.end(Buffer.from([1, 2, 3]));
    });
  });
  const s3Port = await listen(s3);
  const enginePort = await listen(engine);
  process.env.IMAGE_PROTECTION_URL = `http://127.0.0.1:${enginePort}`;
  delete process.env.IMAGE_PROTECTION_API_KEY;
  process.env.IMAGE_PROTECTION_ALLOW_UNPROTECTED = "false";
  process.env.S3_ENDPOINT = `http://127.0.0.1:${s3Port}`;
  process.env.S3_BUCKET = "test-bucket";
  process.env.S3_REGION = "auto";
  process.env.S3_ACCESS_KEY_ID = "test";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret";
  delete process.env.PRODUCT_IMAGE_MIN_WIDTH;

  try {
    const { protectMediaBeforeChange } = await import("./protect-media");
    const result = await protectMediaBeforeChange({
      data: {
        filename: "bb-18.jpg",
        mimeType: "image/jpeg",
        watermarkProfile: "ecommerce",
        visibleWatermarkMode: "auto",
        sizes: {},
      },
      req: {
        file: { data: Buffer.from("original"), mimetype: "image/jpeg" },
        payloadUploadSizes: {},
      },
    } as never);

    assert.equal(result.protectionStatus, "manual_review");
    assert.equal(result.watermarkId, "bb_0123456789abcdef");
    assert.match(String(result.protectionError), /960/);
    assert.match(String(result.protectionError), /1536/);
  } finally {
    await close(engine);
    await close(s3);
  }
});
