import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildRailLayout,
  isRailCardVisible,
  railOffset,
  railTop,
  railWindow,
} from "../rail-strip";

const looksWith = (counts: number[]) =>
  counts.map((count, lookIndex) => ({
    key: `look-${lookIndex}`,
    products: Array.from({ length: count }, (_, productIndex) => ({
      id: `p${lookIndex}-${productIndex}`,
    })),
  }));

describe("rail strip layout", () => {
  it("puts every product of every look on one strip", () => {
    const layout = buildRailLayout(looksWith([2, 3, 1]));
    assert.deepEqual(layout.starts, [0, 2, 5]);
    assert.equal(layout.entries.length, 6);
    assert.deepEqual(
      layout.entries.map((entry) => entry.lookIndex),
      [0, 0, 1, 1, 1, 2]
    );
    assert.deepEqual(
      layout.entries.map((entry) => entry.index),
      [0, 1, 2, 3, 4, 5]
    );
  });

  it("keeps a slot for an editorial look so the strip never skips it", () => {
    const layout = buildRailLayout(looksWith([2, 0, 2]));
    assert.deepEqual(layout.starts, [0, 2, 3]);
    assert.equal(layout.entries[2]?.product, null);
    assert.equal(layout.entries[2]?.lookIndex, 1);
  });

  it("uses unique keys even when a product repeats across looks", () => {
    const repeated = looksWith([1, 1]);
    repeated[1]?.products.splice(0, 1, { id: "p0-0" });
    const keys = buildRailLayout(repeated).entries.map((entry) => entry.key);
    assert.equal(new Set(keys).size, keys.length);
  });
});

describe("rail strip position", () => {
  const layout = buildRailLayout(looksWith([2, 2, 2, 2, 2, 2]));
  const total = layout.entries.length;

  it("starts a look at its first product when settled", () => {
    for (let look = 0; look < 6; look += 1) {
      assert.equal(railTop(look, layout.starts, total, true), look * 2);
    }
  });

  it("slides two cards per look like the reference", () => {
    assert.equal(railTop(0.5, layout.starts, total, true), 1);
    assert.equal(railTop(2.25, layout.starts, total, true), 4.5);
  });

  it("slides across the wrap seam without jumping", () => {
    assert.equal(railTop(5.5, layout.starts, total, true), 11);
    assert.equal(railTop(-0.5, layout.starts, total, true), 11);
    // A whole turn lands back on the first look; the strip wraps modulo total.
    assert.equal(railTop(6, layout.starts, total, true), 0);
    assert.equal(railTop(-6, layout.starts, total, true), 0);
  });

  it("follows looks with different product counts", () => {
    const uneven = buildRailLayout(looksWith([1, 4, 2]));
    assert.deepEqual(uneven.starts, [0, 1, 5]);
    assert.equal(railTop(1, uneven.starts, 7, true), 1);
    assert.equal(railTop(1.5, uneven.starts, 7, true), 3);
    assert.equal(railTop(2.5, uneven.starts, 7, true), 6);
  });

  it("clamps a finite runway at both ends", () => {
    const finite = buildRailLayout(looksWith([2, 2]));
    assert.equal(railTop(-3, finite.starts, 4, false), 0);
    assert.equal(railTop(0.5, finite.starts, 4, false), 1);
    assert.equal(railTop(9, finite.starts, 4, false), 2);
  });

  it("returns zero for an empty runway", () => {
    assert.equal(railTop(3, [], 0, true), 0);
  });
});

describe("rail card offsets", () => {
  it("places cards in order below the top card", () => {
    assert.equal(railOffset(4, 4, 12, true), 0);
    assert.equal(railOffset(5, 4, 12, true), 1);
    assert.equal(railOffset(6, 4, 12, true), 2);
  });

  it("wraps the strip so the third slot is always filled", () => {
    assert.equal(railOffset(0, 10, 12, true), 2);
    assert.equal(railOffset(11, 10, 12, true), 1);
    assert.equal(railOffset(9, 10, 12, true), -1);
  });

  it("does not wrap a finite runway", () => {
    assert.equal(railOffset(0, 2, 4, false), -2);
    assert.equal(railOffset(3, 2, 4, false), 1);
  });

  it("treats a card as visible while any part is inside the rail", () => {
    assert.equal(isRailCardVisible(-1, 3), false);
    assert.equal(isRailCardVisible(-0.5, 3), true);
    assert.equal(isRailCardVisible(0, 3), true);
    assert.equal(isRailCardVisible(2.9, 3), true);
    assert.equal(isRailCardVisible(3, 3), false);
    assert.equal(isRailCardVisible(2, 2.44), true);
    assert.equal(isRailCardVisible(2.5, 2.44), false);
  });
});

describe("rail render window", () => {
  const cases: { name: string; counts: number[]; loop: boolean }[] = [
    { name: "two per look, looping", counts: [2, 2, 2, 2, 2, 2], loop: true },
    { name: "uneven, looping", counts: [1, 4, 0, 6, 2, 3, 1], loop: true },
    { name: "uneven, finite", counts: [3, 0, 2, 5], loop: false },
    { name: "one look", counts: [2], loop: false },
    {
      name: "many looks",
      counts: Array.from({ length: 24 }, () => 3),
      loop: true,
    },
  ];
  const slots = 6;

  for (const { name, counts, loop } of cases) {
    it(`contains every visible card for ${name}`, () => {
      const layout = buildRailLayout(looksWith(counts));
      const total = layout.entries.length;
      const looks = counts.length;
      for (let step = 0; step <= looks * 20; step += 1) {
        const position = (step / 20) * (loop ? 1 : (looks - 1) / looks);
        const active = loop
          ? ((Math.round(position) % looks) + looks) % looks
          : Math.min(looks - 1, Math.max(0, Math.round(position)));
        const rendered = new Set(
          railWindow(active, layout.starts, total, loop, slots)
        );
        const top = railTop(position, layout.starts, total, loop);
        for (const entry of layout.entries) {
          const offset = railOffset(entry.index, top, total, loop);
          if (isRailCardVisible(offset, slots)) {
            assert.ok(
              rendered.has(entry.index),
              `entry ${entry.index} at position ${position}`
            );
          }
        }
      }
    });
  }

  it("stays bounded and unique on a long runway", () => {
    const layout = buildRailLayout(
      looksWith(Array.from({ length: 24 }, () => 6))
    );
    const window = railWindow(
      10,
      layout.starts,
      layout.entries.length,
      true,
      6
    );
    assert.equal(new Set(window).size, window.length);
    assert.ok(window.length <= 3 * 6 + 6 + 1);
  });
});
