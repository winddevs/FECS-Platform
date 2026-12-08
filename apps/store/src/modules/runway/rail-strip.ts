import { clamp, mod } from "./motion/depth";

/**
 * The shopping rail is one continuous strip with every product of every look
 * in order. The runway position slides the strip, so products glide past the
 * rail in step with the models. A look with no products keeps one slot (the
 * editorial notice), which keeps `starts` strictly increasing.
 */
export type RailEntry<P> = {
  key: string;
  lookIndex: number;
  /** Position of this card on the strip. */
  index: number;
  /** `null` for the placeholder of an editorial-only look. */
  product: P | null;
};

export type RailLayout<P> = {
  entries: RailEntry<P>[];
  /** Strip index of the first card of every look. */
  starts: number[];
};

type LookLike<P> = { key: string; products: P[] };

export const buildRailLayout = <P extends { id: string }>(
  looks: LookLike<P>[]
): RailLayout<P> => {
  const entries: RailEntry<P>[] = [];
  const starts: number[] = [];

  looks.forEach((look, lookIndex) => {
    starts.push(entries.length);
    if (look.products.length === 0) {
      entries.push({
        key: `${look.key}:editorial`,
        lookIndex,
        index: entries.length,
        product: null,
      });
      return;
    }
    look.products.forEach((product, productIndex) => {
      entries.push({
        key: `${look.key}:${product.id}:${productIndex}`,
        lookIndex,
        index: entries.length,
        product,
      });
    });
  });

  return { entries, starts };
};

/**
 * Fractional strip index that sits in the first slot for a (fractional) look
 * position. A looping runway interpolates across the seam by adding `total`
 * to the first look's start, so the strip never jumps backwards.
 */
export const railTop = (
  position: number,
  starts: number[],
  total: number,
  loop: boolean
): number => {
  const count = starts.length;
  if (count === 0) return 0;

  if (!loop) {
    const clamped = clamp(position, 0, count - 1);
    const lower = Math.floor(clamped);
    const upper = Math.min(lower + 1, count - 1);
    const from = starts[lower] ?? 0;
    const to = starts[upper] ?? from;
    return from + (to - from) * (clamped - lower);
  }

  const base = Math.floor(position);
  const lower = mod(base, count);
  const upper = mod(base + 1, count);
  const from = starts[lower] ?? 0;
  const next = starts[upper] ?? from;
  const to = upper <= lower ? next + total : next;
  return from + (to - from) * (position - base);
};

/**
 * Distance of a card from the first slot, in cards. Looping wraps so the slot
 * after the last product is always the first one; the card that just left sits
 * at -1.
 */
export const railOffset = (
  index: number,
  top: number,
  total: number,
  loop: boolean
): number => (loop ? mod(index - top + 1, total) - 1 : index - top);

/** Two-digit look/product number, e.g. 3 becomes "03". */
export const padNumber = (value: number): string =>
  String(value).padStart(2, "0");

/** True while any part of the card is inside the rail. */
export const isRailCardVisible = (offset: number, slots: number): boolean =>
  offset + 1 > 0.001 && offset < slots - 0.001;

/**
 * Strip indices worth keeping in the DOM for the active look: everything the
 * rail can show while the position stays within half a look of `active`.
 */
export const railWindow = (
  active: number,
  starts: number[],
  total: number,
  loop: boolean,
  slots: number
): number[] => {
  const count = starts.length;
  if (count === 0 || total === 0) return [];

  const tail = Math.ceil(slots);
  let first: number;
  let last: number;

  if (loop) {
    const previous = active - 1;
    const next = active + 1;
    first = (starts[mod(previous, count)] ?? 0) - (previous < 0 ? total : 0);
    last = (starts[mod(next, count)] ?? 0) + (next >= count ? total : 0) + tail;
  } else {
    first = starts[Math.max(active - 1, 0)] ?? 0;
    last = Math.min(
      total - 1,
      (starts[Math.min(active + 1, count - 1)] ?? 0) + tail
    );
  }

  const length = Math.min(total, last - first + 1);
  return Array.from({ length }, (_, offset) => mod(first + offset, total));
};
