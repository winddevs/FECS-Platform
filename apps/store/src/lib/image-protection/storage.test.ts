import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

const listen = async (server: Server): Promise<number> => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
};

test("writes public derivatives and private originals to separate buckets", async () => {
  const writes: string[] = [];
  const s3 = createServer((req, res) => {
    if (req.method === "HEAD") {
      res.writeHead(404);
      res.end();
      return;
    }
    if (req.method === "PUT") {
      writes.push(req.url?.split("?")[0] ?? "");
    }
    res.writeHead(200, { ETag: '"test"' });
    res.end();
  });
  const port = await listen(s3);

  process.env.IMAGE_PROTECTION_URL = "http://127.0.0.1:8090";
  process.env.S3_ENDPOINT = `http://127.0.0.1:${port}`;
  process.env.S3_BUCKET = "public-bucket";
  process.env.S3_ORIGINALS_BUCKET = "private-bucket";
  process.env.S3_REGION = "auto";
  process.env.S3_ACCESS_KEY_ID = "test";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret";

  try {
    const modulePath = "./storage";
    const { putOriginalObject, putOriginalObjectIfAbsent, putPublicObject } =
      await import(modulePath);
    await putPublicObject("look.jpg", Buffer.from("public"), "image/jpeg");
    await putOriginalObject("look.jpg", Buffer.from("original"), "image/jpeg");
    await putOriginalObjectIfAbsent(
      "new.jpg",
      Buffer.from("new"),
      "image/jpeg"
    );

    assert.deepEqual(writes.sort(), [
      "/private-bucket/cms/originals/look.jpg",
      "/private-bucket/cms/originals/new.jpg",
      "/public-bucket/cms/media/look.jpg",
    ]);
  } finally {
    await new Promise<void>((resolve, reject) =>
      s3.close((error) => (error ? reject(error) : resolve()))
    );
  }
});
