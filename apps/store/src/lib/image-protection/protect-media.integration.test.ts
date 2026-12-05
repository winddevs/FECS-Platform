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

const manifest = (status: string) => ({
  status,
  watermark_id: status === "visible_only" ? null : "bb_0123456789abcdef",
  output: {
    width: 120,
    height: 160,
    format: "png",
    mime_type: "image/png",
    bytes: 3,
  },
  provenance:
    status === "visible_only" ? { mode: "disabled" } : { wm_shape: 128 },
});

test("stores protected derivatives under the private prefix and keeps visible-only state honest", async () => {
  const objects: Array<{ method: string; key: string }> = [];
  const engineCalls: string[] = [];
  const s3 = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => {
      objects.push({ method: req.method ?? "", key: req.url ?? "" });
      res.writeHead(200, { ETag: '"test-etag"' });
      res.end();
    });
  });
  const engine = createServer((req, res) => {
    engineCalls.push(req.url ?? "");
    res.writeHead(200, {
      "content-type": "image/png",
      "x-bibae-manifest": Buffer.from(
        JSON.stringify(manifest("visible_only"))
      ).toString("base64url"),
    });
    res.end(Buffer.from([1, 2, 3]));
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

  try {
    const modulePath = "./protect-media";
    const { protectMediaBeforeChange } = await import(modulePath);
    const result = await protectMediaBeforeChange({
      data: {
        filename: "look.jpg",
        mimeType: "image/jpeg",
        watermarkProfile: "ecommerce",
        visibleWatermarkMode: "auto",
        sizes: {
          thumbnail: {
            filename: "look-thumbnail.jpg",
            mimeType: "image/jpeg",
          },
        },
      },
      req: {
        file: { data: Buffer.from("original"), mimetype: "image/jpeg" },
        payloadUploadSizes: {
          thumbnail: Buffer.from("thumbnail"),
        },
      },
    } as never);

    assert.equal(result.prefix, "cms/originals");
    assert.equal(result.protectionStatus, "visible_only");
    assert.equal(result.watermarkId, null);
    assert.deepEqual(
      (result.sizes as { thumbnail: { width: number } }).thumbnail.width,
      120
    );
    assert.equal(engineCalls.length, 2);
    assert.deepEqual(
      objects
        .filter((object) => object.method === "PUT")
        .map((object) => `${object.method} ${object.key.split("?")[0]}`)
        .sort(),
      [
        "PUT /test-bucket/cms/media/look-thumbnail.jpg",
        "PUT /test-bucket/cms/media/look.jpg",
      ]
    );
  } finally {
    await close(engine);
    await close(s3);
  }
});
