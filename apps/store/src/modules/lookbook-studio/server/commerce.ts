import { sdk } from "@lib/config";
import type { Payload, PayloadRequest } from "payload";

import { LOOKBOOK_LIMITS, issue } from "../contracts";
import { relationId } from "./media";

type AnyRecord = Record<string, unknown>;

export type CommerceProduct = {
  id: string;
  handle?: string | null;
  title?: string | null;
  thumbnail?: string | null;
  options?: { id: string; title?: string | null }[] | null;
  variants?:
    | {
        id: string;
        title?: string | null;
        sku?: string | null;
        manage_inventory?: boolean | null;
        allow_backorder?: boolean | null;
        inventory_quantity?: number | null;
        calculated_price?: {
          calculated_amount?: number | null;
          currency_code?: string | null;
        } | null;
        options?: { option_id?: string | null; value?: string | null }[] | null;
      }[]
    | null;
};

type ProductReference = {
  cmsId: string;
  medusaId: string | null;
  lookKey: string;
  path: string;
  variantHint: string | null;
};

const records = (value: unknown): AnyRecord[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is AnyRecord =>
          Boolean(entry) && typeof entry === "object"
      )
    : [];

const collectProductReferences = (lookbook: AnyRecord): ProductReference[] => {
  const refs: ProductReference[] = [];
  for (const [lookIndex, look] of records(lookbook.looks).entries()) {
    const lookKey = String(look.lookKey ?? `look-${lookIndex + 1}`);
    for (const [productIndex, item] of records(look.products).entries()) {
      const cmsId = relationId(item.product);
      if (!cmsId) continue;
      refs.push({
        cmsId,
        medusaId:
          item.product &&
          typeof item.product === "object" &&
          "medusa_id" in item.product
            ? String((item.product as { medusa_id?: unknown }).medusa_id ?? "")
            : null,
        lookKey,
        path: `looks.${lookIndex}.products.${productIndex}`,
        variantHint:
          typeof item.variantHint === "string" ? item.variantHint : null,
      });
    }
  }
  return refs;
};

const chunk = <T>(items: readonly T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

/** Batched product lookup used by both publish validation and the read model. */
export const fetchCommerceProducts = async (
  medusaIds: readonly string[],
  regionId?: string
): Promise<Map<string, CommerceProduct>> => {
  const uniqueIds = [...new Set(medusaIds)].slice(
    0,
    LOOKBOOK_LIMITS.maxPublishProductRefs
  );
  const products = new Map<string, CommerceProduct>();
  const groups = chunk(uniqueIds, LOOKBOOK_LIMITS.maxProductBatchSize);

  for (let index = 0; index < groups.length; index += 3) {
    const batch = groups.slice(index, index + 3);
    const responses = await Promise.all(
      batch.map((ids) =>
        sdk.client.fetch<{ products: CommerceProduct[] }>("/store/products", {
          query: {
            id: ids,
            limit: ids.length,
            region_id: regionId,
            fields:
              "id,handle,title,thumbnail,options.id,options.title,*variants,*variants.options,+variants.inventory_quantity",
          },
        })
      )
    );
    for (const response of responses) {
      for (const product of response.products ?? []) {
        products.set(product.id, product);
      }
    }
  }

  return products;
};

/**
 * Publish must not mark a CMS product mapping valid when Medusa is down or the
 * product/variant has disappeared. Callers turn any thrown error into a draft-
 * preserving COMMERCE_UNAVAILABLE blocker.
 */
export const validateCommerceMappings = async (
  payload: Payload,
  lookbook: AnyRecord,
  req?: PayloadRequest
): Promise<ReturnType<typeof issue>[]> => {
  const refs = collectProductReferences(lookbook);
  if (refs.length === 0) return [];

  const issues: ReturnType<typeof issue>[] = [];
  const resolved: (ProductReference & { medusaId: string | null })[] = [];

  for (const ref of refs) {
    let medusaId = ref.medusaId;
    if (!medusaId) {
      try {
        const product = (await payload.findByID({
          collection: "products",
          id: ref.cmsId,
          depth: 0,
          overrideAccess: false,
          req,
        })) as unknown as AnyRecord;
        medusaId =
          typeof product?.medusa_id === "string" ? product.medusa_id : null;
      } catch {
        medusaId = null;
      }
    }

    if (!medusaId) {
      issues.push(
        issue("PRODUCT_MAPPING_INVALID", `${ref.path}.product`, {
          lookKey: ref.lookKey,
        })
      );
    } else {
      resolved.push({ ...ref, medusaId });
    }
  }

  if (resolved.length === 0) return issues;

  let products: Map<string, CommerceProduct>;
  try {
    products = await fetchCommerceProducts(
      resolved.flatMap((ref) => (ref.medusaId ? [ref.medusaId] : []))
    );
  } catch {
    return [
      ...issues,
      issue("COMMERCE_UNAVAILABLE", "looks", {
        messageKey: "lookbook.issues.COMMERCE_UNAVAILABLE",
      }),
    ];
  }

  for (const ref of resolved) {
    if (!ref.medusaId) continue;
    const product = products.get(ref.medusaId);
    if (!product) {
      issues.push(
        issue("PRODUCT_MAPPING_INVALID", `${ref.path}.product`, {
          lookKey: ref.lookKey,
        })
      );
      continue;
    }
    if (
      ref.variantHint &&
      !product.variants?.some((variant) => variant.id === ref.variantHint)
    ) {
      issues.push(
        issue("VARIANT_MISMATCH", `${ref.path}.variantHint`, {
          lookKey: ref.lookKey,
        })
      );
    }
    const hasAvailableVariant = product.variants?.some(
      (variant) =>
        !variant.manage_inventory ||
        variant.allow_backorder ||
        (variant.inventory_quantity ?? 0) > 0
    );
    if (hasAvailableVariant === false) {
      issues.push(
        issue("PRODUCT_OUT_OF_STOCK", `${ref.path}.product`, {
          severity: "warning",
          lookKey: ref.lookKey,
        })
      );
    }
  }

  return issues;
};
