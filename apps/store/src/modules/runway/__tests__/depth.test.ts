import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  activeIndexFor,
  depthAt,
  depthOf,
  effectiveLoop,
  getLookPlacement,
  mod,
  pose,
  smoothPosition,
  validAnchor,
  visibleIndices,
} from "../motion/depth";

describe("runway grounded depth math", () => {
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

  it("keeps the active model sharp and places its feet on the floor", () => {
    const active = depthAt(0);
    assert.deepEqual(active, {
      x: 0.74,
      foot: 0.9,
      height: 0.79,
      blur: 0,
      alpha: 1,
    });
    assert.equal(getLookPlacement(0, 0, 6, true).foot, active.foot);
  });

  it("uses one vanishing point for height, foot and lateral position", () => {
    for (const mobile of [false, true]) {
      const foreground = pose(0, 6, mobile, true);
      const horizon = mobile ? 0.41 : 0.405;
      const floorSlope = (foreground.foot - horizon) / foreground.height;
      for (let depth = 0; depth <= 4.5; depth += 0.05) {
        const current = pose(depth, 6, mobile, true);
        assert.ok(current.height <= foreground.height);
        assert.ok(current.foot <= foreground.foot);
        assert.ok(current.blur <= 5);
        assert.ok(current.opacity >= 0 && current.opacity <= 1);
        assert.ok(
          Math.abs((current.foot - horizon) / current.height - floorSlope) <
            1e-9
        );
      }
    }
  });

  it("fades the exiting and far-wrap models instead of showing a teleport", () => {
    for (let count = 3; count <= 24; count += 1) {
      for (const mobile of [false, true]) {
        assert.equal(pose(-1, count, mobile, true).opacity, 0);
        assert.equal(pose(count - 1, count, mobile, true).opacity, 0);
      }
    }
    assert.equal(depthOf(0, 5.9, 6, true).toFixed(1), "0.1");
  });

  it("keeps the visible layer set bounded, unique and inclusive", () => {
    for (const mobile of [false, true]) {
      for (let count = 1; count <= 24; count += 1) {
        for (let active = 0; active < count; active += 1) {
          const indexes = visibleIndices(active, count, true, mobile);
          assert.equal(new Set(indexes).size, indexes.length);
          assert.ok(indexes.includes(active));
          assert.ok(indexes.length <= (mobile ? 4 : 5));
          assert.ok(indexes.every((index) => index >= 0 && index < count));
          const rendered = indexes.filter(
            (index) =>
              pose(depthOf(index, active, count, true), count, mobile, true)
                .opacity > 0.001
          ).length;
          assert.ok(rendered <= (mobile ? 3 : 4));
        }
      }
    }
  });

  it("validates the public ground geometry before using it", () => {
    assert.equal(
      validAnchor({ top: 0.05, footX: 0.5, footY: 0.95, subjectWidth: 0.4 }),
      true
    );
    assert.equal(
      validAnchor({ top: 0.5, footX: 0.5, footY: 0.6, subjectWidth: 0.4 }),
      false
    );
    assert.equal(
      validAnchor({ top: 0.1, footX: 1.2, footY: 0.95, subjectWidth: 0.4 }),
      false
    );
  });

  it("caps frame delta and snaps close to the target", () => {
    assert.ok(smoothPosition(0, 1, 1000) < 1);
    assert.equal(smoothPosition(0.9995, 1, 16), 1);
    assert.equal(smoothPosition(0, 1, 0), 0);
  });
});
