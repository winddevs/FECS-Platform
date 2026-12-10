import { type GroundAnchor, validAnchor } from "./motion/depth";

export type AlphaImage = {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  channels: number;
};

const ALPHA_THRESHOLD = 24;
/** Share of the subject height, measured up from the floor, that counts as feet. */
const FOOT_BAND_RATIO = 0.03;

type Component = {
  pixels: number[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

/**
 * Resolve the dominant connected alpha silhouette. Protected derivatives can
 * contain small disconnected watermark marks near the bottom edge; including
 * them in the bounding box moves the foot anchor sideways and makes the
 * contact shadow much wider than the shoes.
 */
export const groundAnchorFromAlpha = ({
  data,
  width,
  height,
  channels,
}: AlphaImage): GroundAnchor | null => {
  if (channels < 4 || width < 1 || height < 1) return null;

  const alphaAt = (index: number): number => data[index * channels + 3];
  const mask = new Uint8Array(width * height);
  let hasTransparency = false;

  for (let index = 0; index < width * height; index += 1) {
    const alpha = alphaAt(index);
    if (alpha < 250) hasTransparency = true;
    if (alpha > ALPHA_THRESHOLD) mask[index] = 1;
  }
  if (!hasTransparency) return null;

  const seen = new Uint8Array(width * height);
  let largest: Component | null = null;

  for (let start = 0; start < width * height; start += 1) {
    if (!mask[start] || seen[start]) continue;

    const stack = [start];
    const pixels: number[] = [];
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    seen[start] = 1;

    while (stack.length > 0) {
      const index = stack.pop()!;
      const x = index % width;
      const y = Math.floor(index / width);
      pixels.push(index);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      const neighbors = [index - 1, index + 1, index - width, index + width];
      for (const neighbor of neighbors) {
        if (
          neighbor < 0 ||
          neighbor >= width * height ||
          seen[neighbor] ||
          !mask[neighbor]
        ) {
          continue;
        }
        const neighborX = neighbor % width;
        if (Math.abs(neighborX - x) > 1) continue;
        seen[neighbor] = 1;
        stack.push(neighbor);
      }
    }

    if (!largest || pixels.length > largest.pixels.length) {
      largest = { pixels, minX, minY, maxX, maxY };
    }
  }

  if (!largest) return null;

  // A walking pose often has one foot above the floor. Use the lowest
  // contact row, not the whole lower leg band, so the shadow stays under the
  // shoe that actually supports the body.
  const contactY = largest.maxY;
  let weightedX = 0;
  let weight = 0;
  for (const index of largest.pixels) {
    const y = Math.floor(index / width);
    if (y !== contactY) continue;
    const x = index % width;
    const alpha = alphaAt(index);
    weightedX += x * alpha;
    weight += alpha;
  }

  const footX =
    weight > 0
      ? weightedX / weight / width
      : (largest.minX + largest.maxX + 1) / (2 * width);

  // The lowest row is often a single shoe tip. The contact shadow has to sit
  // under both feet, so measure the whole foot band as well.
  const subjectHeight = largest.maxY - largest.minY + 1;
  const bandTop = Math.max(
    largest.minY,
    largest.maxY - Math.max(1, Math.round(subjectHeight * FOOT_BAND_RATIO)) + 1
  );
  let bandMinX = width;
  let bandMaxX = -1;
  for (const index of largest.pixels) {
    if (Math.floor(index / width) < bandTop) continue;
    const x = index % width;
    bandMinX = Math.min(bandMinX, x);
    bandMaxX = Math.max(bandMaxX, x);
  }
  const footSpan = bandMaxX >= bandMinX ? (bandMaxX - bandMinX + 1) / width : 0;
  const footCenter =
    bandMaxX >= bandMinX ? (bandMinX + bandMaxX + 1) / (2 * width) : footX;

  const anchor: GroundAnchor = {
    top: largest.minY / height,
    footY: (largest.maxY + 1) / height,
    footX,
    subjectWidth: (largest.maxX - largest.minX + 1) / width,
    ...(footSpan > 0 ? { footSpan, footOffset: footCenter - footX } : {}),
  };
  return validAnchor(anchor) ? anchor : null;
};
