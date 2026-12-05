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
