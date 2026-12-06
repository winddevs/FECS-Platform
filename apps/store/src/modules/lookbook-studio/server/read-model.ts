import type { Payload } from "payload";

import type {
  EditorialLookbook,
  PublicImage,
} from "@/modules/runway/contracts";

import type { ReleaseMediaMap } from "../contracts";
import { imageForRole, resolveReleasedImages } from "./public-media";

type AnyRecord = Record<string, unknown>;

const records = (value: unknown): AnyRecord[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is AnyRecord =>
          Boolean(entry) && typeof entry === "object"
      )
    : [];

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

const relationId = (value: unknown): string | null => {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (value && typeof value === "object" && "id" in value) {
    return String((value as { id: string | number }).id);
  }
  return null;
};

export const parseReleaseMedia = (value: unknown): ReleaseMediaMap => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const map: ReleaseMediaMap = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== "object") continue;
    const candidate = entry as Partial<ReleaseMediaMap[string]>;
    if (
      typeof candidate.mediaId === "string" &&
      typeof candidate.revision === "string" &&
      typeof candidate.role === "string" &&
      typeof candidate.url === "string" &&
      typeof candidate.width === "number" &&
      typeof candidate.height === "number" &&
      typeof candidate.alt === "string"
    ) {
      map[key] = candidate as ReleaseMediaMap[string];
    }
  }
  return map;
};

const publishedLocaleText = (value: unknown, fallback = ""): string =>
  text(value, fallback);

/**
 * Convert a Payload document to a safe editorial projection. Private review
 * rows and manifests are never selected; only the server-created release
 * snapshot is used for public images.
 */
export const toEditorialLookbook = async (
  payload: Payload,
  doc: AnyRecord,
  locale: string
): Promise<EditorialLookbook | null> => {
  const id = relationId(doc.id);
  const slug = text(doc.slug);
  if (!id || !slug) return null;

  const images = await resolveReleasedImages(
    payload,
    parseReleaseMedia(doc.releaseMedia),
    locale
  );

  const coverImage = imageForRole(
    images,
    "cover",
    publishedLocaleText(doc.title, "Lookbook cover")
  );
  const looks = [];

  for (const [index, look] of records(doc.looks).entries()) {
    const lookKey = text(look.lookKey, `look-${index + 1}`);
    const title = text(look.title, lookKey);
    const alt = text(look.alt, title);
    const modelId = relationId(look.modelImage);
    const model = modelId
      ? imageForRole(images, `look:${lookKey}:model`, alt)
      : null;
    if (!model) continue;

    const products = [];
    for (const item of records(look.products)) {
      const cmsProductId = relationId(item.product);
      if (!cmsProductId) continue;

      const product = (item.product ?? {}) as AnyRecord;
      const medusaId = text(product.medusa_id) || null;
      const editorialId = relationId(item.editorialImage);
      const role = editorialId
        ? `look:${lookKey}:product:${cmsProductId}`
        : `product:${cmsProductId}`;
      const image = imageForRole(images, role, text(product.title, title));

      products.push({
        cmsProductId,
        medusaId,
        variantHint:
          typeof item.variantHint === "string" && item.variantHint
            ? item.variantHint
            : null,
        image,
      });
    }

    looks.push({
      key: lookKey,
      title,
      caption: text(look.caption) || null,
      alt,
      model,
      editorialOnly: look.editorialOnly === true,
      products,
    });
  }

  const cover: PublicImage | null = coverImage;
  return {
    id,
    slug,
    title: text(doc.title, slug),
    description: text(doc.description),
    collectionRef: text(doc.collectionRef) || null,
    seoTitle: text((doc.seo as AnyRecord | undefined)?.title) || null,
    seoDescription:
      text((doc.seo as AnyRecord | undefined)?.description) || null,
    cover,
    theme: doc.theme === "studio-dark" ? "studio-dark" : "studio-light",
    loop: (doc.presentation as AnyRecord | undefined)?.loop !== false,
    looks,
  };
};

export const findPublishedLookbook = async (
  payload: Payload,
  slug: string,
  locale: string
): Promise<AnyRecord | null> => {
  const result = await payload.find({
    collection: "lookbooks",
    where: {
      and: [{ slug: { equals: slug } }, { _status: { equals: "published" } }],
    },
    limit: 1,
    pagination: false,
    depth: 2,
    draft: false,
    locale: locale as never,
    fallbackLocale: false,
    // System access is required to read the admin-only release snapshot. The
    // published filter and select allowlist keep the projection public-safe.
    overrideAccess: true,
    select: {
      title: true,
      slug: true,
      description: true,
      cover: true,
      collectionRef: true,
      releaseMedia: true,
      theme: true,
      presentation: true,
      looks: true,
      seo: true,
    },
  });

  return (result.docs[0] as unknown as AnyRecord | undefined) ?? null;
};

export type LookbookIndexEntry = {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover: PublicImage | null;
  season: string | null;
  archivedAt: string | null;
  updatedAt: string;
};

export const toIndexEntry = (
  doc: AnyRecord,
  cover: PublicImage | null
): LookbookIndexEntry | null => {
  const id = relationId(doc.id);
  const slug = text(doc.slug);
  if (!id || !slug) return null;
  return {
    id,
    slug,
    title: text(doc.title, slug),
    description: text(doc.description),
    cover,
    season: text(doc.season) || null,
    archivedAt: text(doc.archivedAt) || null,
    updatedAt: text(doc.updatedAt, new Date(0).toISOString()),
  };
};
