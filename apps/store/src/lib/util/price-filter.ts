const THOUSAND_VND = 1000;
const SHORTHAND_LIMIT = 10_000;

/**
 * Prices are stored in VND, but shoppers commonly type shorthand such as
 * "500" for 500.000 ₫. Keep explicit amounts (>= 10.000) as they are.
 */
export const parsePriceFilter = (value?: string): number | undefined => {
  if (!value) {
    return undefined;
  }

  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    return undefined;
  }

  return amount > 0 && amount < SHORTHAND_LIMIT
    ? amount * THOUSAND_VND
    : amount;
};
