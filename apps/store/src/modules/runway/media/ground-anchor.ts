"use client";

import { useEffect, useState } from "react";

import type { PublicImage } from "../contracts";
import { groundAnchorFromAlpha } from "../ground-anchor-core";
import { type GroundAnchor, TIGHT_CUTOUT, validAnchor } from "../motion/depth";

const SAMPLE_WIDTH = 192;
const measurements = new Map<string, Promise<GroundAnchor | null>>();

const measure = async (src: string): Promise<GroundAnchor | null> => {
  if (typeof createImageBitmap !== "function") return null;
  const url = new URL(src, window.location.href);
  if (url.origin !== window.location.origin) return null;

  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) return null;

  const bitmap = await createImageBitmap(await response.blob());
  try {
    const width = Math.min(SAMPLE_WIDTH, bitmap.width);
    const height = Math.max(
      1,
      Math.round((bitmap.height / bitmap.width) * width)
    );
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;

    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    return groundAnchorFromAlpha({
      data: pixels,
      width,
      height,
      channels: 4,
    });
  } finally {
    bitmap.close();
  }
};

/**
 * Progressive enhancement for public alpha cutouts that do not yet carry a
 * reviewed `groundAnchor` in the public DTO. Cross-origin media is measured by
 * the server projection instead, so a storefront port never needs CORS access.
 */
export const measureGroundAnchor = (
  src: string
): Promise<GroundAnchor | null> => {
  const cached = measurements.get(src);
  if (cached) return cached;
  const pending = measure(src).catch(() => null);
  measurements.set(src, pending);
  return pending;
};

export const useGroundAnchor = (image: PublicImage): GroundAnchor => {
  const reviewed =
    image.groundAnchor && validAnchor(image.groundAnchor)
      ? image.groundAnchor
      : null;
  const [measured, setMeasured] = useState<GroundAnchor | null>(null);

  useEffect(() => {
    let active = true;
    setMeasured(null);
    if (!reviewed) {
      void measureGroundAnchor(image.src).then((anchor) => {
        if (active && anchor) setMeasured(anchor);
      });
    }
    return () => {
      active = false;
    };
  }, [image.src, reviewed]);

  return reviewed ?? measured ?? TIGHT_CUTOUT;
};
