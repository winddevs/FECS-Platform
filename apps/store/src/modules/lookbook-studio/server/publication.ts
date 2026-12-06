import { randomUUID } from "node:crypto";

import type {
  CollectionBeforeChangeHook,
  Payload,
  PayloadRequest,
} from "payload";
import { ValidationError } from "payload";

import {
  LOOKBOOK_MEDIA_POLICY_VERSION,
  type MediaReviewDecision,
} from "../contracts";
import { mediaRevision } from "../media-policy";
import {
  createReadinessReport,
  findStructuralIssues,
  mergeIssues,
} from "../readiness";
import { validateCommerceMappings } from "./commerce";
import { buildMediaReviewState, relationId } from "./media";

type AnyRecord = Record<string, unknown>;

const records = (value: unknown): AnyRecord[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is AnyRecord =>
          Boolean(entry) && typeof entry === "object"
      )
    : [];

const ensureLookKeys = (lookbook: AnyRecord): AnyRecord => {
  if (!Array.isArray(lookbook.looks)) return lookbook;
  return {
    ...lookbook,
    looks: records(lookbook.looks).map((look) => ({
      ...look,
      lookKey:
        typeof look.lookKey === "string" && look.lookKey.length > 0
          ? look.lookKey
          : `look-${randomUUID()}`,
    })),
  };
};

const loadCurrentMedia = async (
  payload: Payload,
  mediaId: string,
  req: PayloadRequest
): Promise<AnyRecord | null> => {
  try {
    return (await payload.findByID({
      collection: "media",
      id: mediaId,
      depth: 0,
      overrideAccess: false,
      req,
    })) as unknown as AnyRecord;
  } catch {
    return null;
  }
};

/**
 * Native array-row edits do not know the current immutable derivative. Fill it
 * when a review row is new or its media changes; preserve older revisions so a
 * later media change makes the approval stale instead of silently re-approving.
 */
export const normalizeAssetReviews = async (
  payload: Payload,
  data: AnyRecord,
  originalDoc: AnyRecord | undefined,
  req: PayloadRequest
): Promise<void> => {
  if (!Array.isArray(data.assetReviews)) return;

  const originals = new Map<string, AnyRecord>();
  for (const review of records(originalDoc?.assetReviews)) {
    if (typeof review.id === "string") originals.set(review.id, review);
  }

  const now = new Date().toISOString();
  const normalized: AnyRecord[] = [];

  for (const review of records(data.assetReviews)) {
    const next = { ...review };
    const id = typeof review.id === "string" ? review.id : null;
    const original = id ? originals.get(id) : undefined;
    const mediaId = relationId(review.media);
    const originalMediaId = relationId(original?.media);
    const mediaChanged = !original || mediaId !== originalMediaId;

    if (mediaId) {
      const media = await loadCurrentMedia(payload, mediaId, req);
      if (mediaChanged || !next.derivativeRevision) {
        next.derivativeRevision = media ? mediaRevision(media) : "unknown";
      }
    }

    if (mediaChanged) {
      next.reviewedAt = null;
    }
    if (!next.policyVersion) {
      next.policyVersion = LOOKBOOK_MEDIA_POLICY_VERSION;
    }

    const decision = next.decision as MediaReviewDecision | undefined;
    const approvalChanged =
      decision === "approved" && original?.decision !== "approved";
    if (approvalChanged || (decision === "approved" && !original)) {
      next.reviewer = req.user?.id ?? null;
      next.reviewedAt = now;
      next.policyVersion = LOOKBOOK_MEDIA_POLICY_VERSION;
    }

    normalized.push(next);
  }

  data.assetReviews = normalized;
};

export const prepareLookbookForSave: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  operation,
  req,
}) => {
  let next = ensureLookKeys(data as AnyRecord);
  data = next as typeof data;

  if (operation === "create" && !data._status) {
    data._status = "draft";
  }

  await normalizeAssetReviews(
    req.payload,
    data as AnyRecord,
    originalDoc as AnyRecord | undefined,
    req
  );

  if (data._status !== "published") {
    return data;
  }

  // Publish rechecks the same exact document/asset revisions that readiness
  // displayed. A client-provided readiness report is never trusted.
  const current = ensureLookKeys({
    ...(originalDoc as AnyRecord | undefined),
    ...(data as AnyRecord),
  });
  const structuralIssues = findStructuralIssues(current);
  const mediaState = await buildMediaReviewState(req.payload, current, req);
  const commerceIssues = await validateCommerceMappings(
    req.payload,
    current,
    req
  );
  const issues = mergeIssues(
    structuralIssues,
    mediaState.issues,
    commerceIssues
  );
  const report = createReadinessReport({
    lookbookId: String(current.id ?? originalDoc?.id ?? "new"),
    revision: String(current.updatedAt ?? originalDoc?.updatedAt ?? "new"),
    issues,
  });

  if (!report.ready) {
    throw new ValidationError({
      collection: "lookbooks",
      id: current.id ? String(current.id) : undefined,
      req,
      errors: issues
        .filter((entry) => entry.severity === "blocker")
        .map((entry) => ({
          path: entry.path,
          message: `${entry.code}: ${entry.lookKey ?? entry.mediaId ?? "lookbook"}`,
        })),
    });
  }

  data.releaseMedia = mediaState.releaseMedia;
  return data;
};
