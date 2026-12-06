import assert from "node:assert/strict";
import { test } from "node:test";

import type { StoreProductWithPayload } from "../../types/global";
import { getProductThumbnail } from "./payload-images";

const productWithThumbnail = (
  thumbnail: NonNullable<
    NonNullable<StoreProductWithPayload["payload_product"]>["thumbnail"]
  >
): StoreProductWithPayload =>
  ({
    title: "Test dress",
    payload_product: {
      medusa_id: "prod_test",
      title: "Test dress",
      handle: "test-dress",
      thumbnail,
      images: [],
      options: [],
      variants: [],
    },
  }) as unknown as StoreProductWithPayload;

test("prefers the card derivative over the thumbnail derivative", () => {
  const product = productWithThumbnail({
    id: "media_1",
    url: "https://cdn.example.com/cms/media/dress.jpg",
    alt: "Dress",
    sizes_thumbnail_url: "https://cdn.example.com/cms/media/dress-400x300.jpg",
    sizes_card_url: "https://cdn.example.com/cms/media/dress-768x1024.jpg",
    sizes_tablet_url: "https://cdn.example.com/cms/media/dress-1024x1365.jpg",
  });

  assert.deepEqual(getProductThumbnail(product), {
    url: "https://cdn.example.com/cms/media/dress-1024x1365.jpg",
    alt: "Dress",
  });
});

test("prefers the nested tablet URL before card and thumbnail", () => {
  const product = productWithThumbnail({
    id: "media_2",
    url: "https://cdn.example.com/cms/media/dress.jpg",
    sizes: {
      thumbnail: {
        url: "https://cdn.example.com/cms/media/dress-400x300.jpg",
        width: 400,
        height: 300,
      },
      card: {
        url: "https://cdn.example.com/cms/media/dress-768x1024.jpg",
        width: 768,
        height: 1024,
      },
      tablet: {
        url: "https://cdn.example.com/cms/media/dress-1024x1365.jpg",
        width: 1024,
        height: 1365,
      },
    },
  });

  assert.deepEqual(getProductThumbnail(product), {
    url: "https://cdn.example.com/cms/media/dress-1024x1365.jpg",
    alt: "Test dress",
  });
});

test("uses the card derivative when no tablet derivative exists", () => {
  const product = productWithThumbnail({
    id: "media_3",
    url: "https://cdn.example.com/cms/media/dress.jpg",
    sizes: {
      card: {
        url: "https://cdn.example.com/cms/media/dress-768x1024.jpg",
        width: 768,
        height: 1024,
      },
    },
  });

  assert.deepEqual(getProductThumbnail(product), {
    url: "https://cdn.example.com/cms/media/dress-768x1024.jpg",
    alt: "Test dress",
  });
});

test("falls back to the thumbnail derivative when no larger size exists", () => {
  const product = productWithThumbnail({
    id: "media_4",
    url: "https://cdn.example.com/cms/media/dress.jpg",
    sizes_thumbnail_url: "https://cdn.example.com/cms/media/dress-400x300.jpg",
  });

  assert.deepEqual(getProductThumbnail(product), {
    url: "https://cdn.example.com/cms/media/dress-400x300.jpg",
    alt: "Test dress",
  });
});
