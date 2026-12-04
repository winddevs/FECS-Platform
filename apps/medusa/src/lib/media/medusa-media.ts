/**
 * Helpers for Medusa's own media bucket (`ecommerce-medusa`).
 *
 * Originals in that bucket are private. Medusa Admin reads them through the
 * authenticated `/admin/media/:key` route, while storefront-facing product
 * records point at protected Payload derivatives. These helpers are the only
 * place that maps a stored URL back to the S3 object key, so both the route
 * and the Payload sync agree on what a valid key is.
 */

const MAX_KEY_LENGTH = 1024;

const trimTrailingSlashes = (value: string): string =>
  value.replace(/\/+$/, "");

const asString = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

/**
 * A key is a single S3 object name. The S3 provider builds keys with
 * `path.parse(filename)`, so they never contain `/`; rejecting separators and
 * `..` keeps the admin route from being used as a path traversal primitive.
 */
export const isValidMediaKey = (key: string): boolean => {
  if (typeof key !== "string" || key.length === 0) {
    return false;
  }
  if (key.length > MAX_KEY_LENGTH) {
    return false;
  }
  if (key.startsWith(".") || key.includes("..")) {
    return false;
  }
  if (key.includes("/") || key.includes("\\") || key.includes("\u0000")) {
    return false;
  }
  for (const char of key) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) {
      return false;
    }
  }
  return true;
};

const decodeKey = (raw: string): string | null => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
};

export const stripUrlQuery = (url: string): string =>
  url.split(/[?#]/)[0] ?? "";

/**
 * True when `url` is exactly the URL the S3 provider would build for `key`
 * under one of `bases`. Used to decide whether metadata written for a previous
 * URL still describes the current one.
 */
export const medusaFileUrlMatchesKey = (
  url: string,
  key: string,
  bases: readonly (string | null | undefined)[]
): boolean => {
  if (!isValidMediaKey(key)) {
    return false;
  }
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  const cleanUrl = stripUrlQuery(url);
  return bases.some((base) => {
    if (!base) {
      return false;
    }
    return cleanUrl === `${trimTrailingSlashes(base)}/${encodedKey}`;
  });
};

/**
 * Returns the object key when `url` was produced by one of `bases`.
 *
 * Bases are matched on a path boundary, so a bucket named `ecommerce-medusa`
 * cannot be confused with `ecommerce-medusa-private`. The key is decoded once
 * because the S3 provider encodes each path segment when it builds the URL.
 */
export const medusaFileKeyFromUrl = (
  url: string,
  bases: readonly (string | null | undefined)[]
): string | null => {
  if (typeof url !== "string" || url.length === 0) {
    return null;
  }
  const cleanUrl = url.split(/[?#]/)[0] ?? "";

  for (const base of bases) {
    if (!base) {
      continue;
    }
    const normalized = trimTrailingSlashes(base);
    if (!normalized || !cleanUrl.startsWith(`${normalized}/`)) {
      continue;
    }
    const rawKey = cleanUrl.slice(normalized.length + 1);
    const key = decodeKey(rawKey);
    return key && isValidMediaKey(key) ? key : null;
  }

  return null;
};

/**
 * URL bases that can appear in stored product records:
 * - the current `S3_FILE_URL` (the authenticated admin route after locking),
 * - the admin route derived from `BACKEND_URL`,
 * - the legacy public MinIO URL, so records written before the lock still
 *   resolve to the same object.
 */
export const medusaMediaBases = (
  env: Record<string, string | undefined> = process.env
): string[] => {
  const bases: string[] = [];
  const fileUrl = env.S3_FILE_URL?.trim();
  if (fileUrl) {
    bases.push(trimTrailingSlashes(fileUrl));
  }
  const backendUrl = env.BACKEND_URL?.trim();
  if (backendUrl) {
    const adminBase = `${trimTrailingSlashes(backendUrl)}/admin/media`;
    if (!bases.includes(adminBase)) {
      bases.push(adminBase);
    }
  }
  const endpoint = env.S3_ENDPOINT?.trim();
  const bucket = env.S3_BUCKET?.trim();
  if (endpoint && bucket) {
    const legacy = `${trimTrailingSlashes(endpoint)}/${bucket}`;
    if (!bases.includes(legacy)) {
      bases.push(legacy);
    }
  }
  return bases;
};

export type MediaSourceFields = {
  key: string;
  id: string;
  url: string;
};

export type ResolvedMediaSource = {
  key: string | null;
  reusableId: number | null;
  reusableUrl: string | null;
};

/**
 * Decides whether the Payload media recorded in metadata still belongs to the
 * URL being synced, and which S3 key to read when it does not.
 *
 * Metadata is only reused when the current URL still matches the stored key
 * (or the stored Payload URL). A changed thumbnail therefore uploads the new
 * original instead of silently keeping the old derivative.
 */
export const resolveMediaSource = (
  url: string,
  metadata: Record<string, unknown>,
  fields: MediaSourceFields,
  bases: readonly (string | null | undefined)[]
): ResolvedMediaSource => {
  const storedKey = asString(metadata[fields.key]);
  if (storedKey && !isValidMediaKey(storedKey)) {
    throw new Error("Invalid Medusa media key in metadata");
  }
  const currentKey = medusaFileKeyFromUrl(url, bases);
  const sameStoredKey = storedKey
    ? currentKey === storedKey || medusaFileUrlMatchesKey(url, storedKey, bases)
    : false;
  const reusableId = asNumber(metadata[fields.id]);
  const reusableUrl = asString(metadata[fields.url]);
  const sameUrl = reusableUrl
    ? stripUrlQuery(url) === stripUrlQuery(reusableUrl)
    : false;
  const canReuse =
    reusableId !== null && reusableUrl !== null && (sameStoredKey || sameUrl);

  return {
    key: sameStoredKey || sameUrl ? (storedKey ?? currentKey) : currentKey,
    reusableId: canReuse ? reusableId : null,
    reusableUrl: canReuse ? reusableUrl : null,
  };
};

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  pdf: "application/pdf",
  csv: "text/csv",
  json: "application/json",
  txt: "text/plain",
};

export const contentTypeForFilename = (filename: string): string => {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[extension] ?? "application/octet-stream";
};
