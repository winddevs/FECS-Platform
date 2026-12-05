import { readFile } from "node:fs/promises";
import { basename } from "node:path";

import type { IFileModuleService } from "@medusajs/framework/types";
import { MedusaError, Modules } from "@medusajs/framework/utils";
import { createStep, StepResponse } from "@medusajs/framework/workflows-sdk";

import {
  contentTypeForFilename,
  medusaMediaBases,
  resolveMediaSource,
} from "../../lib/media/medusa-media";
import type {
  ProductMediaMapping,
  UploadedProductImage,
  UploadedVariantThumbnail,
} from "../../lib/media/product-media-updates";
import { resolveSeedImagePath } from "../../lib/media/seed-media";
import { PAYLOAD_MODULE } from "../../modules/payload";
import type PayloadModuleService from "../../modules/payload/service";

type ProductImageData = {
  id: string;
  thumbnail?: string | null;
  metadata?: Record<string, unknown> | null;
  images?: Array<{
    id: string;
    url: string;
    metadata?: Record<string, unknown> | null;
  }> | null;
  variants?: Array<{
    id: string;
    thumbnail?: string | null;
    metadata?: Record<string, unknown> | null;
  }> | null;
};

type StepInput = {
  products: ProductImageData[];
};

type UploadedMedia = {
  id: number;
  url: string;
};

/**
 * Uploads every product original to Payload and returns the mapping used to
 * rewrite Medusa product records to protected public derivatives.
 *
 * Originals are read through the file module, so this works while
 * `ecommerce-medusa` is private. Re-running the step reuses the Payload media
 * recorded in metadata instead of creating duplicates.
 */
