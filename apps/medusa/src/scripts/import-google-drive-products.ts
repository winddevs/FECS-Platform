/**
 * Imports the BIBAE product catalog from the public Google Sheets workbook
 * into Medusa/Payload.
 *
 * Data source:
 *   - Product values: Google Visualization JSON for the business sheet.
 *   - Product images: images embedded in the same workbook (XLSX export).
 *
 * Safe by default: without IMPORT_APPLY=true the script only validates and
 * prints a plan. It never deletes or writes product data.
 *
 * Usage from apps/medusa:
 *   pnpm exec medusa exec ./src/scripts/import-google-drive-products.ts
 *
 * Environment:
 *   GOOGLE_SHEETS_SPREADSHEET_ID   workbook id (defaults to BIBAE workbook)
 *   GOOGLE_SHEETS_PRODUCT_GID      worksheet gid (default 1713021997)
 *   GOOGLE_SHEETS_PRODUCT_SHEET    worksheet name (default "Sản phẩm Kinh Doanh")
 *   IMPORT_APPLY=true              perform writes
 *   IMPORT_REPLACE_ALL=true        delete every product before import
 *   IMPORT_CONFIRM_DELETE_ALL      must equal DELETE_ALL_PRODUCTS for replace
 *   IMPORT_LIMIT=1                 import only the first N products (testing)
 *
 * Upsert mode (IMPORT_APPLY=true without IMPORT_REPLACE_ALL) replaces only the
 * handles present in the sheet and leaves unrelated products alone.
 */
import { createHash } from "node:crypto";

import type { ExecArgs } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createCollectionsWorkflow,
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  deleteProductsWorkflow,
  updateInventoryLevelsWorkflow,
  updateProductVariantsWorkflow,
} from "@medusajs/medusa/core-flows";

import {
  parseProductTable,
  parseVisualizationResponse,
  type SheetProduct,
} from "../lib/google-drive/sheet-products";
import { extractWorkbookImages } from "../lib/google-drive/workbook";
import {
  productImageMinWidth,
  productImageQualityWarning,
  readImageDimensions,
} from "../lib/media/image-quality";
import { readResponseBytesWithLimit } from "../lib/media/remote-media";
import { PAYLOAD_MODULE } from "../modules/payload";
import type PayloadModuleService from "../modules/payload/service";

const DEFAULT_SPREADSHEET_ID = "1WRmbajFTGowJ01i2Dtj-yy46eRAtHS2MCEYm_OO9hHo";
const DEFAULT_PRODUCT_GID = "1713021997";
const DEFAULT_PRODUCT_SHEET = "Sản phẩm Kinh Doanh";
const CURRENCY = "vnd";
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_WORKBOOK_BYTES = 100 * 1024 * 1024;
const MAX_TABLE_BYTES = 10 * 1024 * 1024;
const DELETE_BATCH_SIZE = 50;
const SUBSCRIBER_SETTLE_MS = 10_000;

const apply = process.env.IMPORT_APPLY === "true";
const replaceAll = process.env.IMPORT_REPLACE_ALL === "true";
const confirmation = process.env.IMPORT_CONFIRM_DELETE_ALL;
const importLimit = Number(process.env.IMPORT_LIMIT ?? "0");

if (apply && replaceAll && confirmation !== "DELETE_ALL_PRODUCTS") {
  throw new Error(
    "IMPORT_REPLACE_ALL requires IMPORT_CONFIRM_DELETE_ALL=DELETE_ALL_PRODUCTS"
  );
}

const spreadsheetId =
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID ?? DEFAULT_SPREADSHEET_ID;
const productGid = process.env.GOOGLE_SHEETS_PRODUCT_GID ?? DEFAULT_PRODUCT_GID;
const productSheet =
  process.env.GOOGLE_SHEETS_PRODUCT_SHEET ?? DEFAULT_PRODUCT_SHEET;

const fetchBytes = async (url: string, maxBytes: number): Promise<Buffer> => {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `Google Sheets download failed (${response.status}): ${url}`
    );
  }
  return readResponseBytesWithLimit(response, maxBytes);
};

const imageUrl = (
  product: SheetProduct,
  imageIndex: number,
  extension: string
): string => {
  const base = product.code.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const suffix = imageIndex === 0 ? "" : `-${imageIndex + 1}`;
  return `${base}${suffix}.${extension}`;
};

