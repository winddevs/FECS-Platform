import type { StudioIssueCode } from "./contracts";

export type MediaLike = {
  id?: string | number | null;
  url?: string | null;
  updatedAt?: string | null;
  protectionStatus?: string | null;
  protectionManifest?: unknown;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
};

const SIGNED_PARAM = /^(x-amz-|x-goog-|signature$|token$|expires$)/i;

/** Only public, unsigned derivatives below the existing media prefix are safe. */
export const isSafePublicMediaUrl = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }

  let url: URL;
  try {
    url = new URL(value, "http://local.invalid");
  } catch {
    return false;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return false;
  }
  if (url.username || url.password) {
    return false;
  }
  for (const key of url.searchParams.keys()) {
    if (SIGNED_PARAM.test(key)) {
      return false;
    }
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return false;
  }
  if (decodedPath.includes("/cms/originals/")) {
    return false;
  }
  if (decodedPath.includes("/api/media/file/")) {
    return false;
  }

  return decodedPath.includes("/cms/media/");
};

export const mediaRevision = (media: Pick<MediaLike, "updatedAt">): string =>
  typeof media.updatedAt === "string" && media.updatedAt.length > 0
    ? media.updatedAt
    : "unknown";

export const releaseKey = ({
  role,
  mediaId,
}: {
  role: string;
  mediaId: string;
}): string => `${role}:${mediaId}`;

const hasDimensions = (media: MediaLike): boolean =>
  typeof media.width === "number" &&
  media.width > 0 &&
  typeof media.height === "number" &&
  media.height > 0;

/** Technical checks shared by publish validation and public rendering. */
export const validateMediaForRole = (
  media: MediaLike,
  role: "cover" | "model" | "editorial" | "product"
): StudioIssueCode[] => {
  const codes = new Set<StudioIssueCode>();

  if (media.protectionStatus === "manual_review") {
    codes.add("MEDIA_MANUAL_REVIEW");
  } else if (
    media.protectionStatus !== "protected" &&
    media.protectionStatus !== "visible_only"
  ) {
    codes.add("PROTECTION_DISABLED");
  }

  if (!media.protectionManifest) {
    codes.add("MISSING_MANIFEST");
  }
  if (!isSafePublicMediaUrl(media.url)) {
    codes.add("ORIGINAL_NOT_PRIVATE");
  }
  if (!hasDimensions(media)) {
    codes.add("DIMENSIONS_INVALID");
  }
  if (
    role === "model" &&
    media.mimeType !== "image/png" &&
    media.mimeType !== "image/webp"
  ) {
    codes.add("ALPHA_INVALID");
  }

  return [...codes];
};
