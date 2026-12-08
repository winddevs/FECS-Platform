import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  activeIndexFor,
  depthAt,
  depthOf,
  effectiveLoop,
  getLookPlacement,
  lookShift,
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
  it("keeps the active model sharp at the reference foreground pose", () => {
    const active = depthAt(0);
    assert.deepEqual(active, {
      x: 0.744,
      foot: 0.89,
      height: 0.832,
      blur: 0,
      alpha: 1,
    });
    assert.equal(getLookPlacement(0, 0, 6, true).foot, active.foot);
  });
  it("matches the reference depth stops at every whole depth", () => {
    const expected = [
      { depth: 1, x: 0.496, foot: 0.777, height: 0.574, blur: 1.5, alpha: 1 },
      { depth: 2, x: 0.346, foot: 0.704, height: 0.436, blur: 4, alpha: 1 },
      { depth: 3, x: 0.235, foot: 0.651, height: 0.334, blur: 8, alpha: 0.86 },
      { depth: 4, x: 0.15, foot: 0.616, height: 0.258, blur: 12, alpha: 0.5 },
    ];
    for (const { depth, ...stop } of expected) {
      const current = depthAt(depth);
      assert.ok(Math.abs(current.x - stop.x) < 1e-9, `x at depth ${depth}`);
      assert.ok(Math.abs(current.foot - stop.foot) < 1e-9);
      assert.ok(Math.abs(current.height - stop.height) < 1e-9);
      assert.ok(Math.abs(current.blur - stop.blur) < 1e-9);
      assert.ok(Math.abs(current.alpha - stop.alpha) < 1e-9);
    }
  });
  it("interpolates linearly between stops", () => {
    const half = depthAt(0.5);
    assert.ok(Math.abs(half.x - (0.744 + 0.496) / 2) < 1e-9);
    assert.ok(Math.abs(half.height - (0.832 + 0.574) / 2) < 1e-9);
    assert.ok(Math.abs(half.blur - 0.75) < 1e-9);
  });
  it("recedes monotonically toward the vanishing point", () => {
    let previous = depthAt(0);
    for (let depth = 0.05; depth <= 5; depth += 0.05) {
      const current = depthAt(depth);
      assert.ok(current.height <= previous.height + 1e-9);
      assert.ok(current.foot <= previous.foot + 1e-9);
      assert.ok(current.x <= previous.x + 1e-9);
      assert.ok(current.blur >= previous.blur - 1e-9);
      assert.ok(current.alpha >= 0 && current.alpha <= 1);
      previous = current;
    }
  });
  it("fades the exiting and far-wrap models instead of showing a teleport", () => {
    for (let count = 3; count <= 24; count += 1) {
      assert.equal(pose(-1, count, true).opacity, 0);
      assert.equal(pose(count - 1, count, true).opacity, 0);
    }
    assert.equal(depthOf(0, 5.9, 6, true).toFixed(1), "0.1");
  });
  it("hides looks that already passed a finite runway", () => {
    assert.equal(pose(-2, 2, false).opacity, 0);
    assert.equal(pose(-1, 2, false).opacity, 0);
    assert.equal(pose(1, 2, false).opacity, 1);
  });
  it("keeps the visible layer set bounded, unique and inclusive", () => {
    for (let count = 1; count <= 24; count += 1) {
      for (let active = 0; active < count; active += 1) {
        const indexes = visibleIndices(active, count, true);
        assert.equal(new Set(indexes).size, indexes.length);
        assert.ok(indexes.includes(active));
        assert.ok(indexes.length <= 7);
        assert.ok(indexes.every((index) => index >= 0 && index < count));
      }
    }
  });
  it("limits the first paint to the nearest layers", () => {
    const first = visibleIndices(0, 6, true, 2);
    assert.deepEqual(first, [5, 0, 1, 2]);
    assert.deepEqual(visibleIndices(0, 6, false, 2), [0, 1, 2]);
    for (let count = 1; count <= 24; count += 1) {
      const nearest = visibleIndices(3 % count, count, true, 2);
      assert.ok(nearest.length <= 4);
      assert.ok(nearest.includes(3 % count));
    }
  });
  it("renders every look the stops can still show", () => {
    for (let count = 1; count <= 24; count += 1) {
      for (let active = 0; active < count; active += 1) {
        const rendered = new Set(visibleIndices(active, count, true));
        for (let step = -10; step <= 10; step += 1) {
          const position = active + step / 20;
          for (let index = 0; index < count; index += 1) {
            const placement = getLookPlacement(position, index, count, true);
            if (placement.visible) assert.ok(rendered.has(index));
          }
        }
      }
    }
  });
  it("reports the rolling number offset for the look label", () => {
    assert.equal(lookShift(0, 6, true), 0);
    assert.equal(lookShift(2.5, 6, true), 2.5);
    assert.equal(lookShift(-0.5, 6, true), 5.5);
    assert.equal(lookShift(6.25, 6, true), 0.25);
    assert.equal(lookShift(-3, 4, false), 0);
    assert.equal(lookShift(99, 4, false), 3);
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
