import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveMediaSource } from "./medusa-media";
import type { ProductMediaSource } from "./product-media-updates";
import {
  buildImageReplacement,
  imageForMedia,
  productsUsingMedia,
} from "./replace-product-image";

const OLD_URL = "https://cdn.example.com/cms/media/bb-2.jpg";
const NEW_URL = "https://cdn.example.com/cms/media/bb-2-2048.jpg?v=abc";
const NEXT = { payloadId: 90, payloadUrl: NEW_URL, sourceHash: "newhash" };

const product = (overrides: Partial<ProductMediaSource> = {}) =>
  ({
    id: "prod_1",
    thumbnail: `${OLD_URL}?v=old`,
    metadata: { brand: "BIBAE", payload_thumbnail_id: 44 },
    images: [
      {
        id: "img_1",
        url: `${OLD_URL}?v=old`,
        metadata: {
          payload_media_id: 44,
          payload_url: `${OLD_URL}?v=old`,
          source_image_hash: "oldhash",
        },
      },
    ],
    variants: [
      { id: "var_s", thumbnail: null, metadata: null },
      { id: "var_m", thumbnail: `${OLD_URL}?v=old`, metadata: { keep: 1 } },
    ],
    ...overrides,
  }) as ProductMediaSource;

test("finds the product and image backed by a media id", () => {
  const other = product({ id: "prod_2", images: [] });
  assert.deepEqual(
    productsUsingMedia([product(), other], 44).map((p) => p.id),
    ["prod_1"]
  );
  assert.equal(imageForMedia(product(), 44)?.id, "img_1");
  assert.equal(imageForMedia(product(), 999), null);
});

test("changes url and metadata together and keeps the rest", () => {
  const update = buildImageReplacement(product(), 44, NEXT);
  assert.ok(update);
  assert.equal(update.id, "prod_1");
  assert.equal(update.thumbnail, NEW_URL);
  assert.deepEqual(update.images, [
    {
      id: "img_1",
      url: NEW_URL,
      metadata: {
        payload_media_id: 90,
        payload_url: NEW_URL,
        source_image_hash: "newhash",
      },
    },
  ]);
  assert.equal(update.metadata?.payload_thumbnail_id, 90);
  assert.equal(update.metadata?.brand, "BIBAE");
});

test("moves only the variant thumbnails that shared the old image", () => {
  const update = buildImageReplacement(product(), 44, NEXT);
  assert.ok(update);
  assert.deepEqual(
    update.variants?.map((variant) => [variant.id, variant.thumbnail]),
    [["var_m", NEW_URL]]
  );
  assert.equal(update.variants?.[0]?.metadata?.keep, 1);
});

test("leaves an unrelated second image untouched", () => {
  const withSecond = product({
    images: [
      ...(product().images ?? []),
      {
        id: "img_2",
        url: "https://cdn.example.com/cms/media/other.jpg",
        metadata: { payload_media_id: 7 },
      },
    ],
  });
  const update = buildImageReplacement(withSecond, 44, NEXT);
  const second = update?.images?.find((image) => image.id === "img_2");
  assert.equal(second?.url, "https://cdn.example.com/cms/media/other.jpg");
  assert.equal(second?.metadata?.payload_media_id, 7);
});

test("is a no-op when the product already uses the new media", () => {
  assert.equal(
    buildImageReplacement(product(), 44, { ...NEXT, payloadId: 44 }),
    null
  );
});

test("refuses to guess when the media is not on the product", () => {
  assert.throws(
    () => buildImageReplacement(product(), 123, NEXT),
    /no single image/
  );
});

test("the next Payload sync reuses the new media instead of uploading again", () => {
  const update = buildImageReplacement(product(), 44, NEXT);
  const image = update?.images?.[0];
  assert.ok(image);
  const resolved = resolveMediaSource(
    image.url,
    image.metadata ?? {},
    { key: "medusa_file_key", id: "payload_media_id", url: "payload_url" },
    ["https://s3.example.com/ecommerce-medusa"]
  );
  assert.equal(resolved.reusableId, 90);
  assert.equal(resolved.reusableUrl, NEW_URL);
});

test("changing only the URL would have re-uploaded: the reason both change", () => {
  const resolved = resolveMediaSource(
    NEW_URL,
    { payload_media_id: 44, payload_url: `${OLD_URL}?v=old` },
    { key: "medusa_file_key", id: "payload_media_id", url: "payload_url" },
    ["https://s3.example.com/ecommerce-medusa"]
  );
  assert.equal(resolved.reusableId, null);
});

test("rolling back swaps the same fields back", () => {
  const forward = buildImageReplacement(product(), 44, NEXT);
  assert.ok(forward?.images);
  const swapped = product({
    thumbnail: forward.thumbnail,
    images: forward.images,
    metadata: forward.metadata,
  });
  const back = buildImageReplacement(swapped, 90, {
    payloadId: 44,
    payloadUrl: `${OLD_URL}?v=old`,
    sourceHash: "oldhash",
  });
  assert.equal(back?.thumbnail, `${OLD_URL}?v=old`);
  assert.equal(back?.images?.[0]?.metadata?.payload_media_id, 44);
  assert.equal(back?.images?.[0]?.metadata?.source_image_hash, "oldhash");
});
