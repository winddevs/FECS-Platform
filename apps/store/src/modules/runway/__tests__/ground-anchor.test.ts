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
    assert.ok(expected);
    assert.equal(expected.top, 0.1);
    assert.equal(expected.footY, 0.9);
    assert.equal(expected.footX, 0.495);
    assert.equal(expected.subjectWidth, 0.2);
    assert.equal(expected.footSpan, 0.2);

    const watermarked = image();
    // Simulate a faint, disconnected protection mark near the bottom-right.
    for (let y = 188; y < 199; y += 1) {
      for (let x = 90; x < 99; x += 1) {
        watermarked.data[(y * WIDTH + x) * CHANNELS + 3] = 56;
      }
    }
    assert.deepEqual(groundAnchorFromAlpha(watermarked), expected);
  });

  it("measures both feet, not just the lowest shoe tip", () => {
    const data = new Uint8ClampedArray(WIDTH * HEIGHT * CHANNELS);
    const fill = (x0: number, x1: number, y0: number, y1: number) => {
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          data[(y * WIDTH + x) * CHANNELS + 3] = 255;
        }
      }
    };
    fill(30, 70, 20, 170); // body
    fill(30, 42, 170, 180); // left foot, lowest row
    fill(58, 70, 170, 176); // right foot, a few pixels higher

    const anchor = groundAnchorFromAlpha({
      data,
      width: WIDTH,
      height: HEIGHT,
      channels: CHANNELS,
    });

    assert.ok(anchor);
    assert.ok(anchor.footSpan && anchor.footSpan > 0.35);
    // The supporting foot is on the left, but the pair is centred at 0.5.
    assert.ok(anchor.footX < 0.4);
    assert.ok(Math.abs(anchor.footX + (anchor.footOffset ?? 0) - 0.5) < 0.02);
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