export const uploadProductMediaStep = createStep(
  "upload-product-media",
  async ({ products }: StepInput, { container }) => {
    const payloadService: PayloadModuleService =
      container.resolve(PAYLOAD_MODULE);
    const fileService = container.resolve<IFileModuleService>(Modules.FILE);
    const bases = medusaMediaBases();
    const uploadedMediaIds: number[] = [];
    const results: ProductMediaMapping[] = [];

    const uploadOriginal = async (key: string): Promise<UploadedMedia> => {
      const buffer = await fileService.getAsBuffer(key);
      const filename = key.split("/").pop() || key;
      const result = await payloadService.uploadBuffer(
        buffer,
        filename,
        contentTypeForFilename(filename)
      );
      return { id: result.doc.id, url: result.doc.url };
    };
    const uploadSeedImage = async (
      metadata: Record<string, unknown>,
      sourceUrl: string
    ): Promise<UploadedMedia | null> => {
      const hasSeedReference =
        typeof metadata.seed_image_path === "string" ||
        typeof metadata.seed_image_file === "string";
      const seedPath = resolveSeedImagePath({
        metadata,
        url: sourceUrl,
      });
      if (!seedPath) {
        if (hasSeedReference) {
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            "Seed image must name a file registered in seed-assets/in-between"
          );
        }
        return null;
      }
      const buffer = await readFile(seedPath);
      const filename = basename(seedPath);
      const result = await payloadService.uploadBuffer(
        buffer,
        filename,
        contentTypeForFilename(filename)
      );
      return { id: result.doc.id, url: result.doc.url };
    };

    const resolveStoredSource = (
      url: string,
      metadata: Record<string, unknown>,
      fields: { key: string; id: string; url: string }
    ): {
      key: string | null;
      reusableId: number | null;
      reusableUrl: string | null;
    } => {
      try {
        return resolveMediaSource(url, metadata, fields, bases);
      } catch (error) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          error instanceof Error ? error.message : "Invalid media metadata"
        );
      }
    };

    const resolveSource = (url: string, metadata: Record<string, unknown>) =>
      resolveStoredSource(url, metadata, {
        key: "medusa_file_key",
        id: "payload_media_id",
        url: "payload_url",
      });

    const resolveThumbnail = async (
      sourceUrl: string,
      metadata: Record<string, unknown>,
      imageMappings: UploadedProductImage[]
    ): Promise<{
      thumbnailId: number | null;
      thumbnailUrl: string | null;
      medusaThumbnailKey: string | null;
    }> => {
      const matchingImage = imageMappings.find(
        (image) => image.url === sourceUrl
      );
      if (matchingImage) {
        return {
          thumbnailId: matchingImage.payloadId,
          thumbnailUrl: matchingImage.payloadUrl,
          medusaThumbnailKey: matchingImage.medusaFileKey,
        };
      }

      const {
        key: medusaThumbnailKey,
        reusableId: reusableThumbnailId,
        reusableUrl: reusableThumbnailUrl,
      } = resolveStoredSource(sourceUrl, metadata, {
        key: "medusa_thumbnail_key",
        id: "payload_thumbnail_id",
        url: "payload_thumbnail_url",
      });

      if (reusableThumbnailId !== null && reusableThumbnailUrl) {
        return {
          thumbnailId: reusableThumbnailId,
          thumbnailUrl: reusableThumbnailUrl,
          medusaThumbnailKey,
        };
      }

      const seedThumbnail = medusaThumbnailKey
        ? null
        : await uploadSeedImage({}, sourceUrl);
      const uploaded = medusaThumbnailKey
        ? await uploadOriginal(medusaThumbnailKey)
        : seedThumbnail
          ? seedThumbnail
          : await payloadService.uploadFile(sourceUrl).then((result) => ({
              id: result.doc.id,
              url: result.doc.url,
            }));
      uploadedMediaIds.push(uploaded.id);
      return {
        thumbnailId: uploaded.id,
        thumbnailUrl: uploaded.url,
        medusaThumbnailKey,
      };
    };

    for (const product of products) {
      const productImages = product.images ?? [];
      const productMetadata = product.metadata ?? {};

      const uploadResults = await Promise.allSettled(
        productImages.map(async (image): Promise<UploadedProductImage> => {
          const metadata = image.metadata ?? {};
          const { key, reusableId, reusableUrl } = resolveSource(
            image.url,
            metadata
          );

          if (reusableId !== null && reusableUrl) {
            return {
              id: image.id,
              url: image.url,
              payloadId: reusableId,
              payloadUrl: reusableUrl,
              medusaFileKey: key,
            };
          }

          const seedUpload = await uploadSeedImage(metadata, image.url);
          let uploaded: UploadedMedia;
          if (seedUpload) {
            uploaded = seedUpload;
          } else if (key) {
            uploaded = await uploadOriginal(key);
          } else {
            const result = await payloadService.uploadFile(image.url);
            uploaded = { id: result.doc.id, url: result.doc.url };
          }
          uploadedMediaIds.push(uploaded.id);

          return {
            id: image.id,
            url: image.url,
            payloadId: uploaded.id,
            payloadUrl: uploaded.url,
            medusaFileKey: key,
          };
        })
      );

      const imageMappings: UploadedProductImage[] = [];
      for (const upload of uploadResults) {
        if (upload.status === "rejected") {
          throw new MedusaError(
            MedusaError.Types.UNEXPECTED_STATE,
            `Failed to upload image for product ${product.id}: ${upload.reason}`
          );
        }
        imageMappings.push(upload.value);
      }

      let thumbnailId: number | null = null;
      let thumbnailUrl: string | null = null;
      let medusaThumbnailKey: string | null = null;
      const thumbnailCache = new Map<
        string,
        {
          thumbnailId: number | null;
          thumbnailUrl: string | null;
          medusaThumbnailKey: string | null;
        }
      >();

      if (product.thumbnail) {
        const thumbnail = await resolveThumbnail(
          product.thumbnail,
          productMetadata,
          imageMappings
        );
        thumbnailId = thumbnail.thumbnailId;
        thumbnailUrl = thumbnail.thumbnailUrl;
        medusaThumbnailKey = thumbnail.medusaThumbnailKey;
        thumbnailCache.set(product.thumbnail, thumbnail);
      }

      const variantMappings: UploadedVariantThumbnail[] = [];
      for (const variant of product.variants ?? []) {
        if (!variant.thumbnail) {
          variantMappings.push({
            id: variant.id,
            sourceThumbnailUrl: null,
            payloadThumbnailId: null,
            thumbnailUrl: null,
            medusaThumbnailKey: null,
          });
          continue;
        }
        const cached = thumbnailCache.get(variant.thumbnail);
        const thumbnail =
          cached ??
          (await resolveThumbnail(
            variant.thumbnail,
            variant.metadata ?? {},
            imageMappings
          ));
        thumbnailCache.set(variant.thumbnail, thumbnail);
        variantMappings.push({
          id: variant.id,
          sourceThumbnailUrl: variant.thumbnail,
          payloadThumbnailId: thumbnail.thumbnailId,
          thumbnailUrl: thumbnail.thumbnailUrl,
          medusaThumbnailKey: thumbnail.medusaThumbnailKey,
        });
      }

      results.push({
        productId: product.id,
        thumbnailId,
        imageIds: imageMappings.map((image) => image.payloadId),
        thumbnailUrl,
        sourceThumbnailUrl: product.thumbnail ?? null,
        medusaThumbnailKey,
        images: imageMappings,
        variants: variantMappings,
      });
    }

    return new StepResponse(results, { uploadedMediaIds });
  },
  async (compensateData, { container }) => {
    if (!compensateData) return;

    const { uploadedMediaIds } = compensateData;

    if (uploadedMediaIds.length === 0) return;

    const payloadService: PayloadModuleService =
      container.resolve(PAYLOAD_MODULE);

    await payloadService.delete("media", {
      where: {
        id: {
          in: uploadedMediaIds.join(","),
        },
      },
    });
  }
);
