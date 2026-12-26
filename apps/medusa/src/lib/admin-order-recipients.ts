const SEPARATORS = /[,;\s]+/;
// Deliberately loose: one "@", no spaces, a dot in the domain. The SMTP server
// is the real validator; this only drops obvious typos from the env value.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
/**
 * Addresses that get a "new order" email, from `ADMIN_ORDER_EMAILS`
 * (comma, semicolon or whitespace separated). Empty when unset, which turns the
 * admin alert off. Duplicates are removed (case-insensitive); invalid entries
 * are returned separately so the caller can log them.
 */
export const parseAdminOrderRecipients = (
  raw: string | undefined
): { valid: string[]; invalid: string[] } => {
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const entry of (raw ?? "").split(SEPARATORS)) {
    const address = entry.trim();
    if (!address) {
      continue;
    }
    if (!EMAIL_SHAPE.test(address)) {
      invalid.push(address);
      continue;
    }
    const key = address.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    valid.push(address);
  }
  return { valid, invalid };
};
/** Link to the order in the Medusa Admin, or undefined without `BACKEND_URL`. */
export const adminOrderUrl = (
  backendUrl: string | undefined,
  orderId: string
): string | undefined => {
  const base = backendUrl?.trim().replace(/\/+$/, "");
  return base ? `${base}/app/orders/${orderId}` : undefined;
};
