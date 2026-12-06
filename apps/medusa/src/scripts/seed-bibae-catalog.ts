import { existsSync } from "node:fs";
import { join } from "node:path";

import type {
  CreatePromotionDTO,
  ExecArgs,
  UpdatePromotionDTO,
} from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createCollectionsWorkflow,
  createInventoryLevelsWorkflow,
  createProductCategoriesWorkflow,
  createProductsWorkflow,
  createPromotionsWorkflow,
  deleteProductCategoriesWorkflow,
  updateInventoryLevelsWorkflow,
  updateProductCategoriesWorkflow,
  updateProductVariantsWorkflow,
  updateProductsWorkflow,
  updatePromotionsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows";

import {
  BIBAE_INVOICE_DISCOUNT_FLAG,
  BIBAE_INVOICE_DISCOUNTS,
  type BibaeInvoiceDiscount,
} from "../lib/bibae/invoice-discounts";
import {
  BIBAE_BRAND_NAME,
  BIBAE_CARE_GUIDES,
  BIBAE_CATEGORIES,
  BIBAE_COLLECTION,
  BIBAE_PRODUCTS,
  BIBAE_SIZE_GUIDE,
  BIBAE_SIZE_NOTE,
  type BibaeProduct,
} from "./bibae-catalog";

/**
 * Import the BIBAE STUDIOS "IN BETWEEN" catalogue into an initialized store.
 *
 *   pnpm --filter medusa seed:bibae
 *
 * Set ARCHIVE_LEGACY_DEMO=true to hide the two generic products created by
 * seed-fashion-demo.ts. The script is idempotent: products are matched by
 * handle, variants by SKU and inventory levels by item/location.
 *
 * Product photos live in seed-assets/in-between (outside the public web
 * root). They are uploaded directly to Payload, where the media pipeline
 * applies the BIBAE watermark before anything is exposed publicly.
 */
const CURRENCY = "vnd";
const LEGACY_DEMO_HANDLES = [
  "basic-tee-black",
  "made-to-order-blazer-navy",
] as const;
/** Categories created by the original Medusa starter seed. */
const LEGACY_DEMO_CATEGORY_HANDLES = [
  "shirts",
  "sweatshirts",
  "pants",
  "merch",
] as const;

type ExistingProduct = {
  id: string;
  handle: string;
  variants?: { id: string; sku?: string | null }[];
};

const catalog: readonly BibaeProduct[] = BIBAE_PRODUCTS;

const seedImageFile = (product: BibaeProduct): string => {
  const filePath = join(
    process.cwd(),
    "seed-assets",
    "in-between",
    product.imageFile
  );
  if (!existsSync(filePath)) {
    throw new Error(`Missing seed image for ${product.code}: ${filePath}`);
  }
  return product.imageFile;
};

const seedImageReference = (product: BibaeProduct): string =>
  `https://bibae-seed.local/in-between/${product.imageFile}`;

const productMetadata = (product: BibaeProduct) => ({
  brand: BIBAE_BRAND_NAME,
  product_code: product.code,
  style_name: product.styleName,
  collection: BIBAE_COLLECTION.title,
  color: product.color,
  material: product.material,
  ...(product.materialDetail
    ? { material_detail: product.materialDetail }
    : {}),
  ...(product.fit ? { fit: product.fit } : {}),
  ...(product.design ? { design: product.design } : {}),
  ...(product.gift ? { gift: product.gift } : {}),
  ...(product.model ? { model_info: product.model } : {}),
  care_instructions: BIBAE_CARE_GUIDES[product.care].join("\n"),
  size_note: BIBAE_SIZE_NOTE,
  size_chart: JSON.stringify(BIBAE_SIZE_GUIDE),
});

const invoicePromotionRules = (discount: BibaeInvoiceDiscount) => [
  {
    attribute: `metadata.${BIBAE_INVOICE_DISCOUNT_FLAG}`,
    operator: "eq" as const,
    values: ["true"],
  },
  {
    attribute: "original_item_total",
    operator: "gte" as const,
    values: [String(discount.minimum)],
  },
  ...(discount.maximum === null
    ? []
    : [
        {
          attribute: "original_item_total",
          operator: "lt" as const,
          values: [String(discount.maximum)],
        },
      ]),
];

