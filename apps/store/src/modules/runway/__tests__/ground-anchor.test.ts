import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { groundAnchorFromAlpha } from "../ground-anchor-core";

const WIDTH = 100;
const HEIGHT = 200;
const CHANNELS = 4;

const image = () => {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * CHANNELS);
  for (let y = 20; y < 180; y += 1) {
    for (let x = 40; x < 60; x += 1) {
      data[(y * WIDTH + x) * CHANNELS + 3] = 255;
    }
  }
  return { data, width: WIDTH, height: HEIGHT, channels: CHANNELS };
};

describe("ground anchor silhouette measurement", () => {
  it("uses the dominant silhouette instead of disconnected watermark pixels", () => {
    const clean = image();
    const expected = groundAnchorFromAlpha(clean);
    assert.deepEqual(expected, {
      top: 0.1,
      footY: 0.9,
      footX: 0.495,
      subjectWidth: 0.2,
    });

    const watermarked = image();
    // Simulate small, disconnected protection marks near the bottom-right.
    for (let y = 188; y < 199; y += 1) {
      for (let x = 90; x < 99; x += 1) {
        watermarked.data[(y * WIDTH + x) * CHANNELS + 3] = 255;
      }
    }
    assert.deepEqual(groundAnchorFromAlpha(watermarked), expected);
  });

  it("does not treat a fully opaque studio rectangle as a cutout", () => {
    const data = new Uint8ClampedArray(WIDTH * HEIGHT * CHANNELS);
    for (let index = 0; index < WIDTH * HEIGHT; index += 1) {
      data[index * CHANNELS + 3] = 255;
    }
    assert.equal(
      groundAnchorFromAlpha({
        data,
        width: WIDTH,
        height: HEIGHT,
        channels: 4,
      }),
      null
    );
  });
});
