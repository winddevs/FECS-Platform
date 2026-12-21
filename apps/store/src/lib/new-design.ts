/**
 * "Thiết kế mới" (New design) rules for products.
 *
 * Every product is a new design from the moment it is uploaded. An editor can
 * tick the box on an older product to make it one again, and untick it when it
 * stops being new. `newDesignAt` records when the product became a new design,
 * so the storefront can show the most recent ones first. Without it, a ticked
 * older product could never rise above the products uploaded after it.
 */

/** A product is a new design unless an editor says otherwise. */
export const NEW_DESIGN_DEFAULT = true;

type Operation = "create" | "update";

type NewDesignState = {
  isNewDesign?: boolean | null;
  newDesignAt?: string | null;
};

const toIsoDate = (value: unknown): string | null => {
  if (typeof value !== "string" || value === "") {
    return null;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
};

/**
 * The time a product became a new design, or `null` when it is not one.
 *
 * - On upload: the upload time, so a product synced later keeps its true age.
 * - When an editor ticks it: now, which moves it to the front.
 * - While it stays ticked: unchanged, so saving a title does not reorder it.
 */
export const resolveNewDesignAt = ({
  operation,
  isNewDesign,
  wasNewDesign,
  previousAt,
  createdAt,
  now,
}: {
  operation: Operation;
  isNewDesign: boolean;
  wasNewDesign?: boolean | null;
  previousAt?: string | null;
  createdAt?: unknown;
  now: Date;
}): string | null => {
  if (!isNewDesign) {
    return null;
  }
  if (operation === "create") {
    return toIsoDate(createdAt) ?? now.toISOString();
  }
  const keptAt = wasNewDesign ? toIsoDate(previousAt) : null;
  return keptAt ?? now.toISOString();
};

/**
 * Collection `beforeChange` step: settles `isNewDesign` and `newDesignAt`.
 *
 * `newDesignAt` is always computed here and never taken from the request, so
 * an API caller cannot pin a product to the front by sending a future date.
 * A request that omits the flag (a Medusa sync of title or images) leaves it
 * as it was.
 */
export const stampNewDesign = <T extends Record<string, unknown>>({
  data,
  originalDoc,
  operation,
  now = new Date(),
}: {
  data: T;
  originalDoc?: NewDesignState;
  operation: Operation;
  now?: Date;
}): T & { isNewDesign: boolean; newDesignAt: string | null } => {
  const submitted = (data as NewDesignState).isNewDesign;
  const isNewDesign =
    submitted ?? originalDoc?.isNewDesign ?? NEW_DESIGN_DEFAULT;
  return {
    ...data,
    isNewDesign,
    newDesignAt: resolveNewDesignAt({
      operation,
      isNewDesign,
      wasNewDesign: originalDoc?.isNewDesign,
      previousAt: originalDoc?.newDesignAt,
      createdAt: data.createdAt,
      now,
    }),
  };
};

/**
 * Puts `items` in the order of `ids`. Medusa returns products in its own
 * order, but the CMS decides which new design comes first. Ids Medusa did not
 * return (draft, deleted, not on sale in the region) are skipped.
 */
export const orderByIds = <T extends { id: string }>(
  ids: readonly string[],
  items: readonly T[]
): T[] => {
  const byId = new Map(items.map((item) => [item.id, item]));
  const ordered: T[] = [];
  for (const id of new Set(ids)) {
    const item = byId.get(id);
    if (item) {
      ordered.push(item);
    }
  }
  return ordered;
};
