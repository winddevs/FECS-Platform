import { revalidatePath, revalidateTag } from "next/cache";
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
} from "payload";

import {
  IMMEDIATE_EXPIRY,
  requestRevalidation,
  tagsForSlug,
} from "@/modules/lookbook-studio/server/revalidation";

const paths = [
  "/[locale]/[countryCode]/lookbooks",
  "/[locale]/[countryCode]/lookbooks/[slug]",
  "/sitemap.xml",
] as const;

/**
 * Invalidate lookbook caches after a content change.
 *
 * Inside the Next server this calls `revalidateTag` directly. In a CLI process
 * (seed, backfill) Next has no cache to touch and throws, so the running server
 * is asked to do it instead. Neither path may fail the save itself.
 */
const revalidate = async (slug?: string | null): Promise<void> => {
  try {
    for (const tag of tagsForSlug(slug)) {
      revalidateTag(tag, IMMEDIATE_EXPIRY);
    }
    for (const path of paths) {
      revalidatePath(path, "page");
    }
    return;
  } catch {
    // Not inside a Next request: fall through to the server-side route.
  }

  const outcome = await requestRevalidation({ slug });
  if (outcome === "failed") {
    console.error(
      "Lookbook cache could not be refreshed; it will update when the cache expires."
    );
  }
};

export const revalidateLookbookPublish: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
}) => {
  await revalidate(doc?.slug);
  if (previousDoc?.slug && previousDoc.slug !== doc?.slug) {
    await revalidate(previousDoc.slug);
  }
  return doc;
};

export const revalidateLookbookDelete: CollectionAfterDeleteHook = async ({
  doc,
}) => {
  await revalidate(doc?.slug);
  return doc;
};

/** Called by Media/Product hooks because an asset or mapping changed. */
export const revalidateLookbookDependencies = async (): Promise<void> => {
  await revalidate();
};
