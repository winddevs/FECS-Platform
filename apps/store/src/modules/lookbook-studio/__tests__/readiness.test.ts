import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { LOOKBOOK_LIMITS } from "../contracts";
import { findStructuralIssues } from "../readiness";

describe("lookbook structural readiness", () => {
  const validLook = {
    lookKey: "look-1",
    title: "Look 01",
    alt: "Model wearing the atelier look",
    modelImage: "media-1",
    editorialOnly: false,
    products: [{ product: "product-1", variantHint: "variant-1" }],
  };

  it("accepts a bounded, well-formed lookbook", () => {
    assert.deepEqual(
      findStructuralIssues({
        title: "Atelier 01",
        slug: "atelier-01",
        cover: "media-cover",
        looks: [validLook],
      }),
      []
    );
  });

  it("rejects duplicate look keys and too many products", () => {
    const issues = findStructuralIssues({
      title: "Atelier 01",
      slug: "atelier-01",
      cover: "media-cover",
      looks: [
        validLook,
        { ...validLook, products: Array.from({ length: 7 }, () => ({})) },
      ],
    });
    assert.ok(issues.some((issue) => issue.code === "DUPLICATE_LOOK_KEY"));
    assert.ok(issues.some((issue) => issue.code === "LOOK_PRODUCT_LIMIT"));
  });

  it("requires editorial-only intent for a look without products", () => {
    const issues = findStructuralIssues({
      title: "Atelier 01",
      slug: "atelier-01",
      cover: "media-cover",
      looks: [{ ...validLook, editorialOnly: false, products: [] }],
    });
    assert.ok(issues.some((issue) => issue.code === "PRODUCTS_REQUIRED"));
  });

  it("enforces the maximum number of looks", () => {
    const issues = findStructuralIssues({
      title: "Atelier 01",
      slug: "atelier-01",
      cover: "media-cover",
      looks: Array.from(
        { length: LOOKBOOK_LIMITS.maxLooks + 1 },
        (_, index) => ({ ...validLook, lookKey: `look-${index}` })
      ),
    });
    assert.ok(issues.some((issue) => issue.code === "LOOK_LIMIT"));
  });
});
