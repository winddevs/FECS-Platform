import type { Payload } from "payload";

import type { PublicImage } from "@/modules/runway/contracts";

import type { ReleaseMediaEntry, ReleaseMediaMap } from "../contracts";
import {
  type MediaLike,
  isSafePublicMediaUrl,
  mediaRevision,
} from "../media-policy";

const isCurrentlyServable = (media: MediaLike): boolean =>
  (media.protectionStatus === "protected" ||
    media.protectionStatus === "visible_only") &&
  isSafePublicMediaUrl(media.url) &&
  typeof media.width === "number" &&
  media.width > 0 &&
  typeof media.height === "number" &&
  media.height > 0;

const sameMedia = (entry: ReleaseMediaEntry, media: MediaLike): boolean =>
  mediaRevision(media) === entry.revision &&
  media.url === entry.url &&
  media.width === entry.width &&
  media.height === entry.height;

/**
 * Resolve the release snapshot against current public Media rows. A replaced
 * or re-protected asset no longer matches the approved revision and disappears
 * from the public projection until the lookbook is reviewed/published again.
 */
export const resolveReleasedImages = async (
  payload: Payload,
  releaseMedia: ReleaseMediaMap | null | undefined,
  locale: string
): Promise<Map<string, PublicImage>> => {
  const entries = Object.values(releaseMedia ?? {});
  if (entries.length === 0) return new Map();

  const ids = [...new Set(entries.map((entry) => entry.mediaId))];
  const { docs } = await payload.find({
    collection: "media",
    where: { id: { in: ids } },
    limit: ids.length,
    pagination: false,
    depth: 0,
    locale: locale as never,
    overrideAccess: false,
    select: {
      url: true,
      updatedAt: true,
      protectionStatus: true,
      mimeType: true,
      width: true,
      height: true,
      alt: true,
    },
  });

  const mediaById = new Map<string, MediaLike & { alt?: string | null }>();
  for (const media of docs as unknown as (MediaLike & {
    id?: string | number;
    alt?: string | null;
  })[]) {
    if (media.id !== undefined && media.id !== null) {
      mediaById.set(String(media.id), media);
    }
  }

  const images = new Map<string, PublicImage>();
  for (const entry of entries) {
    const media = mediaById.get(entry.mediaId);
    if (
      !media ||
      !isCurrentlyServable(media) ||
      !sameMedia(entry, media) ||
      !isSafePublicMediaUrl(entry.url)
    ) {
      continue;
    }

    images.set(entry.role, {
      src: entry.url,
      width: entry.width,
      height: entry.height,
      alt: typeof media.alt === "string" && media.alt ? media.alt : entry.alt,
    });
  }

  return images;
};

export const imageForRole = (
  images: Map<string, PublicImage>,
  role: string,
  alt: string
): PublicImage | null => {
  const image = images.get(role);
  return image ? { ...image, alt } : null;
};
