import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";

import type { ProductMediaMapping } from "../lib/media/product-media-updates";
import { backfillProductMediaWorkflow } from "../workflows/backfill-product-media";

const BATCH_SIZE = 50;
const PAGE_SIZE = 500;
const URL_UPDATE_BATCH_SIZE = 500;

type KnexLike = {
  (table: string): {
    whereIn: (
      column: string,
      values: string[]
    ) => {
      update: (values: Record<string, unknown>) => Promise<number>;
    };
  };
  raw: (sql: string, bindings: string[]) => unknown;
  fn: { now: () => unknown };
};

type ProductRow = {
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

const hasPayloadReference = (metadata?: Record<string, unknown> | null) =>
  Boolean(metadata && metadata.payload_media_id);

/**
 * Copies every Medusa product original to Payload and points the product at
 * the protected derivatives. Safe to run repeatedly: media already recorded
 * in metadata is reused.
 *
 * Cart and order line items keep the thumbnail they were created with, so the
 * same old-URL -> protected-URL map is applied to them after the products.
 *
 *   npx medusa exec ./src/scripts/backfill-product-media.js
 *   MEDUSA_MEDIA_BACKFILL_DRY_RUN=true npx medusa exec ./src/scripts/backfill-product-media.js
 */
export default async function backfillProductMedia({
  container,
  args,
}: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const dryRun =
    process.env.MEDUSA_MEDIA_BACKFILL_DRY_RUN === "true" ||
    Boolean(args?.includes("--dry-run"));

  const products: ProductRow[] = [];
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const { data } = await query.graph({
      entity: "product",
      fields: [
        "id",
        "thumbnail",
        "metadata",
        "images.id",
        "images.url",
        "images.metadata",
        "variants.id",
        "variants.thumbnail",
        "variants.metadata",
      ],
      pagination: { skip, take: PAGE_SIZE, order: { id: "ASC" } },
    });
    const page = data as ProductRow[];
    products.push(...page);
    if (page.length < PAGE_SIZE) {
      break;
    }
  }

  const pending = products.filter(
    (product) =>
      product.images?.some((image) => !hasPayloadReference(image.metadata)) ||
      Boolean(product.thumbnail && !product.metadata?.payload_thumbnail_id) ||
      product.variants?.some(
        (variant) =>
          variant.thumbnail && !variant.metadata?.payload_thumbnail_id
      )
  );

  logger.info(
    `[backfill-product-media] ${products.length} products, ${pending.length} need media migration${
      dryRun ? " (dry run)" : ""
    }`
  );

  if (dryRun) {
    return;
  }

  const urlMap = new Map<string, string>();
  const addUrlMapping = (from: string | null, to: string | null) => {
    if (from && to && from !== to) {
      urlMap.set(from, to);
    }
  };

  const ids = products.map((product) => product.id);
  for (let index = 0; index < ids.length; index += BATCH_SIZE) {
    const batch = ids.slice(index, index + BATCH_SIZE);
    const { result } = await backfillProductMediaWorkflow(container).run({
      input: { product_ids: batch },
    });
    for (const mapping of result.mappings as ProductMediaMapping[]) {
      addUrlMapping(mapping.sourceThumbnailUrl, mapping.thumbnailUrl);
      for (const image of mapping.images) {
        addUrlMapping(image.url, image.payloadUrl);
      }
      for (const variant of mapping.variants) {
        addUrlMapping(variant.sourceThumbnailUrl, variant.thumbnailUrl);
      }
    }
    logger.info(
      `[backfill-product-media] ${Math.min(index + BATCH_SIZE, ids.length)}/${ids.length}`
    );
  }

  if (urlMap.size) {
    const db = container.resolve<KnexLike>(
      ContainerRegistrationKeys.PG_CONNECTION
    );
    const entries = [...urlMap.entries()];
    for (
      let index = 0;
      index < entries.length;
      index += URL_UPDATE_BATCH_SIZE
    ) {
      const chunk = entries.slice(index, index + URL_UPDATE_BATCH_SIZE);
      const oldUrls = chunk.map(([oldUrl]) => oldUrl);
      const caseSql = chunk.map(() => "WHEN ? THEN ?").join(" ");
      const bindings = chunk.flatMap(([oldUrl, newUrl]) => [oldUrl, newUrl]);
      for (const table of ["cart_line_item", "order_line_item"]) {
        await db(table)
          .whereIn("thumbnail", oldUrls)
          .update({
            thumbnail: db.raw(
              `CASE thumbnail ${caseSql} ELSE thumbnail END`,
              bindings
            ),
            updated_at: db.fn.now(),
          });
      }
    }
    logger.info(
      `[backfill-product-media] updated cart/order thumbnails for ${urlMap.size} URLs`
    );
  }

  logger.info("[backfill-product-media] done");
}