const invoicePromotionData = (
  discount: BibaeInvoiceDiscount
): CreatePromotionDTO => ({
  code: discount.code,
  type: "standard",
  status: "active",
  is_automatic: true,
  application_method: {
    type: "percentage",
    target_type: "order",
    allocation: "across",
    value: discount.percentage,
    currency_code: CURRENCY,
  },
  rules: invoicePromotionRules(discount),
});

const ensureProductCategories = async (
  container: ExecArgs["container"]
): Promise<Map<string, { id: string; handle: string }>> => {
  const productModule = container.resolve(Modules.PRODUCT);
  const categoryHandles = BIBAE_CATEGORIES.map((category) => category.handle);
  const existing = await productModule.listProductCategories(
    { handle: categoryHandles },
    {
      select: [
        "id",
        "handle",
        "name",
        "description",
        "rank",
        "is_active",
        "is_internal",
      ],
    }
  );
  const existingByHandle = new Map(
    existing.map((category) => [category.handle, category])
  );

  const missing = BIBAE_CATEGORIES.filter(
    (category) => !existingByHandle.has(category.handle)
  );
  if (missing.length > 0) {
    await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: missing.map((category) => ({
          name: category.name,
          handle: category.handle,
          description: category.description,
          rank: category.rank,
          is_active: true,
          is_internal: false,
        })),
      },
    });
  }

  for (const category of BIBAE_CATEGORIES) {
    const current = existingByHandle.get(category.handle);
    if (
      current &&
      (current.name !== category.name ||
        current.description !== category.description ||
        current.rank !== category.rank ||
        !current.is_active ||
        current.is_internal)
    ) {
      await updateProductCategoriesWorkflow(container).run({
        input: {
          selector: { id: current.id },
          update: {
            name: category.name,
            description: category.description,
            rank: category.rank,
            is_active: true,
            is_internal: false,
          },
        },
      });
    }
  }

  const categories = await productModule.listProductCategories(
    { handle: categoryHandles },
    { select: ["id", "handle"] }
  );

  return new Map(
    categories.map((category) => [
      category.handle,
      { id: category.id, handle: category.handle },
    ])
  );
};

const removeLegacyDemoCategories = async (
  container: ExecArgs["container"]
): Promise<number> => {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const productModule = container.resolve(Modules.PRODUCT);
  const legacy = await productModule.listProductCategories(
    { handle: [...LEGACY_DEMO_CATEGORY_HANDLES] },
    { select: ["id", "handle"], relations: ["products"] }
  );
  const empty = legacy.filter(
    (category) => (category.products?.length ?? 0) === 0
  );

  if (empty.length > 0) {
    await deleteProductCategoriesWorkflow(container).run({
      input: empty.map((category) => category.id),
    });
  }

  for (const category of legacy) {
    if ((category.products?.length ?? 0) > 0) {
      logger.warn(
        `Legacy category ${category.handle} still has products; leaving it unchanged.`
      );
    }
  }

  return empty.length;
};

const ensureInvoicePromotions = async (
  container: ExecArgs["container"]
): Promise<{ created: number; updated: number }> => {
  const promotionModule = container.resolve(Modules.PROMOTION);
  const codes = BIBAE_INVOICE_DISCOUNTS.map((discount) => discount.code);
  const existing = await promotionModule.listPromotions({ code: codes });
  const existingByCode = new Map(
    existing.flatMap((promotion) =>
      promotion.code ? [[promotion.code, promotion] as const] : []
    )
  );

  const toCreate: CreatePromotionDTO[] = [];
  const toUpdate: UpdatePromotionDTO[] = [];

  for (const discount of BIBAE_INVOICE_DISCOUNTS) {
    const data = invoicePromotionData(discount);
    const current = existingByCode.get(discount.code);
    if (!current) {
      toCreate.push(data);
      continue;
    }
    toUpdate.push({
      id: current.id,
      status: "active",
      is_automatic: true,
      application_method: data.application_method,
    });
  }

  if (toCreate.length > 0) {
    await createPromotionsWorkflow(container).run({
      input: { promotionsData: toCreate },
    });
  }
  if (toUpdate.length > 0) {
    await updatePromotionsWorkflow(container).run({
      input: { promotionsData: toUpdate },
    });
  }

  return { created: toCreate.length, updated: toUpdate.length };
};

