import { timingSafeEqual } from "node:crypto";

/**
 * Cache invalidation for lookbook content written from another process.
 *
 * Next.js can only invalidate its cache from inside the server process. Payload
 * hooks also run in CLI scripts (seed, backfill, migrations), where
 * `revalidateTag` throws. In that case the hook asks the running server to do
 * it over a secret-protected route. Nothing here accepts a caller-chosen tag.
 */

export const LOOKBOOK_TAGS = ["lookbooks", "lookbooks-sitemap"] as const;

/**
 * Expire at once. `"max"` is stale-while-revalidate: the first request after a
 * publish still gets the old page. A lookbook that was just unpublished or
 * edited must not be served again, so these tags use immediate expiry.
 */
export const IMMEDIATE_EXPIRY = { expire: 0 } as const;
export const REVALIDATE_PATH = "/api/revalidate/lookbooks";
export const REVALIDATE_SECRET_HEADER = "x-revalidate-secret";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;
const REQUEST_TIMEOUT_MS = 3000;

/** The fixed tag set, plus the per-slug tag only for a well-formed slug. */
export const tagsForSlug = (slug?: string | null): string[] => {
  const tags: string[] = [...LOOKBOOK_TAGS];
  if (
    typeof slug === "string" &&
    slug.length <= MAX_SLUG_LENGTH &&
    SLUG_PATTERN.test(slug)
  ) {
    tags.push(`lookbook:${slug}`);
  }
  return tags;
};

/** Constant-time comparison. A missing or empty expected secret never matches. */
export const isAuthorizedRevalidation = (
  provided: string | null | undefined,
  expected: string | undefined
): boolean => {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    // Still do one comparison so timing does not depend on the length check.
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
};

const serverBase = (env: NodeJS.ProcessEnv): string | null => {
  const raw =
    env.REVALIDATE_URL ?? env.PAYLOAD_SERVER_URL ?? env.NEXT_PUBLIC_BASE_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
};

export type RevalidationOutcome = "sent" | "skipped" | "failed";

/**
 * Ask the running storefront to invalidate lookbook caches. Never throws:
 * saved content must not fail because the cache could not be refreshed. A
 * failure is reported to the caller, which logs it; cache TTL stays the bound.
 */
export const requestRevalidation = async ({
  slug,
  env = process.env,
  fetchImpl = fetch,
}: {
  slug?: string | null;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}): Promise<RevalidationOutcome> => {
  const secret = env.REVALIDATE_SECRET;
  const base = serverBase(env);
  if (!secret || !base) return "skipped";

  try {
    const response = await fetchImpl(`${base}${REVALIDATE_PATH}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [REVALIDATE_SECRET_HEADER]: secret,
      },
      body: JSON.stringify(slug ? { slug } : {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
};
