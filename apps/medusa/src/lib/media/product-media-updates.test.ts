import assert from "node:assert/strict";
import { test } from "node:test";

import { buildProductMediaUpdates } from "./product-media-updates";
import type {
  ProductMediaMapping,
  ProductMediaSource,
} from "./product-media-updates";

const product: ProductMediaSource = {
  id: "prod_1",
  thumbnail: "https://s3.example.com/ecommerce-medusa/thumb-01J9.jpg",
  metadata: { keep: "me" },
  images: [
    {
      id: "img_1",
      url: "https://s3.example.com/ecommerce-medusa/front-01J9.jpg",
      metadata: { keep: "image" },
    },
    {
      id: "img_2",
      url: "https://s3.example.com/ecommerce-medusa/back-01J9.jpg",
      metadata: null,
    },
  ],
  variants: [
    {
      id: "var_1",
      thumbnail: "https://s3.example.com/ecommerce-medusa/front-01J9.jpg",
      metadata: { keep: "variant" },
    },
    {
      id: "var_2",
      thumbnail:
        "https://s3.example.com/ecommerce-medusa/variant-only-01J9.jpg",
      metadata: null,
    },
  ],
};

const mapping: ProductMediaMapping = {
  productId: "prod_1",
  thumbnailId: 21,
  imageIds: [21, 22],
  thumbnailUrl: "https://cdn.example.com/cms/media/thumb.webp",
  sourceThumbnailUrl: "https://s3.example.com/ecommerce-medusa/thumb-01J9.jpg",
  medusaThumbnailKey: "thumb-01J9.jpg",
  images: [
    {
      id: "img_1",
      url: "https://s3.example.com/ecommerce-medusa/front-01J9.jpg",
      payloadId: 21,
      payloadUrl: "https://cdn.example.com/cms/media/front.webp",
      medusaFileKey: "front-01J9.jpg",
    },
    {
      id: "img_2",
      url: "https://s3.example.com/ecommerce-medusa/back-01J9.jpg",
      payloadId: 22,
      payloadUrl: "https://cdn.example.com/cms/media/back.webp",
      medusaFileKey: "back-01J9.jpg",
    },
  ],
  variants: [
    {
      id: "var_1",
      sourceThumbnailUrl:
        "https://s3.example.com/ecommerce-medusa/front-01J9.jpg",
      payloadThumbnailId: 21,
      thumbnailUrl: "https://cdn.example.com/cms/media/front.webp",
      medusaThumbnailKey: "front-01J9.jpg",
    },
    {
      id: "var_2",
      sourceThumbnailUrl:
        "https://s3.example.com/ecommerce-medusa/variant-only-01J9.jpg",
      payloadThumbnailId: 23,
      thumbnailUrl: "https://cdn.example.com/cms/media/variant-only.webp",
      medusaThumbnailKey: "variant-only-01J9.jpg",
    },
  ],
};

test("rewrites product images and thumbnail to protected derivatives", () => {
  const [update] = buildProductMediaUpdates([product], [mapping]);

  assert.equal(update.id, "prod_1");
  assert.equal(
    update.thumbnail,
    "https://cdn.example.com/cms/media/thumb.webp"
  );
  assert.deepEqual(
    update.images?.map((image) => ({ id: image.id, url: image.url })),
    [
      { id: "img_1", url: "https://cdn.example.com/cms/media/front.webp" },
      { id: "img_2", url: "https://cdn.example.com/cms/media/back.webp" },
    ]
  );
});

test("keeps original keys and Payload references in metadata", () => {
  const [update] = buildProductMediaUpdates([product], [mapping]);

  assert.deepEqual(update.metadata, {
    keep: "me",
    payload_thumbnail_id: 21,
    payload_thumbnail_url: "https://cdn.example.com/cms/media/thumb.webp",
    medusa_thumbnail_key: "thumb-01J9.jpg",
  });
  assert.deepEqual(update.images?.[0]?.metadata, {
    keep: "image",
    medusa_file_key: "front-01J9.jpg",
    payload_media_id: 21,
    payload_url: "https://cdn.example.com/cms/media/front.webp",
  });
  assert.deepEqual(update.images?.[1]?.metadata, {
    medusa_file_key: "back-01J9.jpg",
    payload_media_id: 22,
    payload_url: "https://cdn.example.com/cms/media/back.webp",
  });
});

