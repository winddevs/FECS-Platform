import assert from "node:assert/strict";
import { test } from "node:test";

import { BIBAE_CATEGORIES, BIBAE_PRODUCTS } from "../../scripts/bibae-catalog";

const categoryHandles = new Set<string>(
  BIBAE_CATEGORIES.map((category) => category.handle)
);

test("BIBAE categories have unique handles and sequential ranks", () => {
  assert.equal(BIBAE_CATEGORIES.length, categoryHandles.size);
  assert.deepEqual(
    BIBAE_CATEGORIES.map((category) => category.rank),
    BIBAE_CATEGORIES.map((_, index) => index)
  );
});

test("every BIBAE product belongs to a defined category", () => {
  for (const product of BIBAE_PRODUCTS) {
    assert.ok(
      categoryHandles.has(product.categoryHandle),
      `${product.handle} points to missing category ${product.categoryHandle}`
    );
  }
});

test("BIBAE categories contain products that match their name", () => {
  const categoryByHandle = new Map(
    BIBAE_CATEGORIES.map((category) => [category.handle, category.name])
  );

  const expected = new Map<string, string>([
    ["modern-shirt", "Áo"],
    ["double-knot-top", "Áo"],
    ["wide-neck-top", "Áo"],
    ["relaxed-tee", "Áo"],
    ["the-slip-dress", "Đầm"],
    ["knot-detail-mini-dress", "Đầm"],
    ["v-back-mini-dress", "Đầm"],
    ["lace-trim-skirt", "Chân váy"],
    ["a-line-mini-skirt", "Chân váy"],
    ["muse-skirt", "Chân váy"],
    ["tailored-shorts", "Quần"],
    ["straight-leg-trousers", "Quần"],
  ]);

  assert.equal(BIBAE_PRODUCTS.length, expected.size);
  for (const product of BIBAE_PRODUCTS) {
    assert.equal(
      categoryByHandle.get(product.categoryHandle),
      expected.get(product.handle),
      `${product.handle} is in the wrong category`
    );
  }
});
