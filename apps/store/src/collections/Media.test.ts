import assert from "node:assert/strict";
import { test } from "node:test";

type FieldLike = {
  name?: string;
  hooks?: {
    afterRead?: Array<
      (args: { value: unknown; req?: { user?: unknown } }) => unknown
    >;
  };
};

test("admin media reads expose the private upload prefix to the form", async () => {
  process.env.IMAGE_PROTECTION_URL = "http://127.0.0.1:8090";
  const modulePath = "./Media";
  const { Media } = await import(modulePath);
  const prefixField = (Media.fields as FieldLike[]).find(
    (field) => field.name === "prefix"
  );

  assert.ok(prefixField, "Media must override the prefix field");
  const afterRead = prefixField.hooks?.afterRead?.[0];
  assert.ok(afterRead, "prefix field must have an afterRead hook");
  assert.equal(
    afterRead({
      value: "cms/media",
      req: { user: { id: "admin-user" } },
    }),
    "cms/originals"
  );
});

test("media has a required purpose that defaults to website content", async () => {
  const modulePath = "./Media";
  const { Media } = await import(modulePath);
  const purpose = (
    Media.fields as Array<{
      name?: string;
      required?: boolean;
      defaultValue?: string;
      index?: boolean;
      hooks?: {
        beforeValidate?: Array<
          (args: {
            operation: string;
            req: { query?: unknown; user?: unknown };
            value: unknown;
          }) => unknown
        >;
      };
    }>
  ).find((field) => field.name === "purpose");
  assert.ok(purpose, "Media must have a purpose field");
  assert.equal(purpose.required, true);
  assert.equal(purpose.defaultValue, "content");
  assert.equal(purpose.index, true);

  const beforeValidate = purpose.hooks?.beforeValidate?.[0];
  assert.ok(beforeValidate);
  const medusa = {
    query: { is_from_medusa: "true" },
    user: { roles: ["admin"] },
  };
  assert.equal(
    beforeValidate({ operation: "create", req: medusa, value: "content" }),
    "product"
  );
  // The flag alone proves nothing: it must come with an admin user.
  assert.equal(
    beforeValidate({
      operation: "create",
      req: { query: { is_from_medusa: "true" } },
      value: "content",
    }),
    "content"
  );
  // Editing an existing image never rewrites its purpose.
  assert.equal(
    beforeValidate({ operation: "update", req: medusa, value: "archived" }),
    "archived"
  );
});

test("server-side reads keep the raw stored prefix for backfill", async () => {
  process.env.IMAGE_PROTECTION_URL = "http://127.0.0.1:8090";
  const modulePath = "./Media";
  const { Media } = await import(modulePath);
  const prefixField = (Media.fields as FieldLike[]).find(
    (field) => field.name === "prefix"
  );
  const afterRead = prefixField?.hooks?.afterRead?.[0];

  assert.ok(afterRead);
  assert.equal(afterRead({ value: "cms/media", req: {} }), "cms/media");
  assert.equal(afterRead({ value: "cms/media" }), "cms/media");
});
