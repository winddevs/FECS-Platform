import { listCollections } from "@lib/data/collections";
import config from "@payload-config";
import { cacheLife, cacheTag } from "next/cache";
import { getPayload } from "payload";

import {
  imageForRole,
  resolveReleasedImages,
} from "@/modules/lookbook-studio/server/public-media";
import {
  type LookbookIndexEntry,
  findPublishedLookbook,
  parseReleaseMedia,
  toEditorialLookbook,
  toIndexEntry,
} from "@/modules/lookbook-studio/server/read-model";
import type {
  EditorialLookbook,
  PublicImage,
} from "@/modules/runway/contracts";

export const getLookbookEditorial = async (
  slug: string,
  locale: string
): Promise<EditorialLookbook | null> => {
  "use cache";
  cacheTag("lookbooks", `lookbook:${slug}`);
  cacheLife("hours");

  const payload = await getPayload({ config });
  const doc = await findPublishedLookbook(payload, slug, locale);
  return doc ? toEditorialLookbook(payload, doc, locale) : null;
};

export const getLookbookEditorialById = async (
  id: string,
  locale: string
): Promise<EditorialLookbook | null> => {
  "use cache";
  cacheTag("lookbooks", `lookbook:${id}`);
  cacheLife("hours");

  const payload = await getPayload({ config });
  const result = await payload.find({
    collection: "lookbooks",
    where: {
      and: [{ id: { equals: id } }, { _status: { equals: "published" } }],
    },
    limit: 1,
    pagination: false,
    depth: 2,
    draft: false,
    locale: locale as never,
    fallbackLocale: false,
    overrideAccess: true, // published-only filter + select allowlist below
  });
  const doc = (result.docs[0] as unknown as Record<string, unknown>) ?? null;
  return doc ? toEditorialLookbook(payload, doc, locale) : null;
};

export type LookbookIndexQuery = {
  locale: string;
  page?: number;
  limit?: number;
  search?: string;
  season?: string;
  archived?: boolean;
};

export type LookbookIndexResult = {
  docs: LookbookIndexEntry[];
  total: number;
  totalPages: number;
};

type CachedLookbookIndexQuery = LookbookIndexQuery & {
  collectionIds: string[];
};

const matchingCollectionIds = async (search: string): Promise<string[]> => {
  try {
    const { collections } = await listCollections({ limit: "100" });
    const needle = search.toLowerCase();
    return collections
      .filter((collection) =>
        `${collection.title} ${collection.handle}`
          .toLowerCase()
          .includes(needle)
      )
      .map((collection) => collection.id);
  } catch {
    return [];
  }
};

const listLookbookIndexCached = async ({
  locale,
  page = 1,
  limit = 12,
  search,
  season,
  archived = false,
  collectionIds,
}: CachedLookbookIndexQuery): Promise<LookbookIndexResult> => {
  "use cache";
  cacheTag("lookbooks", "lookbooks-index", "collections");
  cacheLife("hours");

  const payload = await getPayload({ config });
  const where: Record<string, unknown> = {
    and: [
      { _status: { equals: "published" } },
      archived
        ? { archivedAt: { exists: true } }
        : { archivedAt: { exists: false } },
    ],
  };
  const filters = where.and as Record<string, unknown>[];
  if (search) {
    const alternatives: Record<string, unknown>[] = [
      { title: { like: search } },
      { slug: { like: search } },
    ];
    if (collectionIds.length > 0) {
      alternatives.push({ collectionRef: { in: collectionIds } });
    }
    filters.push({ or: alternatives });
  }
  if (season) {
    filters.push({ season: { equals: season } });
  }

  const result = await payload.find({
    collection: "lookbooks",
    where: where as never,
    sort: "-updatedAt",
    page: Math.max(1, page),
    limit: Math.min(24, Math.max(1, limit)),
    depth: 0,
    locale: locale as never,
    fallbackLocale: false,
    overrideAccess: true, // published-only filter + select allowlist below
    select: {
      title: true,
      slug: true,
      description: true,
      season: true,
      archivedAt: true,
      updatedAt: true,
      releaseMedia: true,
    },
  });

  const docs = result.docs as unknown as Record<string, unknown>[];
  const combined = Object.assign(
    {},
    ...docs.map((doc) => parseReleaseMedia(doc.releaseMedia))
  );
  const images = await resolveReleasedImages(payload, combined, locale, false);

  const entries = docs.flatMap((doc) => {
    const cover: PublicImage | null = imageForRole(
      images,
      "cover",
      typeof doc.title === "string" ? doc.title : "Lookbook"
    );
    const entry = toIndexEntry(doc, cover);
    return entry ? [entry] : [];
  });

  return {
    docs: entries,
    total: result.totalDocs,
    totalPages: result.totalPages,
  };
};

export const listLookbookIndex = async (
  query: LookbookIndexQuery
): Promise<LookbookIndexResult> => {
  const search = query.search?.trim() || undefined;
  const collectionIds = search ? await matchingCollectionIds(search) : [];
  return listLookbookIndexCached({ ...query, search, collectionIds });
};

export type { EditorialLookbook, LookbookIndexEntry };

/**
 * Returns the only active lookbook when there is exactly one, so the index can
 * be skipped in favour of the detail page.
 */
export const getSinglePublishedLookbook = async (
  locale: string
): Promise<LookbookIndexEntry | null> => {
  const { docs, total } = await listLookbookIndex({
    archived: false,
    limit: 1,
    locale,
  });
  return total === 1 ? (docs[0] ?? null) : null;
};

/**
 * Resolves the CMS lookbook-index link to the detail path for a single
 * lookbook. The returned path stays locale-relative for LocalizedClientLink.
 */
export const getLookbookIndexHref = async ({
  locale,
  href,
}: {
  locale: string;
  href: string;
}): Promise<string> => {
  if (href !== "/lookbooks") {
    return href;
  }
  const single = await getSinglePublishedLookbook(locale);
  return single ? `/lookbooks/${single.slug}` : href;
};
