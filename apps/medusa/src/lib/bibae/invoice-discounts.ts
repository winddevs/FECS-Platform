/**
 * BIBAE STUDIOS invoice-level discounts.
 *
 * The discount is calculated on the original merchandise value (before other
 * discounts, shipping and taxes). Only one tier can match at a time and the
 * promotion is skipped when the cart has a manual voucher/promotion code.
 */
export type BibaeInvoiceDiscount = {
  code: string;
  percentage: number;
  /** Inclusive lower bound in VND. */
  minimum: number;
  /** Exclusive upper bound in VND, or null for the top tier. */
  maximum: number | null;
};

export const BIBAE_INVOICE_DISCOUNTS = [
  {
    code: "BIBAE-INVOICE-3",
    percentage: 3,
    minimum: 1_500_000,
    maximum: 2_500_000,
  },
  {
    code: "BIBAE-INVOICE-7",
    percentage: 7,
    minimum: 2_500_000,
    maximum: 4_000_000,
  },
  {
    code: "BIBAE-INVOICE-10",
    percentage: 10,
    minimum: 4_000_000,
    maximum: null,
  },
] as const satisfies readonly BibaeInvoiceDiscount[];

/** Promotion-context flag used to prevent stacking with manual discounts. */
export const BIBAE_INVOICE_DISCOUNT_FLAG = "bibae_invoice_discount_eligible";

const INVOICE_DISCOUNT_CODES = new Set<string>(
  BIBAE_INVOICE_DISCOUNTS.map((discount) => discount.code)
);

export const invoiceDiscountForAmount = (
  amount: number
): BibaeInvoiceDiscount | null => {
  if (!Number.isFinite(amount)) {
    return null;
  }
  return (
    BIBAE_INVOICE_DISCOUNTS.find(
      (discount) =>
        amount >= discount.minimum &&
        (discount.maximum === null || amount < discount.maximum)
    ) ?? null
  );
};

type PromotionAction = "add" | "remove" | "replace";

type DiscountEligibilityInput = {
  action?: string | null;
  promoCodes?: readonly (string | null | undefined)[];
  cartPromotionCodes?: readonly (string | null | undefined)[];
};

const normalizeCodes = (
  codes: readonly (string | null | undefined)[] | undefined
): Set<string> =>
  new Set(
    (codes ?? []).filter(
      (code): code is string => typeof code === "string" && code.length > 0
    )
  );

/**
 * Whether an invoice-tier promotion may be applied to the cart.
 *
 * Medusa always evaluates automatic promotions. To honour BIBAE's
 * non-combinable policy, the promotion context exposes a flag that is true
 * only when the cart has no manual voucher/promotion after the requested
 * add/remove/replace operation.
 */
export const shouldApplyInvoiceDiscount = ({
  action,
  promoCodes,
  cartPromotionCodes,
}: DiscountEligibilityInput): boolean => {
  const currentCodes = normalizeCodes(cartPromotionCodes);
  const requestedCodes = normalizeCodes(promoCodes);
  const normalizedAction = (action ?? "replace") as PromotionAction;

  let resultingCodes: Set<string>;
  if (normalizedAction === "add") {
    resultingCodes = new Set([...currentCodes, ...requestedCodes]);
  } else if (normalizedAction === "remove") {
    resultingCodes = new Set(
      [...currentCodes].filter((code) => !requestedCodes.has(code))
    );
  } else {
    resultingCodes = requestedCodes;
  }

  return [...resultingCodes].every((code) => INVOICE_DISCOUNT_CODES.has(code));
};
