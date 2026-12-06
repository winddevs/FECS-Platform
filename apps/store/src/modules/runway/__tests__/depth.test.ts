import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  activeIndexFor,
  depthAt,
  effectiveLoop,
  getLookPlacement,
  mod,
  smoothPosition,
} from "../motion/depth";

describe("runway depth math", () => {
  it("wraps modulo for negative and overflowing values", () => {
    assert.equal(mod(-1, 6), 5);
    assert.equal(mod(7, 6), 1);
    assert.equal(mod(0, 0), 0);
  });

  it("only enables infinite looping for three or more looks", () => {
    assert.equal(effectiveLoop(1, true), false);
    assert.equal(effectiveLoop(2, true), false);
    assert.equal(effectiveLoop(3, true), true);
    assert.equal(effectiveLoop(6, false), false);
  });

  it("derives the active index across the wrap seam", () => {
    assert.equal(activeIndexFor(5.6, 6, true), 0);
    assert.equal(activeIndexFor(-0.4, 6, true), 0);
    assert.equal(activeIndexFor(1.49, 3, true), 1);
    assert.equal(activeIndexFor(99, 6, false), 5);
  });

  it("interpolates between the prototype depth stops", () => {
    assert.deepEqual(depthAt(0), {
      x: 0.744,
      foot: 0.89,
      height: 0.832,
      blur: 0,
      alpha: 1,
    });
    const halfway = depthAt(0.5);
    assert.equal(halfway.x, 0.62);
    assert.equal(halfway.height, 0.703);
    assert.equal(halfway.blur, 0.75);
  });

  it("uses the prototype asymmetric depth with six looks", () => {
    // index.html: d = wrap(i - position + 1, N) - 1
    assert.equal(getLookPlacement(0, 5, 6, true).depth, -1);
    assert.equal(getLookPlacement(0, 4, 6, true).depth, 4);
    assert.equal(getLookPlacement(0, 3, 6, true).depth, 3);
    assert.equal(getLookPlacement(1, 0, 6, true).depth, -1);
    assert.equal(getLookPlacement(0, 0, 6, true).depth, 0);
  });

  it("fades exiting looks so three-look loops never show a teleport", () => {
    const atSeam = getLookPlacement(0.5, 2, 3, true);
    assert.equal(atSeam.alpha, 0);
    const adjacent = getLookPlacement(0, 2, 3, true);
    assert.ok(adjacent.alpha > 0);
  });

  it("caps frame delta and snaps close to the target", () => {
    assert.ok(smoothPosition(0, 1, 1000) < 1);
    assert.equal(smoothPosition(0.9995, 1, 16), 1);
    assert.equal(smoothPosition(0, 1, 0), 0);
  });
});
