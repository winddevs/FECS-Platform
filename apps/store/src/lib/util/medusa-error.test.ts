import assert from "node:assert/strict";
import { test } from "node:test";

import { AppError, getErrorCode } from "./medusa-error";

test("uses the code carried by an AppError", () => {
  assert.equal(
    getErrorCode(new AppError("No cart", "cartNotFound")),
    "cartNotFound"
  );
});

test("maps an HTTP status to a code", () => {
  assert.equal(getErrorCode({ status: 404 }), "notFound");
  assert.equal(getErrorCode({ status: 422 }), "validation");
  assert.equal(getErrorCode({ status: 503 }), "server");
});

test("falls back to generic for unknown values", () => {
  assert.equal(getErrorCode(new Error("boom")), "generic");
  assert.equal(getErrorCode("boom"), "generic");
  assert.equal(getErrorCode(null), "generic");
  assert.equal(getErrorCode({ code: "not-a-code" }), "generic");
});
