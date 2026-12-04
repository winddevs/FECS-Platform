import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveCoreAccess, SELF_GUARDED_SEGMENTS } from "./core-admin-policy";

test("the private media route is guarded by its own admin middleware", () => {
  assert.equal(SELF_GUARDED_SEGMENTS.has("media"), true);
  assert.deepEqual(resolveCoreAccess("GET", ["media", "shirt.jpg"], "usr_1"), {
    kind: "skip",
  });
});
