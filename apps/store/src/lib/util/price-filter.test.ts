import assert from "node:assert/strict";
import { test } from "node:test";

import { parsePriceFilter } from "./price-filter";

test("treats small price inputs as thousand VND", () => {
  assert.equal(parsePriceFilter("500"), 500_000);
  assert.equal(parsePriceFilter("5000"), 5_000_000);
});

test("keeps explicit VND amounts unchanged", () => {
  assert.equal(parsePriceFilter("500000"), 500_000);
  assert.equal(parsePriceFilter("10000"), 10_000);
});

test("returns undefined for empty or invalid values", () => {
  assert.equal(parsePriceFilter(undefined), undefined);
  assert.equal(parsePriceFilter(""), undefined);
  assert.equal(parsePriceFilter("abc"), undefined);
  assert.equal(parsePriceFilter("-1"), undefined);
});

test("keeps zero as a valid lower bound", () => {
  assert.equal(parsePriceFilter("0"), 0);
});
