export const DEFAULT_PRODUCT_IMAGE_MIN_WIDTH = 1536;

const MIN_ALLOWED_WIDTH = 320;
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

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

const jpegDimensions = (data: Buffer): ImageDimensions | null => {
  let offset = 2;
  while (offset + 1 < data.length) {
    if (data[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < data.length && data[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= data.length) {
      return null;
    }
    const marker = data[offset];
    if (marker === 0x00) {
      offset += 1;
      continue;
    }
    const lengthOffset = offset + 1;
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      offset = lengthOffset;
      continue;
    }
    if (lengthOffset + 2 > data.length) {
      return null;
    }
    const segmentLength = data.readUInt16BE(lengthOffset);
    if (segmentLength < 2 || lengthOffset + segmentLength > data.length) {
      return null;
    }
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (segmentLength < 7) {
        return null;
      }
      const height = data.readUInt16BE(lengthOffset + 3);
      const width = data.readUInt16BE(lengthOffset + 5);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset = lengthOffset + segmentLength;
  }
  return null;
};

const webpDimensions = (data: Buffer): ImageDimensions | null => {
  let offset = 12;
  while (offset + 8 <= data.length) {
    const chunk = data.toString("ascii", offset, offset + 4);
    const size = data.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > data.length) {
      return null;
    }
    if (chunk === "VP8X" && size >= 10) {
      return {
        width: data.readUIntLE(start + 4, 3) + 1,
        height: data.readUIntLE(start + 7, 3) + 1,
      };
    }
    if (chunk === "VP8L" && size >= 5 && data[start] === 0x2f) {
      const bits = data.readUInt32LE(start + 1);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
      };
    }
    if (
      chunk === "VP8 " &&
      size >= 10 &&
      data[start + 3] === 0x9d &&
      data[start + 4] === 0x01 &&
      data[start + 5] === 0x2a
    ) {
      return {
        width: data.readUInt16LE(start + 6) & 0x3fff,
        height: data.readUInt16LE(start + 8) & 0x3fff,
      };
    }
    offset = start + size + (size % 2);
  }
  return null;
};

/** Reads dimensions from the formats embedded in the Google workbook. */
export const readImageDimensions = (
  value: Uint8Array
): ImageDimensions | null => {
  const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
  if (
    data.length >= 24 &&
    data
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) &&
    data.toString("ascii", 12, 16) === "IHDR"
  ) {
    const width = data.readUInt32BE(16);
    const height = data.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
    return jpegDimensions(data);
  }
  if (
    data.length >= 30 &&
    data.toString("ascii", 0, 4) === "RIFF" &&
    data.toString("ascii", 8, 12) === "WEBP"
  ) {
    return webpDimensions(data);
  }
  return null;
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
