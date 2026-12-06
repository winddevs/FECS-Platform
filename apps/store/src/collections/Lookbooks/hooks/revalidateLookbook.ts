import { revalidatePath, revalidateTag } from "next/cache";
import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
} from "payload";

const paths = ["/[locale]/[countryCode]/lookbooks/[slug]", "/sitemap.xml"];

const safeRevalidateTag = (tag: string): void => {
  try {
    revalidateTag(tag, "max");
  } catch {
    // Payload can run from CLI/seed scripts where Next's static-generation
    // store is unavailable. The content is saved; cache TTL remains bounded.
  }
};

const safeRevalidatePath = (path: string): void => {
  try {
    revalidatePath(path, "page");
  } catch {
    // See safeRevalidateTag.
  }
};

const revalidate = (slug?: string | null): void => {
  safeRevalidateTag("lookbooks");
  safeRevalidateTag("lookbooks-sitemap");
  if (slug) {
    safeRevalidateTag(`lookbook:${slug}`);
  }
  for (const path of paths) {
    safeRevalidatePath(path);
  }
  safeRevalidatePath("/[locale]/[countryCode]/lookbooks");
};

export const revalidateLookbookPublish: CollectionAfterChangeHook = ({
  doc,
  previousDoc,
}) => {
  revalidate(doc?.slug);
  if (previousDoc?.slug && previousDoc.slug !== doc?.slug) {
    revalidate(previousDoc.slug);
  }
  return doc;
};

export const revalidateLookbookDelete: CollectionAfterDeleteHook = ({
  doc,
}) => {
  revalidate(doc?.slug);
  return doc;
};

/** Called by Media/Product hooks because an asset or mapping changed. */
export const revalidateLookbookDependencies = (): void => {
  revalidate();
};
