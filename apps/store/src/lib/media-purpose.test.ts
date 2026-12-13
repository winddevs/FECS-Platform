import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_MEDIA_PURPOSE,
  LOOKBOOK_PICKER_FILTERS,
  MEDIA_PURPOSE_OPTIONS,
  MODEL_MIME_TYPES,
  purposeForNewUpload,
} from "./media-purpose";

test("images uploaded by Medusa become product photos", () => {
  assert.equal(purposeForNewUpload(true, undefined), "product");
  assert.equal(purposeForNewUpload(true, DEFAULT_MEDIA_PURPOSE), "product");
  assert.equal(purposeForNewUpload(true, ""), "product");
});

test("an editor's explicit choice is never overridden", () => {
  assert.equal(purposeForNewUpload(false, "lookbookModel"), "lookbookModel");
  assert.equal(purposeForNewUpload(true, "lookbookCover"), "lookbookCover");
  assert.equal(purposeForNewUpload(false, DEFAULT_MEDIA_PURPOSE), "content");
});

test("every option value is unique and the default is one of them", () => {
  const values = MEDIA_PURPOSE_OPTIONS.map((option) => option.value);
  assert.equal(new Set(values).size, values.length);
  assert.ok(values.includes(DEFAULT_MEDIA_PURPOSE));
});

test("each lookbook picker lists exactly one kind of image", () => {
  assert.deepEqual(LOOKBOOK_PICKER_FILTERS.cover, {
    purpose: { equals: "lookbookCover" },
  });
  assert.deepEqual(LOOKBOOK_PICKER_FILTERS.editorialImage, {
    purpose: { equals: "lookbookProduct" },
  });
});

test("the model picker needs both the purpose and an alpha-capable format", () => {
  assert.deepEqual(LOOKBOOK_PICKER_FILTERS.modelImage, {
    and: [
      { purpose: { equals: "lookbookModel" } },
      { mimeType: { in: MODEL_MIME_TYPES } },
    ],
  });
  assert.ok(!MODEL_MIME_TYPES.includes("image/jpeg"));
});
