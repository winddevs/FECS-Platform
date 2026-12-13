/**
 * Pure helpers for swapping one product image for another Payload media.
 *
 * Medusa records which Payload media an image came from in
 * `images[].metadata.payload_media_id`. The Payload sync reuses that media only
 * while the stored URL still matches, so a replacement must change the URL and
 * the metadata together. Changing only one of them makes the next sync download
 * the already-watermarked derivative and upload it again.
 *
 * The update is produced by `buildProductMediaUpdates`, the same helper the
 * sync uses, so the result has exactly the shape the sync expects.
 */
import { stripUrlQuery } from "./medusa-media";
import {
  buildProductMediaUpdates,
  type ProductMediaMapping,
  type ProductMediaSource,
  type ProductMediaUpdate,
  type UploadedVariantThumbnail,
} from "./product-media-updates";

export type ReplacementMedia = {
  payloadId: number;
  payloadUrl: string;
  /** sha256 of the source image bytes, stored as `source_image_hash`. */
  sourceHash: string;
};

const mediaIdOf = (image: { metadata?: Record<string, unknown> | null }) => {
  const value = Number(image.metadata?.payload_media_id);
  return Number.isInteger(value) && value > 0 ? value : null;
};

/** Products that have an image coming from the given Payload media. */
export const productsUsingMedia = <T extends ProductMediaSource>(
  products: readonly T[],
  mediaId: number
): T[] =>
  products.filter((product) =>
    (product.images ?? []).some((image) => mediaIdOf(image) === mediaId)
  );

/** The image of `product` currently backed by `mediaId`, if there is exactly one. */
export const imageForMedia = (product: ProductMediaSource, mediaId: number) => {
  const matches = (product.images ?? []).filter(
    (image) => mediaIdOf(image) === mediaId
  );
  return matches.length === 1 ? matches[0] : null;
};

/**
 * Builds the Medusa update that points the image backed by `currentMediaId` at
 * `next`. Returns null when the product already uses that media.
 *
 * The product thumbnail and any variant thumbnail that shared the old URL move
 * with the image. Images and thumbnails that did not use the old media are left
 * exactly as they are.
 */
export const buildImageReplacement = (
  product: ProductMediaSource,
  currentMediaId: number,
  next: ReplacementMedia
): ProductMediaUpdate | null => {
  const target = imageForMedia(product, currentMediaId);
  if (!target) {
    throw new Error(
      `Product ${product.id} has no single image backed by media ${currentMediaId}`
    );
  }
  if (currentMediaId === next.payloadId) {
    return null;
  }

  const oldUrl = stripUrlQuery(target.url);
  const sharesImageUrl = (url?: string | null) =>
    typeof url === "string" && stripUrlQuery(url) === oldUrl;

  const variants: UploadedVariantThumbnail[] = (product.variants ?? []).map(
    (variant) =>
      sharesImageUrl(variant.thumbnail)
        ? {
            id: variant.id,
            sourceThumbnailUrl: variant.thumbnail ?? null,
            payloadThumbnailId: next.payloadId,
            thumbnailUrl: next.payloadUrl,
            medusaThumbnailKey: null,
          }
        : {
            id: variant.id,
            sourceThumbnailUrl: variant.thumbnail ?? null,
            payloadThumbnailId: null,
            thumbnailUrl: null,
            medusaThumbnailKey: null,
          }
  );

  const mapping: ProductMediaMapping = {
    productId: product.id,
    thumbnailId: sharesImageUrl(product.thumbnail) ? next.payloadId : null,
    imageIds: [next.payloadId],
    thumbnailUrl: sharesImageUrl(product.thumbnail) ? next.payloadUrl : null,
    sourceThumbnailUrl: product.thumbnail ?? null,
    medusaThumbnailKey: null,
    images: [
      {
        id: target.id,
        url: target.url,
        payloadId: next.payloadId,
        payloadUrl: next.payloadUrl,
        medusaFileKey: null,
      },
    ],
    variants,
  };

  const [update] = buildProductMediaUpdates([product], [mapping]);
  if (!update?.images) {
    return null;
  }

  return {
    ...update,
    images: update.images.map((image) =>
      image.id === target.id
        ? {
            ...image,
            metadata: {
              ...image.metadata,
              source_image_hash: next.sourceHash,
            },
          }
        : image
    ),
  };
};
