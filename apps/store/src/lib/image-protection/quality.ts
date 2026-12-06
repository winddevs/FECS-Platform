import type { ProtectionManifest } from "./client";

export const DEFAULT_PRODUCT_IMAGE_MIN_WIDTH = 1536;

const MIN_ALLOWED_WIDTH = 320;

export type ImageDimensions = {
  width: number;
  height: number;
};

export const productImageMinWidth = (
  value: string | undefined = process.env.PRODUCT_IMAGE_MIN_WIDTH
): number => {
  if (!value) {
    return DEFAULT_PRODUCT_IMAGE_MIN_WIDTH;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= MIN_ALLOWED_WIDTH
    ? parsed
    : DEFAULT_PRODUCT_IMAGE_MIN_WIDTH;
};

export const sourceDimensionsFromManifest = (
  manifest: ProtectionManifest
): ImageDimensions | null => {
  const source = manifest.source;
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return null;
  }
  const { width, height } = source as Record<string, unknown>;
  if (
    typeof width !== "number" ||
    typeof height !== "number" ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  return { width, height };
};

/**
 * Product images are shown in a 3:4 card and a large gallery. Warn before a
 * source runs out of pixels; this is a quality check, not a watermark check.
 */
export const productImageQualityWarning = ({
  filename,
  width,
  height,
  minWidth = DEFAULT_PRODUCT_IMAGE_MIN_WIDTH,
}: {
  filename: string;
  width: number;
  height: number;
  minWidth?: number;
}): string | null => {
  if (width >= minWidth) {
    return null;
  }
  return (
    `${filename} is ${width}×${height}px; use an image at least ${minWidth}px ` +
    "wide for sharp product cards and gallery. Replace it with a higher-resolution image."
  );
};
