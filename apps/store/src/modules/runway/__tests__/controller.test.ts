import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { RunwayController } from "../motion/controller";

describe("RunwayController", () => {
  it("moves one look in each direction", () => {
    const controller = new RunwayController({ count: 6, loop: true });
    assert.equal(controller.activeIndex(), 0);
    controller.next();
    assert.equal(controller.target, 1);
    controller.previous();
    assert.equal(controller.target, 0);
  });

  it("takes the shortest path when a look is selected", () => {
    const controller = new RunwayController({ count: 6, loop: true });
    controller.jumpTo(5);
    assert.equal(controller.target, -1);
  });

  it("clamps finite carousels instead of wrapping", () => {
    const controller = new RunwayController({ count: 3, loop: false });
    controller.jumpTo(99);
    assert.equal(controller.target, 2);
    controller.previous();
    controller.previous();
    controller.previous();
    assert.equal(controller.target, 0);
  });

  it("settles, snaps and normalizes a looping position", () => {
    const controller = new RunwayController({ count: 3, loop: true });
    controller.jumpTo(0);
    controller.target = -3;
    let settled = false;
    for (let frame = 0; frame < 240; frame += 1) {
      settled = controller.step(16);
      if (settled) break;
    }
    assert.equal(settled, true);
    assert.equal(controller.activeIndex(), 0);
    assert.ok(Math.abs(controller.position) < 3);
  });

  it("supports immediate reduced-motion updates", () => {
    const controller = new RunwayController({ count: 4, loop: true });
    controller.jumpTo(2, true);
    assert.equal(controller.position, 2);
    assert.equal(controller.target, 2);
    assert.equal(controller.activeIndex(), 2);
  });

  it("handles an empty lookbook without producing invalid math", () => {
    const controller = new RunwayController({ count: 0, loop: true });
    controller.next();
    assert.equal(controller.step(16), true);
    assert.equal(controller.activeIndex(), 0);
  });
});
