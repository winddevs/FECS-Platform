import assert from "node:assert/strict";
import { test } from "node:test";

type FieldLike = {
  name?: string;
  type?: string;
  defaultValue?: unknown;
  index?: boolean;
  label?: string;
  admin?: {
    position?: string;
    readOnly?: boolean;
    disableBulkEdit?: boolean;
    description?: string;
  };
  access?: {
    create?: (args: { req: { user?: unknown } }) => boolean;
    update?: (args: { req: { user?: unknown } }) => boolean;
  };
};

type HookLike = (args: {
  data: Record<string, unknown>;
  originalDoc?: Record<string, unknown>;
  operation: "create" | "update";
  req: Record<string, unknown>;
}) => Promise<Record<string, unknown>> | Record<string, unknown>;

const loadProducts = async () => {
  // Dynamic import keeps the module graph (payload, lexical) out of the way
  // until the test needs it, like Media.test.ts.
  const modulePath = "./Products";
  const { Products } = await import(modulePath);
  return Products as {
    fields: FieldLike[];
    admin?: { defaultColumns?: string[] };
    hooks: { beforeChange: HookLike[] };
  };
};

const field = (fields: FieldLike[], name: string) =>
  fields.find((candidate) => candidate.name === name);

const ADMIN = { roles: ["admin"] };
const PUBLIC = { roles: ["public"] };

test("products have a new-design checkbox that is on by default", async () => {
  const { fields } = await loadProducts();
  const flag = field(fields, "isNewDesign");
  assert.ok(flag, "Products must expose isNewDesign");
  assert.equal(flag.type, "checkbox");
  assert.equal(flag.defaultValue, true);
  assert.equal(flag.index, true);
  assert.equal(flag.label, "New Design");
});

test("the new-design checkbox sits in the sidebar where editors see it", async () => {
  const { fields } = await loadProducts();
  assert.equal(field(fields, "isNewDesign")?.admin?.position, "sidebar");
});

test("only admins can set the new-design checkbox", async () => {
  const { fields } = await loadProducts();
  const flag = field(fields, "isNewDesign");
  assert.ok(flag?.access?.create && flag.access.update);
  for (const check of [flag.access.create, flag.access.update]) {
    assert.equal(check({ req: { user: ADMIN } }), true);
    assert.equal(check({ req: { user: PUBLIC } }), false);
    assert.equal(check({ req: {} }), false);
  }
});

test("the stamp is a read-only date that editors cannot type into", async () => {
  const { fields } = await loadProducts();
  const stamp = field(fields, "newDesignAt");
  assert.ok(stamp, "Products must expose newDesignAt");
  assert.equal(stamp.type, "date");
  assert.equal(stamp.index, true);
  assert.equal(stamp.admin?.readOnly, true);
  assert.equal(
    stamp.admin?.disableBulkEdit,
    true,
    "bulk edit must not offer a field whose value is always recomputed"
  );
});

test("the list view shows the checkbox so older products can be ticked", async () => {
  const products = await loadProducts();
  assert.ok(products.admin?.defaultColumns?.includes("isNewDesign"));
  assert.ok(products.admin?.defaultColumns?.includes("title"));
});

/** Runs the hooks in order, each one receiving the previous one's data. */
const runBeforeChange = (
  hooks: HookLike[],
  input: {
    data: Record<string, unknown>;
    originalDoc?: Record<string, unknown>;
    operation: "create" | "update";
  }
) =>
  hooks.reduce(
    async (pending, hook) =>
      await hook({ ...input, data: await pending, req: {} }),
    Promise.resolve(input.data)
  );

test("saving through the collection hooks stamps a new design", async () => {
  const { hooks } = await loadProducts();
  const data = await runBeforeChange(hooks.beforeChange, {
    data: {
      title: "Áo sơ mi",
      isNewDesign: true,
      createdAt: "2026-12-01T08:30:00.000Z",
    },
    operation: "create",
  });
  assert.equal(data.newDesignAt, "2026-12-01T08:30:00.000Z");
  assert.equal(data.title, "Áo sơ mi");
});

test("re-ticking through the collection hooks restamps the product", async () => {
  const { hooks } = await loadProducts();
  const before = Date.now();
  const data = await runBeforeChange(hooks.beforeChange, {
    data: { isNewDesign: true },
    originalDoc: { isNewDesign: false, newDesignAt: null },
    operation: "update",
  });
  const stamped = Date.parse(String(data.newDesignAt));
  assert.ok(stamped >= before, "stamp must be the time of the change");
});