export default async function seedBibaeCatalog({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const productModule = container.resolve(Modules.PRODUCT);
  const salesChannelModule = container.resolve(Modules.SALES_CHANNEL);
  const storeModule = container.resolve(Modules.STORE);
  const fulfillmentModule = container.resolve(Modules.FULFILLMENT);
  const inventoryModule = container.resolve(Modules.INVENTORY);

  const [store] = await storeModule.listStores();
  if (!store) {
    throw new Error("No Medusa store found. Run the base store seed first.");
  }

  const [channel] = await salesChannelModule.listSalesChannels({
    name: "Webshop",
  });
  if (!channel) {
    throw new Error(
      "Sales channel 'Webshop' not found. Run seed-fashion-demo.ts first."
    );
  }

  const [shippingProfile] = await fulfillmentModule.listShippingProfiles({
    type: "default",
  });
  if (!shippingProfile) {
    throw new Error(
      "Default shipping profile not found. Run seed-fashion-demo.ts first."
    );
  }

  const { data: stockLocations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name"],
  });
  const stockLocation = stockLocations[0];
  if (!stockLocation) {
    throw new Error(
      "Stock location not found. Run seed-fashion-demo.ts first."
    );
  }

  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: { name: BIBAE_BRAND_NAME },
    },
  });

  const invoicePromotions = await ensureInvoicePromotions(container);
  const categoriesByHandle = await ensureProductCategories(container);
  const removedLegacyCategories = await removeLegacyDemoCategories(container);

  let [collection] = await productModule.listProductCollections({
    handle: BIBAE_COLLECTION.handle,
  });
  if (!collection) {
    const { result } = await createCollectionsWorkflow(container).run({
      input: {
        collections: [
          {
            title: BIBAE_COLLECTION.title,
            handle: BIBAE_COLLECTION.handle,
          },
        ],
      },
    });
    collection = result[0];
  }

  const handles = catalog.map((product) => product.handle);
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "variants.id", "variants.sku"],
    filters: { handle: handles },
  });
  const existingProducts = data as ExistingProduct[];
  const existingByHandle = new Map(
    existingProducts.map((product) => [product.handle, product])
  );

  const sharedProductFields = (
    product: BibaeProduct,
    includeImages: boolean
  ) => {
    const imageReference = includeImages ? seedImageReference(product) : null;
    return {
      title: product.title,
      handle: product.handle,
      subtitle: `${product.styleName} · ${BIBAE_COLLECTION.title}`,
      description: product.description,
      material: [product.material, product.materialDetail]
        .filter(Boolean)
        .join(" — "),
      status: ProductStatus.PUBLISHED,
      ...(imageReference
        ? {
            thumbnail: imageReference,
            images: [
              {
                url: imageReference,
                metadata: { seed_image_file: seedImageFile(product) },
              },
            ],
          }
        : {}),
      collection_id: collection.id,
      category_ids: [categoriesByHandle.get(product.categoryHandle)!.id],
      shipping_profile_id: shippingProfile.id,
      sales_channels: [{ id: channel.id }],
      metadata: productMetadata(product),
    };
  };

  const newProducts = catalog.filter(
    (product) => !existingByHandle.has(product.handle)
  );
  if (newProducts.length > 0) {
    await createProductsWorkflow(container).run({
      input: {
        products: newProducts.map((product) => ({
          ...sharedProductFields(product, true),
          options: [{ title: "Size", values: [...product.sizes] }],
          variants: product.sizes.map((size) => ({
            title: size,
            sku: `${product.code}-${size}`,
            manage_inventory: true,
            options: { Size: size },
            prices: [{ amount: product.price, currency_code: CURRENCY }],
          })),
        })),
      },
    });
  }

  const productsToUpdate = catalog.filter((product) =>
    existingByHandle.has(product.handle)
  );
  if (productsToUpdate.length > 0) {
    await updateProductsWorkflow(container).run({
      input: {
        products: productsToUpdate.map((product) => ({
          id: existingByHandle.get(product.handle)!.id,
          ...sharedProductFields(product, false),
        })),
      },
    });

    const variantUpdates = productsToUpdate.flatMap((product) => {
      const existing = existingByHandle.get(product.handle)!;
      return product.sizes.flatMap((size) => {
        const sku = `${product.code}-${size}`;
        const variant = existing.variants?.find((item) => item.sku === sku);
        if (!variant) {
          logger.warn(
            `Variant ${sku} is missing on ${product.handle}; recreate it from the seed if needed.`
          );
          return [];
        }
        return [
          {
            id: variant.id,
            title: size,
            sku,
            manage_inventory: true,
            prices: [{ amount: product.price, currency_code: CURRENCY }],
          },
        ];
      });
    });

    if (variantUpdates.length > 0) {
      await updateProductVariantsWorkflow(container).run({
        input: { product_variants: variantUpdates },
      });
    }
  }

  const { data: inventoryItems } = await query.graph({
    entity: "inventory_item",
    fields: ["id", "sku"],
  });
  const inventoryItemBySku = new Map<string, string>();
  for (const item of inventoryItems) {
    if (typeof item.sku === "string" && item.sku.length > 0) {
      inventoryItemBySku.set(item.sku, item.id);
    }
  }

  const inventoryCreates: {
    inventory_item_id: string;
    location_id: string;
    stocked_quantity: number;
  }[] = [];
  const inventoryUpdates: {
    id: string;
    inventory_item_id: string;
    location_id: string;
    stocked_quantity: number;
  }[] = [];

  for (const product of catalog) {
    for (const size of product.sizes) {
      const sku = `${product.code}-${size}`;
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
        inventoryUpdates.push({
          id: level.id,
          inventory_item_id: inventoryItemId,
          location_id: stockLocation.id,
          stocked_quantity: stockedQuantity,
        });
      } else {
        inventoryCreates.push({
          inventory_item_id: inventoryItemId,
          location_id: stockLocation.id,
          stocked_quantity: stockedQuantity,
        });
      }
    }
  }

  if (inventoryCreates.length > 0) {
    await createInventoryLevelsWorkflow(container).run({
      input: { inventory_levels: inventoryCreates },
    });
  }
  if (inventoryUpdates.length > 0) {
    await updateInventoryLevelsWorkflow(container).run({
      input: { updates: inventoryUpdates },
    });
  }

  if (process.env.ARCHIVE_LEGACY_DEMO === "true") {
    const { data: legacyProducts } = await query.graph({
      entity: "product",
      fields: ["id", "handle"],
      filters: { handle: [...LEGACY_DEMO_HANDLES] },
    });
    const legacy = legacyProducts as { id: string; handle: string }[];
    if (legacy.length > 0) {
      await updateProductsWorkflow(container).run({
        input: {
          products: legacy.map((product) => ({
            id: product.id,
            status: ProductStatus.DRAFT,
          })),
        },
      });
      logger.info(
        `Archived legacy demo products: ${legacy
          .map((product) => product.handle)
          .join(", ")}`
      );
    }
  }

  logger.info(
    `BIBAE catalogue ready: ${catalog.length} products in ${BIBAE_COLLECTION.title}, ${BIBAE_CATEGORIES.length} categories, ${inventoryCreates.length} inventory levels created, ${inventoryUpdates.length} updated. Invoice promotions: ${invoicePromotions.created} created, ${invoicePromotions.updated} updated. Removed ${removedLegacyCategories} legacy categories.`
  );
}
