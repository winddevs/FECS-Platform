import assert from "node:assert/strict";
import { Readable, Writable } from "node:stream";
import { test } from "node:test";

import { GET } from "./[key]/route";

type FakeResponse = Writable & {
  headers: Record<string, string>;
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
};

const response = (): FakeResponse => {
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
    return { json: () => undefined };
  };
  return res;
};

const request = (key: string) =>
  ({
    params: { key },
    scope: {
      resolve: () => ({
        getDownloadStream: async () => Readable.from(["<svg></svg>"]),
      }),
    },
  }) as never;

test("serves SVG originals as sandboxed attachments", async () => {
  const res = response();
  await GET(request("vector.svg"), res as never);
  await new Promise((resolve) => res.on("finish", resolve));

  assert.equal(res.headers["content-type"], "application/octet-stream");
  assert.match(res.headers["content-disposition"], /^attachment;/);
  assert.match(res.headers["content-security-policy"], /sandbox/);
  assert.equal(res.headers["x-content-type-options"], "nosniff");
});

test("keeps raster originals inline for the admin UI", async () => {
  const res = response();
  await GET(request("look.jpg"), res as never);
  await new Promise((resolve) => res.on("finish", resolve));

  assert.equal(res.headers["content-type"], "image/jpeg");
  assert.match(res.headers["content-disposition"], /^inline;/);
  assert.equal(res.headers["content-security-policy"], undefined);
});