const mimeType = (extension: string): string => {
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  return "image/jpeg";
};

const describeError = (error: unknown): string => {
  if (error instanceof Error) {
    return error.stack ?? error.message;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
};

type UploadedImage = {
  id: number;
  url: string;
  hash: string;
};

export default async function importGoogleDriveProducts({
  container,
}: ExecArgs) {
  try {
    const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const productModule = container.resolve(Modules.PRODUCT);
    const salesChannelModule = container.resolve(Modules.SALES_CHANNEL);
    const fulfillmentModule = container.resolve(Modules.FULFILLMENT);
    const inventoryModule = container.resolve(Modules.INVENTORY);
    const payloadService =
      container.resolve<PayloadModuleService>(PAYLOAD_MODULE);

    const workbookUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`;
    const tableUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&gid=${encodeURIComponent(productGid)}`;

    logger.info(`Reading Google Sheet ${spreadsheetId} (${productSheet})`);
    const [workbookBytes, tableBytes] = await Promise.all([
      fetchBytes(workbookUrl, MAX_WORKBOOK_BYTES),
      fetchBytes(tableUrl, MAX_TABLE_BYTES),
    ]);
    const table = parseVisualizationResponse(tableBytes.toString("utf8"));
    const { products: parsedProducts, imageRowIndex } =
      parseProductTable(table);
    const products =
      Number.isInteger(importLimit) && importLimit > 0
        ? parsedProducts.slice(0, importLimit)
        : parsedProducts;
    const workbookImages = extractWorkbookImages(workbookBytes, productSheet);
    const expectedAnchorRow = imageRowIndex + 1;

    const imagesByProduct = new Map<
      string,
      Array<{ extension: string; data: Buffer }>
    >();
    for (const product of products) {
      const images = (workbookImages.get(product.column) ?? []).filter(
        (image) => image.row === expectedAnchorRow
      );
      if (images.length === 0) {
        throw new Error(
          `Product ${product.code} has no embedded image in ${productSheet}`
        );
      }
      imagesByProduct.set(
        product.code,
        images.map((image) => ({
          extension: image.extension,
          data: image.data,
        }))
      );
    }

    const minImageWidth = productImageMinWidth();
    let imageQualityWarnings = 0;
    for (const product of products) {
      const images = imagesByProduct.get(product.code) ?? [];
      for (const [index, image] of images.entries()) {
        const filename = imageUrl(product, index, image.extension);
        const dimensions = readImageDimensions(image.data);
        if (!dimensions) {
          imageQualityWarnings += 1;
          logger.warn(
            `${product.code} ${product.handle}: ${filename} dimensions could not be read; replace it with a JPEG, PNG or WebP image at least ${minImageWidth}px wide.`
          );
          continue;
        }
        const warning = productImageQualityWarning({
          filename,
          ...dimensions,
          minWidth: minImageWidth,
        });
        if (warning) {
          imageQualityWarnings += 1;
          logger.warn(`${product.code} ${product.handle}: ${warning}`);
        }
      }
    }
    if (imageQualityWarnings > 0) {
      logger.warn(
        `${imageQualityWarnings} product image(s) need higher-resolution replacements.`
      );
    }

    const { data: existingProducts } = await query.graph({
      entity: "product",
      fields: ["id", "handle"],
    });
    const existing = existingProducts as Array<{
      id: string;
      handle: string;
    }>;
    const importedHandles = new Set(products.map((product) => product.handle));
    const deleteTargets = replaceAll
      ? existing
      : existing.filter((product) => importedHandles.has(product.handle));

    logger.info(
      `Plan: ${products.length} products, ${deleteTargets.length} existing products to delete${
        replaceAll ? " (replace all)" : " (upsert handles from sheet)"
      }.`
    );
    for (const product of products) {
      const images = imagesByProduct.get(product.code) ?? [];
      logger.info(
        `${product.code} ${product.handle}: ${product.sizes.join("/")} @ ${product.price} VND, ${images.length} image(s)`
      );
    }

    if (!apply) {
      logger.info(
        "Dry run complete. Set IMPORT_APPLY=true to write; add IMPORT_REPLACE_ALL=true and IMPORT_CONFIRM_DELETE_ALL=DELETE_ALL_PRODUCTS to remove every existing product first."
      );
      return;
    }

    const deleteProducts = async (ids: string[]): Promise<void> => {
      try {
        await deleteProductsWorkflow(container).run({ input: { ids } });
      } catch (error) {
        const message =
          typeof (error as { message?: unknown })?.message === "string"
            ? (error as { message: string }).message
            : String(error);
        if (!message.toLowerCase().includes("reservations")) {
          throw error;
        }

        logger.warn(
          "Inventory reservations block deletion; disabling inventory management on old variants and retrying."
        );
        const { data: oldProducts } = await query.graph({
          entity: "product",
          fields: ["id", "variants.id"],
          filters: { id: ids },
        });
        const variantIds = oldProducts.flatMap((product) =>
          (product.variants ?? []).map((variant: { id: string }) => variant.id)
        );
        if (variantIds.length > 0) {
          await updateProductVariantsWorkflow(container).run({
            input: {
              product_variants: variantIds.map((id) => ({
                id,
                manage_inventory: false,
              })),
            },
          });
        }
        await deleteProductsWorkflow(container).run({ input: { ids } });
      }
    };

    const channels = await salesChannelModule.listSalesChannels({});
    const channel =
      channels.find((item) => item.name === "Webshop") ?? channels[0];
    if (!channel) {
      throw new Error("No sales channel found.");
    }
    logger.info(`Using sales channel: ${channel.name} (${channel.id})`);
    const shippingProfiles = await fulfillmentModule.listShippingProfiles({});
    const shippingProfile =
      shippingProfiles.find((profile) => profile.type === "default") ??
      shippingProfiles[0];
    if (!shippingProfile) {
      throw new Error("No shipping profile found.");
    }
    logger.info(
      `Using shipping profile: ${shippingProfile.name} (${shippingProfile.id})`
    );
    const { data: stockLocations } = await query.graph({
      entity: "stock_location",
      fields: ["id", "name"],
    });
    const stockLocation = stockLocations[0];
    if (!stockLocation) {
      throw new Error("Stock location not found.");
    }

    const collectionsByHandle = new Map<
      string,
      { id: string; title: string }
    >();
    for (const product of products) {
      if (collectionsByHandle.has(product.collection)) {
        continue;
      }
      const handle = product.collection
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      let [collection] = await productModule.listProductCollections({ handle });
      if (!collection) {
        const { result } = await createCollectionsWorkflow(container).run({
          input: {
            collections: [{ title: product.collection, handle }],
          },
        });
        collection = result[0];
      }
      collectionsByHandle.set(product.collection, {
        id: collection.id,
        title: product.collection,
      });
    }

    const uploadedByProduct = new Map<string, UploadedImage[]>();
    for (const product of products) {
      const images = imagesByProduct.get(product.code) ?? [];
      const uploaded: UploadedImage[] = [];
      for (const [index, image] of images.entries()) {
        const filename = imageUrl(product, index, image.extension);
        const result = await payloadService.uploadBuffer(
          image.data,
          filename,
          mimeType(image.extension)
        );
        uploaded.push({
          id: result.doc.id,
          url: result.doc.url,
          hash: createHash("sha256").update(image.data).digest("hex"),
        });
      }
      uploadedByProduct.set(product.code, uploaded);
    }

    const { data: existingInventoryItems } = await query.graph({
      entity: "inventory_item",
      fields: ["id", "sku"],
    });
    const usedSkus = new Set(
      existingInventoryItems
        .map((item) => item.sku)
        .filter((sku): sku is string => typeof sku === "string")
    );
    const skuByProductSize = new Map<string, string>();
    const allocateSku = (code: string, size: string): string => {
      const base = `${code}-${size}`;
      let candidate = base;
      let suffix = 2;
      while (usedSkus.has(candidate)) {
        candidate = `${base}-v${suffix}`;
        suffix += 1;
      }
      usedSkus.add(candidate);
      if (candidate !== base) {
        logger.warn(
          `SKU ${base} is still reserved by old inventory; using ${candidate}`
        );
      }
      return candidate;
    };

    for (
      let index = 0;
      index < deleteTargets.length;
      index += DELETE_BATCH_SIZE
    ) {
      const ids = deleteTargets
        .slice(index, index + DELETE_BATCH_SIZE)
        .map((product) => product.id);
      await deleteProducts(ids);
      logger.info(
        `Deleted ${Math.min(index + DELETE_BATCH_SIZE, deleteTargets.length)}/${deleteTargets.length} existing products`
      );
    }

    const productsToCreate = products.map((product) => {
      const uploaded = uploadedByProduct.get(product.code) ?? [];
      const collection = collectionsByHandle.get(product.collection);
      if (!collection || uploaded.length === 0) {
        throw new Error(`Missing prepared data for ${product.code}`);
      }
      const images = uploaded.map((image) => ({
        url: image.url,
        metadata: {
          payload_media_id: image.id,
          payload_url: image.url,
          source_image_hash: image.hash,
        },
      }));
      return {
        title: product.title,
        handle: product.handle,
        subtitle: `${product.styleName} · ${product.collection}`,
        description: product.description,
        material: [product.material, product.materialDetail]
          .filter(Boolean)
          .join(" — "),
        status: ProductStatus.PUBLISHED,
        thumbnail: uploaded[0].url,
        images,
        collection_id: collection.id,
        shipping_profile_id: shippingProfile.id,
        sales_channels: [{ id: channel.id }],
        metadata: {
          brand: "BIBAE STUDIOS",
          product_code: product.code,
          collection: product.collection,
          color: product.color,
          material: product.material,
          material_detail: product.materialDetail,
          source: "google-drive",
          source_spreadsheet_id: spreadsheetId,
          source_sheet: productSheet,
        },
        options: [{ title: "Size", values: product.sizes }],
        variants: product.sizes.map((size) => {
          const sku = allocateSku(product.code, size);
          skuByProductSize.set(`${product.code}|${size}`, sku);
          return {
            title: size,
            sku,
            manage_inventory: true,
            options: { Size: size },
            prices: [{ amount: product.price, currency_code: CURRENCY }],
          };
        }),
      };
    });

    await createProductsWorkflow(container).run({
      input: { products: productsToCreate },
    });
    logger.info(`Created ${productsToCreate.length} products`);

    const { data: importedProducts } = await query.graph({
      entity: "product",
      fields: ["id", "variants.id", "variants.sku", "variants.inventory.id"],
      filters: { handle: [...importedHandles] },
    });
    const inventoryItemBySku = new Map<string, string>();
    for (const product of importedProducts) {
      for (const variant of product.variants ?? []) {
        if (typeof variant.sku !== "string") {
          continue;
        }
        for (const inventoryItem of variant.inventory ?? []) {
          if (inventoryItem?.id) {
            inventoryItemBySku.set(variant.sku, inventoryItem.id);
          }
        }
      }
    }

    const creates: Array<{
      inventory_item_id: string;
      location_id: string;
      stocked_quantity: number;
    }> = [];
    const updates: Array<{
      id: string;
      inventory_item_id: string;
      location_id: string;
      stocked_quantity: number;
    }> = [];

    for (const product of products) {
      for (const size of product.sizes) {
        const sku =
          skuByProductSize.get(`${product.code}|${size}`) ??
          `${product.code}-${size}`;
        const inventoryItemId = inventoryItemBySku.get(sku);
        if (!inventoryItemId) {
          logger.warn(`No inventory item found for ${sku}; skipping stock.`);
          continue;
        }
        const [level] = await inventoryModule.listInventoryLevels({
          inventory_item_id: inventoryItemId,
          location_id: stockLocation.id,
        });
        const stockedQuantity = product.stock[size] ?? 0;
        if (level) {
          updates.push({
            id: level.id,
            inventory_item_id: inventoryItemId,
            location_id: stockLocation.id,
            stocked_quantity: stockedQuantity,
          });
        } else {
          creates.push({
            inventory_item_id: inventoryItemId,
            location_id: stockLocation.id,
            stocked_quantity: stockedQuantity,
          });
        }
      }
    }

    if (creates.length > 0) {
      await createInventoryLevelsWorkflow(container).run({
        input: { inventory_levels: creates },
      });
    }
    if (updates.length > 0) {
      await updateInventoryLevelsWorkflow(container).run({
        input: { updates },
      });
    }

    logger.info(
      `Imported ${products.length} products; ${creates.length} inventory levels created, ${updates.length} updated. Waiting for Payload/search subscribers...`
    );
    await new Promise((resolve) => setTimeout(resolve, SUBSCRIBER_SETTLE_MS));
  } catch (error) {
    const detail = describeError(error);
    console.error("Google Drive import failed:", detail);
    throw new Error(`Google Drive import failed: ${detail}`);
  }
}
