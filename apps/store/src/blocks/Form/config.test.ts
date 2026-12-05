import assert from "node:assert/strict";
import { test } from "node:test";

import { FormBlock } from "./config";

test("form block exposes the required relationship to a CMS form", () => {
  const formField = FormBlock.fields.find(
    (field) => "name" in field && field.name === "form"
  );

  assert.ok(formField, "FormBlock must let editors choose a form");
  assert.equal(formField.type, "relationship");
  assert.equal(formField.relationTo, "forms");
  assert.equal(formField.required, true);
});
