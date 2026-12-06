import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_PRODUCT_IMAGE_MIN_WIDTH,
  productImageMinWidth,
  productImageQualityWarning,
  readImageDimensions,
} from "./image-quality";

const png = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(data, 0);
  data.writeUInt32BE(13, 8);
  data.write("IHDR", 12, "ascii");
  data.writeUInt32BE(width, 16);
  data.writeUInt32BE(height, 20);
  return data;
};

const jpeg = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(24);
  data[0] = 0xff;
  data[1] = 0xd8;
  data[2] = 0xff;
  data[3] = 0xc0;
  data.writeUInt16BE(17, 4);
  data[6] = 8;
  data.writeUInt16BE(height, 7);
  data.writeUInt16BE(width, 9);
  data[11] = 3;
  return data;
};

const webpVp8x = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(30);
  data.write("RIFF", 0, "ascii");
  data.writeUInt32LE(22, 4);
  data.write("WEBP", 8, "ascii");
  data.write("VP8X", 12, "ascii");
  data.writeUInt32LE(10, 16);
  data.writeUIntLE(width - 1, 24, 3);
  data.writeUIntLE(height - 1, 27, 3);
  return data;
};

test("reads PNG, JPEG and WebP dimensions without external dependencies", () => {
  assert.deepEqual(readImageDimensions(png(1536, 2048)), {
    width: 1536,
    height: 2048,
  });
  assert.deepEqual(readImageDimensions(jpeg(960, 1280)), {
    width: 960,
    height: 1280,
  });
  assert.deepEqual(readImageDimensions(webpVp8x(1536, 2048)), {
    width: 1536,
    height: 2048,
  });
  assert.equal(readImageDimensions(Buffer.from("not an image")), null);
});

test("warns below the high-resolution threshold and accepts large images", () => {
  const warning = productImageQualityWarning({
    filename: "bb-18.jpg",
    width: 960,
    height: 1280,
  });

  assert.match(warning ?? "", /bb-18\.jpg/);
  assert.match(warning ?? "", /960/);
  assert.match(warning ?? "", /1536/);
  assert.equal(
    productImageQualityWarning({
      filename: "look.jpg",
      width: DEFAULT_PRODUCT_IMAGE_MIN_WIDTH,
      height: 2048,
    }),
    null
  );
});

test("allows overriding the minimum width with a sane fallback", () => {
  assert.equal(productImageMinWidth("1200"), 1200);
  assert.equal(
    productImageMinWidth("invalid"),
    DEFAULT_PRODUCT_IMAGE_MIN_WIDTH
  );
  assert.equal(
    productImageMinWidth(undefined),
    DEFAULT_PRODUCT_IMAGE_MIN_WIDTH
  );
});
