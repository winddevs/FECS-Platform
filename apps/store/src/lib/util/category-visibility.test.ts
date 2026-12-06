import assert from "node:assert/strict";
import { test } from "node:test";

import {
  type CategoryVisibilityNode,
  visibleCategoryIds,
} from "./category-visibility";

const category = (
  id: string,
  products: number,
  parentId?: string
): CategoryVisibilityNode => ({
  id,
  parent_category: parentId ? { id: parentId } : null,
  products: Array.from({ length: products }, (_, index) => ({
    id: `${id}-product-${index}`,
  })),
});

test("keeps categories that contain at least one product", () => {
  const categories = [category("ao", 2), category("dam", 0)];

  assert.deepEqual([...visibleCategoryIds(categories)], ["ao"]);
});

test("keeps ancestors of a product-bearing child category", () => {
  const categories = [
    category("women", 0),
    category("dresses", 3, "women"),
    category("empty", 0, "women"),
    category("sale", 0),
  ];

  assert.deepEqual(
    [...visibleCategoryIds(categories)].sort(),
    ["dresses", "women"].sort()
  );
});

test("walks up every ancestor level", () => {
  const categories = [
    category("root", 0),
    category("child", 0, "root"),
    category("grandchild", 1, "child"),
  ];

  assert.deepEqual(
    [...visibleCategoryIds(categories)].sort(),
    ["child", "grandchild", "root"].sort()
  );
});
