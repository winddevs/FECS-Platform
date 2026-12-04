/**
 * Builds the Medusa product updates that move storefront-facing image URLs to
 * protected Payload derivatives while keeping the original S3 keys.
 *
 * The same helper is used by the create/update Payload workflows and by the
 * backfill script, so a re-sync after the bucket is locked is idempotent.
 */

export type ProductMediaImage = {
  id: string;
  url: string;
  metadata?: Record<string, unknown> | null;
};

export type ProductMediaVariant = {
  id: string;
  thumbnail?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type ProductMediaSource = {
  id: string;
  thumbnail?: string | null;
  metadata?: Record<string, unknown> | null;
  images?: ProductMediaImage[] | null;
  variants?: ProductMediaVariant[] | null;
};

export type UploadedProductImage = {
  id: string;
  url: string;
  payloadId: number;
  payloadUrl: string;
  medusaFileKey: string | null;
};

export type UploadedVariantThumbnail = {
  id: string;
  sourceThumbnailUrl: string | null;
  payloadThumbnailId: number | null;
  thumbnailUrl: string | null;
  medusaThumbnailKey: string | null;
};

export type ProductMediaMapping = {
  productId: string;
  thumbnailId: number | null;
  imageIds: number[];
  thumbnailUrl: string | null;
  sourceThumbnailUrl: string | null;
  medusaThumbnailKey: string | null;
  images: UploadedProductImage[];
  variants: UploadedVariantThumbnail[];
};

export type ProductMediaUpdate = {
  id: string;
  thumbnail?: string;
  images?: Array<{
    id: string;
    url: string;
    metadata?: Record<string, unknown>;
  }>;
  variants?: Array<{
    id: string;
    thumbnail?: string;
    metadata?: Record<string, unknown>;
  }>;
  metadata?: Record<string, unknown>;
};

const asMetadata = (
  value: Record<string, unknown> | null | undefined
): Record<string, unknown> =>
  value && typeof value === "object" ? { ...value } : {};

/**
 * @param products Products as read from the query graph (with image metadata).
 * @param mappings Result of `uploadProductMediaStep`.
 * @returns One update per product that has a mapping. Products without a
 * mapping are omitted so a partial sync cannot blank their media.
 */
export const buildProductMediaUpdates = (
  products: readonly ProductMediaSource[],
  mappings: readonly ProductMediaMapping[]
): ProductMediaUpdate[] => {
  const mappingByProduct = new Map(
    mappings.map((mapping) => [mapping.productId, mapping])
  );
  const updates: ProductMediaUpdate[] = [];

  for (const product of products) {
    const mapping = mappingByProduct.get(product.id);
    if (!mapping) {
      continue;
    }

    const update: ProductMediaUpdate = { id: product.id };
    const uploadedById = new Map(
      mapping.images.map((image) => [image.id, image])
    );

    if (product.images?.length) {
      update.images = product.images.map((image) => {
        const uploaded = uploadedById.get(image.id);
        if (!uploaded) {
          return {
            id: image.id,
            url: image.url,
            metadata: asMetadata(image.metadata),
          };
        }
        const metadata = asMetadata(image.metadata);
        if (uploaded.medusaFileKey) {
          metadata.medusa_file_key = uploaded.medusaFileKey;
        }
        metadata.payload_media_id = uploaded.payloadId;
        metadata.payload_url = uploaded.payloadUrl;
        return {
          id: image.id,
          url: uploaded.payloadUrl,
          metadata,
        };
      });
    }

    if (mapping.thumbnailUrl) {
      update.thumbnail = mapping.thumbnailUrl;
    }

    if (product.variants?.length && mapping.variants.length) {
      const variantById = new Map(
        mapping.variants.map((variant) => [variant.id, variant])
      );
      const variants = product.variants.flatMap((variant) => {
        const uploaded = variantById.get(variant.id);
        if (!uploaded?.thumbnailUrl) {
          return [];
        }
        const metadata = asMetadata(variant.metadata);
        if (uploaded.medusaThumbnailKey) {
          metadata.medusa_thumbnail_key = uploaded.medusaThumbnailKey;
        }
        if (uploaded.payloadThumbnailId !== null) {
          metadata.payload_thumbnail_id = uploaded.payloadThumbnailId;
        }
        metadata.payload_thumbnail_url = uploaded.thumbnailUrl;
        return [
          {
            id: variant.id,
            thumbnail: uploaded.thumbnailUrl,
            metadata,
          },
        ];
      });
      if (variants.length) {
        update.variants = variants;
      }
    }

    const metadata = asMetadata(product.metadata);
    if (mapping.thumbnailId !== null) {
      metadata.payload_thumbnail_id = mapping.thumbnailId;
    }
    if (mapping.thumbnailUrl) {
      metadata.payload_thumbnail_url = mapping.thumbnailUrl;
    }
    if (mapping.medusaThumbnailKey) {
      metadata.medusa_thumbnail_key = mapping.medusaThumbnailKey;
    }
    if (Object.keys(metadata).length > 0) {
      update.metadata = metadata;
    }

    updates.push(update);
  }

  return updates;
};
