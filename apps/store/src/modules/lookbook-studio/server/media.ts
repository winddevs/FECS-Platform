import type { Payload, PayloadRequest } from "payload";

import {
  LOOKBOOK_MEDIA_POLICY_VERSION,
  type MediaReviewDecision,
  type ReleaseMediaEntry,
  type ReleaseMediaMap,
  type StudioMediaReviewItem,
  issue,
} from "../contracts";
import {
  type MediaLike,
  mediaRevision,
  releaseKey,
  validateMediaForRole,
} from "../media-policy";

export type MediaRoleKind = "cover" | "model" | "editorial" | "product";

export type ReferencedMedia = {
  key: string;
  role: string;
  kind: MediaRoleKind;
  mediaId: string;
  label: string;
  lookKey?: string;
};

type AnyRecord = Record<string, unknown>;
type LoadedReference = ReferencedMedia & {
  media: (MediaLike & { alt?: string | null }) | null;
};

export const relationId = (value: unknown): string | null => {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: string | number }).id;
    return id === undefined || id === null ? null : String(id);
  }
  return null;
};

const records = (value: unknown): AnyRecord[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is AnyRecord =>
          Boolean(entry) && typeof entry === "object"
      )
    : [];

const mapWithConcurrency = async <T, R>(
  items: readonly T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>
): Promise<R[]> => {
  const results = Array.from({ length: items.length }) as R[];
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await mapper(items[index]);
      }
    }
  );
  await Promise.all(workers);
  return results;
};

const productLabel = (product: AnyRecord | null, fallback: string): string => {
  const title = typeof product?.title === "string" ? product.title : "";
  return title || fallback;
};

/**
 * Collect each distinct media role used by the document. Product imagery is
 * included only when it comes from a reviewed Payload Media relation; raw
 * Medusa CDN thumbnails are deliberately ignored.
 */
export const collectReferencedMedia = async (
  payload: Payload,
  lookbook: AnyRecord,
  req?: PayloadRequest
): Promise<ReferencedMedia[]> => {
  const refs = new Map<string, ReferencedMedia>();
  const add = (ref: ReferencedMedia) => {
    if (!refs.has(ref.key)) {
      refs.set(ref.key, ref);
    }
  };

  const coverId = relationId(lookbook.cover);
  if (coverId) {
    add({
      key: releaseKey({ role: "cover", mediaId: coverId }),
      role: "cover",
      kind: "cover",
      mediaId: coverId,
      label: "Cover",
    });
  }

  for (const [index, look] of records(lookbook.looks).entries()) {
    const lookKey = String(look.lookKey ?? `look-${index + 1}`);
    const modelId = relationId(look.modelImage);
    if (modelId) {
      add({
        key: releaseKey({ role: `look:${lookKey}:model`, mediaId: modelId }),
        role: `look:${lookKey}:model`,
        kind: "model",
        mediaId: modelId,
        label: `${String(look.title ?? lookKey)} — model`,
        lookKey,
      });
    }

    for (const [productIndex, item] of records(look.products).entries()) {
      const productId = relationId(item.product);
      if (!productId) continue;

      const editorialId = relationId(item.editorialImage);
      if (editorialId) {
        add({
          key: releaseKey({
            role: `look:${lookKey}:product:${productId}`,
            mediaId: editorialId,
          }),
          role: `look:${lookKey}:product:${productId}`,
          kind: "editorial",
          mediaId: editorialId,
          label: `${String(look.title ?? lookKey)} — product ${productIndex + 1}`,
          lookKey,
        });
        continue;
      }

      let product: AnyRecord | null = null;
      try {
        product = (await payload.findByID({
          collection: "products",
          id: productId,
          depth: 0,
          overrideAccess: false,
          req,
        })) as unknown as AnyRecord;
      } catch {
        product = null;
      }
      const thumbnailId = relationId(product?.thumbnail);
      if (thumbnailId) {
        add({
          key: releaseKey({
            role: `product:${productId}`,
            mediaId: thumbnailId,
          }),
          role: `product:${productId}`,
          kind: "product",
          mediaId: thumbnailId,
          label: productLabel(product, `Product ${productIndex + 1}`),
        });
      }
    }
  }

  return [...refs.values()];
};

