import assert from "node:assert/strict";
import { test } from "node:test";

import {
  NEW_DESIGN_DEFAULT,
  orderByIds,
  resolveNewDesignAt,
  stampNewDesign,
} from "./new-design";

const NOW = new Date("2026-12-14T03:00:00.000Z");
const NOW_ISO = NOW.toISOString();
const UPLOADED_ISO = "2026-12-01T08:30:00.000Z";
const OLDER_ISO = "2026-06-01T08:30:00.000Z";

test("a product is a new design unless someone says otherwise", () => {
  assert.equal(NEW_DESIGN_DEFAULT, true);
});

test("a freshly uploaded product is stamped with its upload time", () => {
  assert.equal(
    resolveNewDesignAt({
      operation: "create",
      isNewDesign: true,
      createdAt: UPLOADED_ISO,
      now: NOW,
    }),
    UPLOADED_ISO
  );
});

test("an upload without a usable upload time is stamped with the current time", () => {
  for (const createdAt of [undefined, null, "", "not a date"]) {
    assert.equal(
      resolveNewDesignAt({
        operation: "create",
        isNewDesign: true,
        createdAt,
        now: NOW,
      }),
      NOW_ISO
    );
  }
});

test("ticking an older product moves it to the front of the new designs", () => {
  assert.equal(
    resolveNewDesignAt({
      operation: "update",
      isNewDesign: true,
      wasNewDesign: false,
      previousAt: null,
      now: NOW,
    }),
    NOW_ISO
  );
});

test("saving a product that stays a new design keeps its place", () => {
  assert.equal(
    resolveNewDesignAt({
      operation: "update",
      isNewDesign: true,
      wasNewDesign: true,
      previousAt: UPLOADED_ISO,
      now: NOW,
    }),
    UPLOADED_ISO
  );
});

test("a new design that has no stamp yet gets one when it is next saved", () => {
  assert.equal(
    resolveNewDesignAt({
      operation: "update",
      isNewDesign: true,
      wasNewDesign: true,
      previousAt: null,
      now: NOW,
    }),
    NOW_ISO
  );
});

test("a product that is not a new design carries no stamp", () => {
  assert.equal(
    resolveNewDesignAt({
      operation: "update",
      isNewDesign: false,
      wasNewDesign: true,
      previousAt: UPLOADED_ISO,
      now: NOW,
    }),
    null
  );
  assert.equal(
    resolveNewDesignAt({
      operation: "create",
      isNewDesign: false,
      createdAt: UPLOADED_ISO,
      now: NOW,
    }),
    null
  );
});

test("the hook stamps a product created by Medusa as a new design", () => {
  const result = stampNewDesign({
    data: { isNewDesign: true, createdAt: UPLOADED_ISO, title: "Áo" },
    operation: "create",
    now: NOW,
  });
  assert.equal(result.isNewDesign, true);
  assert.equal(result.newDesignAt, UPLOADED_ISO);
  assert.equal(result.title, "Áo");
});

test("the hook treats a missing flag on create as the default", () => {
  const result = stampNewDesign({
    data: { title: "Áo" },
    operation: "create",
    now: NOW,
  });
  assert.equal(result.isNewDesign, true);
  assert.equal(result.newDesignAt, NOW_ISO);
});

test("a Medusa sync that omits the flag does not change it", () => {
  const ticked = stampNewDesign({
    data: { title: "Áo mới" },
    originalDoc: { isNewDesign: true, newDesignAt: UPLOADED_ISO },
    operation: "update",
    now: NOW,
  });
  assert.equal(ticked.isNewDesign, true);
  assert.equal(ticked.newDesignAt, UPLOADED_ISO);

  const unticked = stampNewDesign({
    data: { title: "Áo mới" },
    originalDoc: { isNewDesign: false, newDesignAt: null },
    operation: "update",
    now: NOW,
  });
  assert.equal(unticked.isNewDesign, false);
  assert.equal(unticked.newDesignAt, null);
});

test("the hook ignores a stamp supplied by the caller", () => {
  const forged = stampNewDesign({
    data: { isNewDesign: true, newDesignAt: "2099-01-01T00:00:00.000Z" },
    originalDoc: { isNewDesign: true, newDesignAt: UPLOADED_ISO },
    operation: "update",
    now: NOW,
  });
  assert.equal(forged.newDesignAt, UPLOADED_ISO);

  const forgedOnCreate = stampNewDesign({
    data: { newDesignAt: "2099-01-01T00:00:00.000Z" },
    operation: "create",
    now: NOW,
  });
  assert.equal(forgedOnCreate.newDesignAt, NOW_ISO);
});

test("re-ticking a product that was unticked restamps it", () => {
  const result = stampNewDesign({
    data: { isNewDesign: true },
    originalDoc: { isNewDesign: false, newDesignAt: null },
    operation: "update",
    now: NOW,
  });
  assert.equal(result.newDesignAt, NOW_ISO);
  assert.notEqual(result.newDesignAt, OLDER_ISO);
});

test("orderByIds follows the CMS order, not the order Medusa answered in", () => {
  const products = [{ id: "b" }, { id: "c" }, { id: "a" }];
  assert.deepEqual(
    orderByIds(["a", "b", "c"], products).map((product) => product.id),
    ["a", "b", "c"]
  );
});

test("orderByIds drops ids Medusa did not return and ignores strays", () => {
  const products = [{ id: "c" }, { id: "x" }, { id: "a" }];
  assert.deepEqual(
    orderByIds(["a", "b", "c"], products).map((product) => product.id),
    ["a", "c"]
  );
});

test("orderByIds returns each product once even when ids repeat", () => {
  const products = [{ id: "a" }];
  assert.deepEqual(
    orderByIds(["a", "a"], products).map((product) => product.id),
    ["a"]
  );
});
