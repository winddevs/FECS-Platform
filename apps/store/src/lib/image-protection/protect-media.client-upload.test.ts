import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

const listen = async (server: Server): Promise<number> => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
};

const manifest = (status: string) => ({
  status,
  watermark_id: null,
  output: {
    width: 100,
    height: 120,
    format: "png",
    mime_type: "image/png",
    bytes: 3,
  },
  provenance: { mode: "disabled" },
});

test("client uploads keep clean original and size files in private storage", async () => {
  const objects = new Set<string>();
  const writes: string[] = [];
  const s3 = createServer((req, res) => {
    const key = req.url?.split("?")[0] ?? "";
    if (req.method === "HEAD") {
      res.writeHead(objects.has(key) ? 200 : 404);
      res.end();
      return;
    }
    if (req.method === "PUT") {
      objects.add(key);
      writes.push(key);
    }
    res.writeHead(200, { ETag: '"test"' });
    res.end();
  });
  const engine = createServer((_req, res) => {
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
  process.env.S3_ENDPOINT = `http://127.0.0.1:${s3Port}`;
  process.env.S3_BUCKET = "test-bucket";
  process.env.S3_REGION = "auto";
  process.env.S3_ACCESS_KEY_ID = "test";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret";

  try {
    const modulePath = "./protect-media";
    const { protectMediaBeforeChange } = await import(modulePath);
    await protectMediaBeforeChange({
      data: {
        filename: "client.jpg",
        mimeType: "image/jpeg",
        prefix: "cms/originals",
        sizes: {
          thumbnail: {
            filename: "client-thumbnail.jpg",
            mimeType: "image/jpeg",
          },
        },
      },
      req: {
        file: {
          data: Buffer.from("clean-original"),
          mimetype: "image/jpeg",
          clientUploadContext: { prefix: "cms/originals" },
        },
        payloadUploadSizes: {
          thumbnail: Buffer.from("clean-thumbnail"),
        },
      },
    } as never);

    assert.deepEqual(
      writes.sort(),
      [
        "/test-bucket/cms/media/client-thumbnail.jpg",
        "/test-bucket/cms/media/client.jpg",
        "/test-bucket/cms/originals/client-thumbnail.jpg",
        "/test-bucket/cms/originals/client.jpg",
      ].sort()
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      engine.close((error) => (error ? reject(error) : resolve()))
    );
    await new Promise<void>((resolve, reject) =>
      s3.close((error) => (error ? reject(error) : resolve()))
    );
  }
});