const loadMedia = async (
  payload: Payload,
  ref: ReferencedMedia,
  req?: PayloadRequest
): Promise<LoadedReference> => {
  try {
    const media = (await payload.findByID({
      collection: "media",
      id: ref.mediaId,
      depth: 0,
      overrideAccess: false,
      req,
    })) as unknown as MediaLike & { alt?: string | null };
    return { ...ref, media };
  } catch {
    return { ...ref, media: null };
  }
};

const findReview = (
  lookbook: AnyRecord,
  role: string,
  mediaId: string
): AnyRecord | null => {
  for (const review of records(lookbook.assetReviews)) {
    if (review.role === role && relationId(review.media) === mediaId) {
      return review;
    }
  }
  return null;
};

export const buildMediaReviewState = async (
  payload: Payload,
  lookbook: AnyRecord,
  req?: PayloadRequest
): Promise<{
  issues: ReturnType<typeof issue>[];
  media: StudioMediaReviewItem[];
  releaseMedia: ReleaseMediaMap;
}> => {
  const refs = await collectReferencedMedia(payload, lookbook, req);
  const loaded = await mapWithConcurrency(refs, 8, (ref) =>
    loadMedia(payload, ref, req)
  );
  const issues: ReturnType<typeof issue>[] = [];
  const media: StudioMediaReviewItem[] = [];
  const releaseMedia: ReleaseMediaMap = {};

  for (const entry of loaded) {
    const currentRevision = entry.media
      ? mediaRevision(entry.media)
      : "unknown";
    const review = findReview(lookbook, entry.role, entry.mediaId);
    const reviewMatches =
      review?.derivativeRevision === currentRevision &&
      review?.policyVersion === LOOKBOOK_MEDIA_POLICY_VERSION;
    const decision: MediaReviewDecision =
      reviewMatches && review?.decision === "approved"
        ? "approved"
        : reviewMatches && review?.decision === "rejected"
          ? "rejected"
          : "pending";

    if (!entry.media) {
      issues.push(
        issue("MEDIA_REQUIRED", entry.role, {
          mediaId: entry.mediaId,
          lookKey: entry.lookKey,
        })
      );
    }

    const mediaCodes = entry.media
      ? validateMediaForRole(entry.media, entry.kind)
      : [];
    for (const code of mediaCodes) {
      issues.push(
        issue(code, entry.role, {
          mediaId: entry.mediaId,
          lookKey: entry.lookKey,
        })
      );
    }

    if (decision !== "approved") {
      issues.push(
        issue("ASSET_QA_STALE", entry.role, {
          mediaId: entry.mediaId,
          lookKey: entry.lookKey,
        })
      );
    }

    const technicalBlockers = mediaCodes.length > 0;
    if (entry.media && !technicalBlockers && decision === "approved") {
      const release: ReleaseMediaEntry = {
        mediaId: entry.mediaId,
        revision: currentRevision,
        role: entry.role,
        url: String(entry.media.url),
        width: Number(entry.media.width),
        height: Number(entry.media.height),
        alt:
          typeof entry.media.alt === "string" && entry.media.alt
            ? entry.media.alt
            : entry.label,
      };
      releaseMedia[entry.key] = release;
    }

    media.push({
      key: entry.key,
      role: entry.role,
      mediaId: entry.mediaId,
      label: entry.label,
      revision: currentRevision,
      protectionStatus: entry.media?.protectionStatus ?? "missing",
      thumbnailUrl:
        entry.media && mediaCodes.includes("ORIGINAL_NOT_PRIVATE") === false
          ? String(entry.media.url)
          : null,
      decision,
      issues: mediaCodes,
    });
  }

  return { issues, media, releaseMedia };
};

export const findReleaseForRole = (
  releaseMedia: ReleaseMediaMap | null | undefined,
  role: string,
  mediaId: string | null
): ReleaseMediaEntry | null => {
  if (!releaseMedia || !mediaId) return null;
  const entry = releaseMedia[releaseKey({ role, mediaId })];
  return entry?.revision ? entry : null;
};
