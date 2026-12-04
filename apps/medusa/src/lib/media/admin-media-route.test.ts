import assert from "node:assert/strict";
import { Readable, Writable } from "node:stream";
import { test } from "node:test";

import { GET } from "../../api/admin/media/[key]/route";

type FakeResponse = Writable & {
  headers: Record<string, string>;
  statusCode: number;
  jsonBody?: { message?: string };
  setHeader: (name: string, value: string) => void;
  status: (code: number) => FakeResponse;
  json: (body: { message?: string }) => FakeResponse;
};

const createResponse = (): FakeResponse => {
  const res = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  }) as FakeResponse;
  res.headers = {};
  res.statusCode = 200;
  res.setHeader = (name, value) => {
    res.headers[name.toLowerCase()] = value;
  };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.jsonBody = body;
    res.end(JSON.stringify(body));
    return res;
  };
  return res;
};

const createRequest = (
  key: string,
  getDownloadStream: (key: string) => Promise<Readable>
) =>
  ({
    params: { key },
    scope: {
      resolve: () => ({ getDownloadStream }),
    },
  }) as never;

const finished = async (res: FakeResponse) => {
  if (res.writableFinished) return;
  await new Promise((resolve) => res.on("finish", resolve));
};

test("rejects invalid media keys before touching storage", async () => {
  let called = false;
  const res = createResponse();

  await GET(
    createRequest("../secret.jpg", async () => {
      called = true;
      return Readable.from(["secret"]);
    }),
    res as never
  );
  await finished(res);

  assert.equal(called, false);
  assert.equal(res.statusCode, 400);
  assert.match(res.jsonBody?.message ?? "", /invalid media key/i);
});

test("streams the original with private cache headers", async () => {
  const res = createResponse();
  let requestedKey = "";

  await GET(
    createRequest("shirt-01J9.jpg", async (key) => {
      requestedKey = key;
      return Readable.from([Buffer.from("image-bytes")]);
    }),
    res as never
  );
  await finished(res);

  assert.equal(requestedKey, "shirt-01J9.jpg");
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["content-type"], "image/jpeg");
  assert.equal(res.headers["cache-control"], "private, max-age=3600");
  assert.equal(res.headers["x-content-type-options"], "nosniff");
});

test("returns 404 when the object does not exist", async () => {
  const res = createResponse();
  const missing = Object.assign(new Error("NoSuchKey"), {
    name: "NoSuchKey",
    $metadata: { httpStatusCode: 404 },
  });

  await GET(
    createRequest("missing-01J9.jpg", async () => {
      throw missing;
    }),
    res as never
  );
  await finished(res);

  assert.equal(res.statusCode, 404);
  assert.match(res.jsonBody?.message ?? "", /not found/i);
});
