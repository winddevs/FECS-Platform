import "server-only";
import sharp from "sharp";

import { groundAnchorFromAlpha } from "@/modules/runway/ground-anchor-core";
import type { GroundAnchor } from "@/modules/runway/motion/depth";

const SAMPLE_WIDTH = 192;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_CACHE_ENTRIES = 256;

const cache = new Map<string, Promise<GroundAnchor | null>>();

const absoluteMediaUrl = (src: string): string => {
  try {
    return new URL(src).toString();
  } catch {
    const base =
      process.env.PAYLOAD_SERVER_URL ??
      process.env.NEXT_PUBLIC_SERVER_URL ??
      "http://localhost:8000";
    return new URL(src, base).toString();
  }
};

const measure = async (src: string): Promise<GroundAnchor | null> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(absoluteMediaUrl(src), {
      signal: controller.signal,
      headers: { Accept: "image/png,image/webp,image/*;q=0.8" },
    });
    if (!response.ok) return null;

    const source = Buffer.from(await response.arrayBuffer());
    const { data, info } = await sharp(source)
      .ensureAlpha()
      .resize({ width: SAMPLE_WIDTH, withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });

    return groundAnchorFromAlpha({
      data,
      width: info.width,
      height: info.height,
      channels: info.channels,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * Measure the public derivative on the server. This runs inside the cached
 * editorial read model, so an arbitrary browser/storefront port never needs
 * CORS access just to place a model's feet on the floor.
 */
export const groundAnchorFor = (src: string): Promise<GroundAnchor | null> => {
  const cached = cache.get(src);
  if (cached) return cached;

  const pending = measure(src).then((anchor) => {
    if (!anchor) cache.delete(src);
    return anchor;
  });
  cache.set(src, pending);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return pending;
};
