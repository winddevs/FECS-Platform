const assert = require("node:assert/strict");
const {
  pose,
  depthOf,
  activeIndex,
  visibleIndices,
  validAnchor,
} = require("../.test-build/depth.js");
for (const mobile of [false, true]) {
  const front = pose(0, 6, mobile, true);
  assert.equal(front.blur, 0);
  assert.equal(front.opacity, 1);
  const horizon = mobile ? 0.41 : 0.405;
  for (let d = 0; d < 4.5; d += 0.05) {
    const p = pose(d, 6, mobile, true);
    assert.ok(p.height <= front.height && p.foot <= front.foot);
    assert.ok(
      Math.abs(
        (p.foot - horizon) / p.height - (front.foot - horizon) / front.height
      ) < 1e-9
    );
    assert.ok(p.opacity >= 0 && p.opacity <= 1);
  }
  for (let n = 1; n <= 24; n++)
    for (let a = 0; a < n; a++) {
      const ids = visibleIndices(a, n, true, mobile);
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.includes(a));
      assert.ok(ids.length <= (mobile ? 4 : 6));
      assert.ok(ids.every((i) => i >= 0 && i < n));
    }
  for (let n = 3; n <= 24; n++) {
    assert.equal(pose(-1, n, mobile, true).opacity, 0);
    assert.equal(pose(n - 1, n, mobile, true).opacity, 0);
  }
}
assert.equal(activeIndex(-1, 6, true), 5);
assert.equal(activeIndex(12, 6, true), 0);
assert.equal(activeIndex(2, 2, true), 1);
assert.equal(depthOf(0, 5.9, 6, true).toFixed(1), "0.1");
assert.ok(
  validAnchor({ top: 0.05, footX: 0.5, footY: 0.95, subjectWidth: 0.4 })
);
assert.ok(
  !validAnchor({ top: 0.5, footX: 0.5, footY: 0.6, subjectWidth: 0.4 })
);
console.log(
  "PASS: perspective invariant, active index, wrap seam, bounded layer count, anchor validation"
);
