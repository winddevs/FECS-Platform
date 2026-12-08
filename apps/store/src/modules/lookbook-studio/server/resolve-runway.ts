import { getLookbookHeading } from "@lib/data/lookbooks";
import { getRegion } from "@lib/data/regions";
import { convertToLocale } from "@lib/util/money";

import type {
  EditorialLookbook,
  RunwayDTO,
  RunwayProduct,
  RunwayVariant,
} from "@/modules/runway/contracts";

import { type CommerceProduct, fetchCommerceProducts } from "./commerce";

type AnyRecord = Record<string, unknown>;
type Variant = NonNullable<CommerceProduct["variants"]>[number];
type Availability = RunwayProduct["availability"];

const money = (
  amount: unknown,
  currency: unknown,
  locale: string
): string | null => {
  if (typeof amount !== "number" || typeof currency !== "string") {
    return null;
  }
  return convertToLocale({
    amount,
    currency_code: currency,
    locale,
  });
};

const variantAvailability = (variant: Variant): Availability => {
  if (variant.manage_inventory === false || variant.allow_backorder === true) {
    return "available";
  }
  if (typeof variant.inventory_quantity === "number") {
    return variant.inventory_quantity > 0 ? "available" : "unavailable";
  }
  return "unknown";
};

const aggregateAvailability = (
  variants: readonly RunwayVariant[]
): Availability => {
  if (variants.length === 0) return "unknown";
  if (variants.some((variant) => variant.availability === "available")) {
    return "available";
  }
  if (variants.every((variant) => variant.availability === "unavailable")) {
    return "unavailable";
  }
  return "unknown";
};

const optionTitle = (
  product: CommerceProduct,
  optionId: string | null | undefined
): string => {
  if (!optionId) return "";
  return product.options?.find((option) => option.id === optionId)?.title ?? "";
};

const toRunwayProduct = (
  editorial: EditorialLookbook["looks"][number]["products"][number],
  commerce: CommerceProduct,
  locale: string,
  countryCode: string
): RunwayProduct | null => {
  if (!commerce.handle) return null;

  const rawVariants = commerce.variants ?? [];
  const variants: RunwayVariant[] = rawVariants.map((variant) => ({
    id: variant.id,
    title: variant.title ?? variant.sku ?? variant.id,
    options: (variant.options ?? []).flatMap((option) =>
      option.option_id && option.value
        ? [
            {
              optionId: option.option_id,
              name: optionTitle(commerce, option.option_id),
              value: option.value,
            },
          ]
        : []
    ),
    priceLabel: money(
      variant.calculated_price?.calculated_amount,
      variant.calculated_price?.currency_code,
      locale
    ),
    currencyCode: variant.calculated_price?.currency_code ?? null,
    availability: variantAvailability(variant),
  }));

  const optionIds = [
    ...new Set(
      variants.flatMap((variant) =>
        variant.options.map((option) => option.optionId)
      )
    ),
  ];
  const options = optionIds.map((id) => ({
    id,
    title:
      optionTitle(commerce, id) ||
      variants
        .flatMap((variant) => variant.options)
        .find((option) => option.optionId === id)?.name ||
      id,
    values: [
      ...new Set(
        variants.flatMap((variant) =>
          variant.options
            .filter((option) => option.optionId === id)
            .map((option) => option.value)
        )
      ),
    ],
  }));

  const priced = variants.filter(
    (variant): variant is RunwayVariant & { priceLabel: string } =>
      Boolean(variant.priceLabel)
  );
  const priceLabel = priced[0]?.priceLabel ?? null;
  const variantHint =
    editorial.variantHint &&
    variants.some((variant) => variant.id === editorial.variantHint)
      ? editorial.variantHint
      : null;

  return {
    id: commerce.id,
    handle: commerce.handle,
    title: commerce.title ?? editorial.image?.alt ?? commerce.handle,
    href: `/${locale}/${countryCode}/products/${commerce.handle}`,
    image: editorial.image
      ? { ...editorial.image, alt: commerce.title ?? editorial.image.alt }
      : null,
    availability: aggregateAvailability(variants),
    priceLabel,
    options,
    variants,
    variantHint,
  };
};

/**
 * Resolve real commerce data per request/region. Editorial data and media stay
 * renderable when this returns degraded; no price or availability is invented.
 */
export const resolveRunwayDTO = async (
  editorial: EditorialLookbook,
  locale: string,
  countryCode: string
): Promise<RunwayDTO> => {
  const medusaIds = [
    ...new Set(
      editorial.looks.flatMap((look) =>
        look.products.flatMap((product) =>
          product.medusaId ? [product.medusaId] : []
        )
      )
    ),
  ];

  const headingPromise = getLookbookHeading(editorial);
  let commerce = new Map<string, CommerceProduct>();
  let degraded = medusaIds.length === 0;
  try {
    const region = await getRegion(countryCode);
    if (!region && medusaIds.length > 0) {
      degraded = true;
    } else {
      commerce = await fetchCommerceProducts(medusaIds, region?.id);
    }
  } catch (error) {
    console.error(
      `Lookbook commerce resolution failed: ${
        error instanceof Error ? error.message : "unknown error"
      }`
    );
    degraded = true;
  }

  const looks = editorial.looks.map((look) => {
    const products = look.products.flatMap((product) => {
      if (!product.medusaId) {
        degraded = true;
        return [];
      }
      const commerceProduct = commerce.get(product.medusaId);
      if (!commerceProduct) {
        degraded = true;
        return [];
      }
      const resolved = toRunwayProduct(
        product,
        commerceProduct,
        locale,
        countryCode
      );
      if (!resolved) {
        degraded = true;
        return [];
      }
      return [resolved];
    });

    return {
      key: look.key,
      title: look.title,
      caption: look.caption,
      model: look.model,
      editorialOnly: look.editorialOnly,
      products,
    };
  });

  if (medusaIds.length === 0) {
    degraded = false;
  }

  return {
    id: editorial.id,
    slug: editorial.slug,
    locale,
    countryCode,
    title: await headingPromise,
    description: editorial.description,
    cover: editorial.cover,
    theme: editorial.theme,
    loop: editorial.loop,
    looks,
    commerceState: degraded ? "degraded" : "ready",
  };
};

export const productTitleFrom = (product: AnyRecord): string =>
  typeof product.title === "string" ? product.title : "";
