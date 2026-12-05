import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";

const listen = async (server: Server): Promise<number> => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
};

test("deleting media removes public derivatives even after the feature flag is disabled", async () => {
  const requests: string[] = [];
  const s3 = createServer((req, res) => {
    requests.push(`${req.method} ${req.url?.split("?")[0]}`);
    res.writeHead(204);
    res.end();
  });
  await new Promise<void>((resolve) => s3.listen(0, "127.0.0.1", resolve));
  const port = (s3.address() as AddressInfo).port;

  delete process.env.IMAGE_PROTECTION_URL;
  process.env.S3_ENDPOINT = `http://127.0.0.1:${port}`;
  process.env.S3_BUCKET = "test-bucket";
  process.env.S3_REGION = "auto";
  process.env.S3_ACCESS_KEY_ID = "test";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret";

  try {
    const modulePath = "./protect-media";
    const { deleteProtectedMedia } = await import(modulePath);
    await deleteProtectedMedia({
      doc: {
        filename: "look.jpg",
        sizes: {
          thumbnail: { filename: "look-thumbnail.jpg" },
        },
      },
    } as never);

    assert.deepEqual(requests.sort(), [
      "DELETE /test-bucket/cms/media/look-thumbnail.jpg",
      "DELETE /test-bucket/cms/media/look.jpg",
    ]);
  } finally {
    await new Promise<void>((resolve, reject) =>
      s3.close((error) => (error ? reject(error) : resolve()))
    );
  }
});
