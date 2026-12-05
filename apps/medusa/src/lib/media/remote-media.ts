import { isIP } from "node:net";

const DEFAULT_MAX_BYTES = 50 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
]);

const positiveInt = (
  value: string | undefined,
  fallback: number,
  minimum: number
): number => {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : fallback;
};

export const mediaFetchMaxBytes = (
  env: Record<string, string | undefined> = process.env
): number =>
  positiveInt(env.MEDUSA_MEDIA_FETCH_MAX_BYTES, DEFAULT_MAX_BYTES, 1024);

export const mediaFetchTimeoutMs = (
  env: Record<string, string | undefined> = process.env
): number =>
  positiveInt(env.MEDUSA_MEDIA_FETCH_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 1000);

const isPrivateIpv4 = (hostname: string): boolean => {
  const parts = hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
};

const isPrivateHostname = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    BLOCKED_HOSTNAMES.has(normalized) ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".internal") ||
    !normalized.includes(".")
  ) {
    return true;
  }
  const ipVersion = isIP(normalized);
  if (ipVersion === 4) {
    return isPrivateIpv4(normalized);
  }
  if (ipVersion === 6) {
    return true;
  }
  return false;
};

const configuredPrefixes = (
  env: Record<string, string | undefined>
): string[] => {
  const prefixes: string[] = [];
  const add = (value: string | undefined) => {
    const trimmed = value?.trim().replace(/\/+$/, "");
    if (trimmed && !prefixes.includes(trimmed)) {
      prefixes.push(trimmed);
    }
  };

  for (const origin of (env.MEDUSA_MEDIA_FETCH_ALLOWED_ORIGINS ?? "").split(
    ","
  )) {
    add(origin);
  }

  const endpoint = env.S3_ENDPOINT?.trim();
  const bucket = env.S3_BUCKET?.trim();
  if (endpoint && bucket) {
    add(`${endpoint.replace(/\/+$/, "")}/${bucket}`);
  }
  add(env.S3_FILE_URL);
  add(env.BACKEND_URL ? `${env.BACKEND_URL}/admin/media` : undefined);
  return prefixes;
};

/**
 * Returns true only for an explicit, configured media source. Redirects are
 * rejected by the caller, so an allowlisted origin cannot bounce a request to
 * a private address.
 */
export const isAllowedMediaFetchUrl = (
  value: string,
  env: Record<string, string | undefined> = process.env
): boolean => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username ||
    url.password
  ) {
    return false;
  }

  const allowPrivate = env.MEDUSA_MEDIA_FETCH_ALLOW_PRIVATE === "true";
  if (!allowPrivate && isPrivateHostname(url.hostname)) {
    return false;
  }

  return configuredPrefixes(env).some((prefix) => {
    let allowed: URL;
    try {
      allowed = new URL(prefix);
    } catch {
      return false;
    }
    if (!allowPrivate && isPrivateHostname(allowed.hostname)) {
      return false;
    }
    return (
      url.origin === allowed.origin &&
      (url.pathname === allowed.pathname ||
        url.pathname.startsWith(`${allowed.pathname.replace(/\/+$/, "")}/`))
    );
  });
};

/** Reads at most `maxBytes`; an oversized response is cancelled, not buffered. */
export const readResponseBytesWithLimit = async (
  response: Response,
  maxBytes: number
): Promise<Buffer> => {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error(`Media download is too large (limit ${maxBytes} bytes)`);
  }

  if (!response.body) {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > maxBytes) {
      throw new Error(`Media download is too large (limit ${maxBytes} bytes)`);
    }
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    const chunk = Buffer.from(value);
    total += chunk.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`Media download is too large (limit ${maxBytes} bytes)`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};