test("omits products that have no media mapping", () => {
  assert.deepEqual(buildProductMediaUpdates([product], []), []);
  assert.deepEqual(
    buildProductMediaUpdates(
      [product],
      [{ ...mapping, productId: "prod_other" }]
    ),
    []
  );
});

test("rewrites variant thumbnails and keeps their metadata", () => {
  const [update] = buildProductMediaUpdates([product], [mapping]);

  assert.deepEqual(
    update.variants?.map((variant) => ({
      id: variant.id,
      thumbnail: variant.thumbnail,
    })),
    [
      {
        id: "var_1",
        thumbnail: "https://cdn.example.com/cms/media/front.webp",
      },
      {
        id: "var_2",
        thumbnail: "https://cdn.example.com/cms/media/variant-only.webp",
      },
    ]
  );
  assert.deepEqual(update.variants?.[0]?.metadata, {
    keep: "variant",
    medusa_thumbnail_key: "front-01J9.jpg",
    payload_thumbnail_id: 21,
    payload_thumbnail_url: "https://cdn.example.com/cms/media/front.webp",
  });
});

test("omits an empty update when a product has no media to rewrite", () => {
  const updates = buildProductMediaUpdates(
    [{ id: "prod_empty", thumbnail: null, images: [], metadata: null }],
    [
      {
        ...mapping,
        productId: "prod_empty",
        thumbnailId: null,
        thumbnailUrl: null,
        sourceThumbnailUrl: null,
        medusaThumbnailKey: null,
        imageIds: [],
        images: [],
        variants: [],
      },
    ]
  );

  assert.deepEqual(updates, []);
});

test("removes local seed paths and filename references from public metadata", () => {
  const seededProduct = {
    ...product,
    images: [
      {
        id: "img_1",
        url: "https://bibae-seed.local/bb-01.jpg",
        metadata: {
          keep: "image",
          seed_image_path:
            "/Users/phong/apps/medusa/seed-assets/in-between/bb-01.jpg",
          seed_image_file: "bb-01.jpg",
        },
      },
    ],
  };
  const [update] = buildProductMediaUpdates([seededProduct], [mapping]);
  assert.deepEqual(update.images?.[0]?.metadata, {
    keep: "image",
    medusa_file_key: "front-01J9.jpg",
    payload_media_id: 21,
    payload_url: "https://cdn.example.com/cms/media/front.webp",
  });
});

test("omits updates whose product media is already in sync", () => {
  const [first] = buildProductMediaUpdates([product], [mapping]);
  const alreadySynced: ProductMediaSource = {
    ...product,
    thumbnail: first.thumbnail,
    metadata: first.metadata,
    images: first.images,
    variants: first.variants,
  };

  assert.deepEqual(buildProductMediaUpdates([alreadySynced], [mapping]), []);
});

test("keeps the update when a product media field still differs", () => {
  const [first] = buildProductMediaUpdates([product], [mapping]);
  const stale = {
    ...product,
    thumbnail: first.thumbnail,
    metadata: first.metadata,
    images: first.images?.map((image) =>
      image.id === "img_2"
        ? { ...image, url: "https://old.example/back.jpg" }
        : image
    ),
    variants: first.variants,
  };

  const updates = buildProductMediaUpdates([stale], [mapping]);
  assert.equal(updates.length, 1);
  assert.equal(updates[0]?.thumbnail, undefined);
  assert.deepEqual(
    updates[0]?.images?.map((image) => image.url),
    [
      "https://cdn.example.com/cms/media/front.webp",
      "https://cdn.example.com/cms/media/back.webp",
    ]
  );
});
