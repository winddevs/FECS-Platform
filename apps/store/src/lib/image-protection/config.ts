/**
 * Media Pipeline protection settings.
 *
 * Originals go to a private prefix only when the engine is configured.  The
 * public prefix stays unchanged so existing imgproxy URLs keep working and
 * only the protected derivative is exposed.
 */
export const IMAGE_PROTECTION_ENABLED = Boolean(
  process.env.IMAGE_PROTECTION_URL
);

/**
 * Explicit escape hatch for formats the raster engine cannot protect.
 * Defaults to false so enabling protection never silently publishes an
 * unprotected GIF, SVG or video.
 */
export const IMAGE_PROTECTION_ALLOW_UNPROTECTED =
  process.env.IMAGE_PROTECTION_ALLOW_UNPROTECTED === "true";

export const PUBLIC_MEDIA_PREFIX = "cms/media";
export const ORIGINAL_MEDIA_PREFIX = IMAGE_PROTECTION_ENABLED
  ? "cms/originals"
  : PUBLIC_MEDIA_PREFIX;

export type ImageProtectionProfile = "editorial" | "ecommerce" | "social";
export type VisibleWatermarkMode = "auto" | "omit";

export const getEngineURL = (): string => {
  const value = process.env.IMAGE_PROTECTION_URL;
  if (!value) {
    throw new Error("IMAGE_PROTECTION_URL is not configured");
  }
  return value.replace(/\/+$/, "");
};

export const getEngineAPIKey = (): string | undefined =>
  process.env.IMAGE_PROTECTION_API_KEY || undefined;

export const getEngineTimeoutMs = (): number => {
  const parsed = Number(process.env.IMAGE_PROTECTION_TIMEOUT_MS ?? "180000");
  return Number.isFinite(parsed) && parsed >= 1000 ? parsed : 180_000;
};
