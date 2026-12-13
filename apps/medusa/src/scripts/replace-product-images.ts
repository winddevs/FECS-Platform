/**
 * Replaces product images with higher-resolution versions of the same photo.
 *
 * For each entry of `<REPLACE_IMAGES_DIR>/mapping.json`:
 *   1. finds the Medusa product whose image is backed by Payload media `media`,
 *   2. uploads the file to Payload (the protection engine watermarks it),
 *   3. points the product image, thumbnail and matching variant thumbnails at
 *      the new media in one Medusa update, which the existing product.updated
 *      subscriber then syncs to Payload.
 *
 * The old Payload media are never deleted: carts and orders keep the URL they
 * were created with, and the log written at the end is enough to roll back.
 *
 * Safe by default: without REPLACE_APPLY=true nothing is uploaded or changed.
 *
 *   mapping.json: [{ "media": 44, "file": "bb-2-2048.jpg" }, ...]
 *
 * Environment:
 *   REPLACE_IMAGES_DIR     directory holding mapping.json and the images
 *                          (default /product-images)
 *   REPLACE_APPLY=true     perform the changes
 *   REPLACE_ONLY=44,45     only these current media ids
 *   REPLACE_LIMIT=1        stop after N entries (canary)
 *   REPLACE_ROLLBACK_FILE  log written by a previous run; restores the old media
 *
 *   npx medusa exec ./src/scripts/replace-product-images.js
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows";

import {
  productImageMinWidth,
  productImageQualityWarning,
  readImageDimensions,
} from "../lib/media/image-quality";
import { contentTypeForFilename } from "../lib/media/medusa-media";
import type { ProductMediaSource } from "../lib/media/product-media-updates";
import {
  buildImageReplacement,
  imageForMedia,
  productsUsingMedia,
} from "../lib/media/replace-product-image";
import { PAYLOAD_MODULE } from "../modules/payload";
import type PayloadModuleService from "../modules/payload/service";

const DEFAULT_DIR = "/product-images";
const SYNC_WAIT_MS = 90_000;
const SYNC_POLL_MS = 3_000;
const ACCEPTED_PROTECTION = new Set(["protected", "visible_only"]);

type MappingEntry = { media: number; file: string };

type LogEntry = {
  productId: string;
  handle: string | null;
  oldMediaId: number;
  oldUrl: string;
  oldHash: string | null;
  newMediaId: number;
  newUrl: string;
  newHash: string;
  protectionStatus: string;
};

type ProductRow = ProductMediaSource & { handle?: string | null };

const parseIdList = (value: string | undefined): Set<number> | null => {
  if (!value?.trim()) return null;
  const ids = value
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
  return new Set(ids);
};

const readMapping = async (dir: string): Promise<MappingEntry[]> => {
  const raw: unknown = JSON.parse(
    await readFile(path.join(dir, "mapping.json"), "utf8")
  );
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("mapping.json must be a non-empty array");
  }
  return raw.map((entry, index) => {
    const media = Number((entry as MappingEntry)?.media);
    const file = (entry as MappingEntry)?.file;
    if (!Number.isInteger(media) || media <= 0) {
      throw new Error(`mapping.json[${index}]: "media" must be a media id`);
    }
    if (typeof file !== "string" || path.basename(file) !== file) {
      throw new Error(`mapping.json[${index}]: "file" must be a bare filename`);
    }
    return { media, file };
  });
};

export default async function replaceProductImages({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const payloadService =
    container.resolve<PayloadModuleService>(PAYLOAD_MODULE);

  const apply = process.env.REPLACE_APPLY === "true";
  const dir = process.env.REPLACE_IMAGES_DIR ?? DEFAULT_DIR;
  const only = parseIdList(process.env.REPLACE_ONLY);
  const limit = Number(process.env.REPLACE_LIMIT);
  const rollbackFile = process.env.REPLACE_ROLLBACK_FILE;
  const minWidth = productImageMinWidth();

  logger.info(
    `Product image replacement (${rollbackFile ? "rollback" : "replace"}, ${apply ? "APPLY" : "dry run"})`
  );

  const { data } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "handle",
      "thumbnail",
      "metadata",
      "images.id",
      "images.url",
      "images.metadata",
      "variants.id",
      "variants.thumbnail",
      "variants.metadata",
    ],
  });
  const products = data as unknown as ProductRow[];

  const describeProducts = () =>
    products
      .map(
        (product) =>
          `${product.handle ?? product.id}: media ${(product.images ?? [])
            .map((image) => image.metadata?.payload_media_id ?? "none")
            .join(",")}`
      )
      .join("\n  ");

  const applyUpdate = async (
    update: NonNullable<ReturnType<typeof buildImageReplacement>>
  ) => {
    await updateProductsWorkflow(container).run({
      input: { products: [update] } as never,
    });
  };

  /**
   * The Payload product is updated by the product.updated subscriber, which
   * runs after this script has written to Medusa. The storefront reads the
   * Payload relation first, so wait until it shows the expected media.
   * Returns the labels of products that did not catch up in time.
   */
  const waitForPayloadSync = async (
    expected: Array<{ productId: string; label: string; mediaId: number }>
  ): Promise<string[]> => {
    const pending = new Map(expected.map((item) => [item.productId, item]));
    const deadline = Date.now() + SYNC_WAIT_MS;
    while (pending.size > 0 && Date.now() < deadline) {
      // Snapshot the entries: confirmed products are deleted while iterating.
      for (const [productId, item] of Array.from(pending.entries())) {
        const result = await payloadService.find("products", {
          where: { medusa_id: { equals: productId } },
          depth: 0,
          limit: 1,
        });
        const doc = result.docs[0] as unknown as
          | { thumbnail?: number | { id: number } | null }
          | undefined;
        const thumbnail =
          doc && typeof doc.thumbnail === "object"
            ? doc.thumbnail?.id
            : doc?.thumbnail;
        if (thumbnail === item.mediaId) pending.delete(productId);
      }
      if (pending.size > 0) {
        await new Promise((resolve) => setTimeout(resolve, SYNC_POLL_MS));
      }
    }
    logger.info(
      `Payload thumbnails in sync: ${expected.length - pending.size}/${expected.length}`
    );
    return Array.from(pending.values()).map(
      (item) =>
        `${item.label}: Payload does not show media ${item.mediaId} after ${SYNC_WAIT_MS / 1000}s`
    );
  };

  // ---- rollback -----------------------------------------------------------
  if (rollbackFile) {
    const entries = JSON.parse(
      await readFile(rollbackFile, "utf8")
    ) as LogEntry[];
    const restoredItems: Array<{
      productId: string;
      label: string;
      mediaId: number;
    }> = [];
    for (const entry of entries) {
      const product = products.find((row) => row.id === entry.productId);
      if (!product || !imageForMedia(product, entry.newMediaId)) {
        logger.warn(
          `${entry.handle ?? entry.productId}: media ${entry.newMediaId} is not in use, skipping`
        );
        continue;
      }
      const update = buildImageReplacement(product, entry.newMediaId, {
        payloadId: entry.oldMediaId,
        payloadUrl: entry.oldUrl,
        sourceHash: entry.oldHash ?? "",
      });
      logger.info(
        `${entry.handle ?? entry.productId}: media ${entry.newMediaId} -> ${entry.oldMediaId}${apply ? "" : " (dry run)"}`
      );
      if (apply && update) {
        await applyUpdate(update);
        restoredItems.push({
          productId: entry.productId,
          label: entry.handle ?? entry.productId,
          mediaId: entry.oldMediaId,
        });
      }
    }
    const notSynced = await waitForPayloadSync(restoredItems);
    logger.info(
      `Rollback finished: ${restoredItems.length} product(s) restored`
    );
    if (notSynced.length > 0) {
      throw new Error(`Problems:\n  ${notSynced.join("\n  ")}`);
    }
    return;
  }

  // ---- replace ------------------------------------------------------------
  let mapping = await readMapping(dir);
  if (only) mapping = mapping.filter((entry) => only.has(entry.media));
  if (Number.isInteger(limit) && limit > 0) mapping = mapping.slice(0, limit);
  if (mapping.length === 0) {
    throw new Error("Nothing to do: no mapping entry matches the filters");
  }

  const log: LogEntry[] = [];
  const failures: string[] = [];

  for (const entry of mapping) {
    const label = `media ${entry.media} <- ${entry.file}`;
    let uploadedId: number | null = null;
    try {
      const matches = productsUsingMedia(products, entry.media);
      if (matches.length !== 1) {
        throw new Error(
          `${matches.length} products use media ${entry.media} (expected 1). Products:\n  ${describeProducts()}`
        );
      }
      const product = matches[0] as ProductRow;
      const image = imageForMedia(product, entry.media);
      if (!image) {
        throw new Error(`product ${product.id} has no single image for it`);
      }

      const bytes = await readFile(path.join(dir, entry.file));
      const hash = createHash("sha256").update(bytes).digest("hex");
      const dimensions = readImageDimensions(bytes);
      if (!dimensions) {
        throw new Error("cannot read the image dimensions");
      }
      const warning = productImageQualityWarning({
        filename: entry.file,
        ...dimensions,
        minWidth,
      });
      if (warning) {
        throw new Error(warning);
      }
      if (image.metadata?.source_image_hash === hash) {
        logger.info(`${label}: already in place, skipping`);
        continue;
      }

      logger.info(
        `${label}: ${product.handle ?? product.id}, ${dimensions.width}x${dimensions.height}, ${(bytes.length / 1e6).toFixed(1)} MB`
      );
      if (!apply) continue;

      const uploaded = (await payloadService.uploadBuffer(
        bytes,
        entry.file,
        contentTypeForFilename(entry.file)
      )) as { doc: { id: number; url: string; protectionStatus?: string } };
      uploadedId = uploaded.doc.id;
      const status = uploaded.doc.protectionStatus ?? "unknown";
      if (!ACCEPTED_PROTECTION.has(status)) {
        throw new Error(
          `new media ${uploadedId} is ${status}, not publishable`
        );
      }

      const update = buildImageReplacement(product, entry.media, {
        payloadId: uploaded.doc.id,
        payloadUrl: uploaded.doc.url,
        sourceHash: hash,
      });
      if (!update) {
        throw new Error("nothing to update");
      }
      await applyUpdate(update);
      uploadedId = null;

      log.push({
        productId: product.id,
        handle: product.handle ?? null,
        oldMediaId: entry.media,
        oldUrl: image.url,
        oldHash:
          typeof image.metadata?.source_image_hash === "string"
            ? image.metadata.source_image_hash
            : null,
        newMediaId: uploaded.doc.id,
        newUrl: uploaded.doc.url,
        newHash: hash,
        protectionStatus: status,
      });
      logger.info(`${label}: replaced by media ${uploaded.doc.id} (${status})`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${label}: ${message}`);
      logger.error(`${label}: ${message}`);
      if (uploadedId !== null) {
        // The upload succeeded but the product was not updated: remove the
        // new media so nothing is left behind.
        try {
          await payloadService.delete("media", {
            where: { id: { in: String(uploadedId) } },
          });
          logger.warn(`${label}: removed the unused new media ${uploadedId}`);
        } catch (cleanupError) {
          logger.error(
            `${label}: could not remove media ${uploadedId}: ${String(cleanupError)}`
          );
        }
      }
    }
  }

  if (apply && log.length > 0) {
    const logPath = path.join(dir, `replace-log-${Date.now()}.json`);
    try {
      await writeFile(logPath, JSON.stringify(log, null, 2));
      logger.info(`Rollback log written to ${logPath}`);
    } catch {
      logger.warn("Could not write the log file; copy the JSON below instead");
    }
    // eslint-disable-next-line no-console
    console.log(`REPLACE_LOG ${JSON.stringify(log)}`);

    failures.push(
      ...(await waitForPayloadSync(
        log.map((item) => ({
          productId: item.productId,
          label: item.handle ?? item.productId,
          mediaId: item.newMediaId,
        }))
      ))
    );
  }

  logger.info(
    `${apply ? "Replaced" : "Would replace"} ${apply ? log.length : mapping.length - failures.length} of ${mapping.length}; ${failures.length} problem(s)`
  );
  if (failures.length > 0) {
    throw new Error(`Problems:\n  ${failures.join("\n  ")}`);
  }
}
