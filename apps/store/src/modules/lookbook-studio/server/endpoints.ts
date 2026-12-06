import { randomUUID } from "node:crypto";

import type { PayloadHandler, PayloadRequest } from "payload";
import { z } from "zod";

import { LOOKBOOK_MEDIA_POLICY_VERSION } from "../contracts";
import { mediaRevision } from "../media-policy";
import {
  createReadinessReport,
  findStructuralIssues,
  mergeIssues,
} from "../readiness";
import { validateCommerceMappings } from "./commerce";
import {
  buildMediaReviewState,
  collectReferencedMedia,
  relationId,
} from "./media";

type AnyRecord = Record<string, unknown>;

const unauthorized = () =>
  Response.json({ error: "Authentication required" }, { status: 401 });
const badRequest = (message: string) =>
  Response.json({ error: message }, { status: 400 });

const readBody = async (req: PayloadRequest): Promise<unknown> => {
  try {
    return req.json ? await req.json() : {};
  } catch {
    return {};
  }
};

const authenticatedUser = async (req: PayloadRequest) => {
  if (req.user) return req.user;
  try {
    const { user } = await req.payload.auth({ headers: req.headers });
    return user;
  } catch {
    return null;
  }
};

const routeId = (req: PayloadRequest): string | null => {
  const value = req.routeParams?.id;
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : null;
};

const findDraft = async (req: PayloadRequest, id: string) => {
  if (!req.user) return null;
  return req.payload.findByID({
    collection: "lookbooks",
    id,
    draft: true,
    depth: 0,
    overrideAccess: false,
    user: req.user,
    req,
  });
};

const stripRowIds = (rows: unknown): AnyRecord[] =>
  Array.isArray(rows)
    ? rows
        .filter(
          (row): row is AnyRecord => Boolean(row) && typeof row === "object"
        )
        .map((row) => {
          const next = { ...row };
          delete next.id;
          return next;
        })
    : [];

const duplicateSchema = z.object({
  sourceId: z.union([z.string(), z.number()]),
  sourceRevision: z.string().optional(),
  title: z.string().trim().min(1).max(180),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  season: z.string().trim().max(40).optional(),
});

export const duplicateLookbook: PayloadHandler = async (req) => {
  const user = await authenticatedUser(req);
  if (!user) return unauthorized();
  req.user = user;

  const parsed = duplicateSchema.safeParse(await readBody(req));
  if (!parsed.success) {
    return badRequest("Invalid duplicate request");
  }
  const input = parsed.data;

  let source: AnyRecord;
  try {
    source = (await findDraft(
      req,
      String(input.sourceId)
    )) as unknown as AnyRecord;
  } catch {
    return Response.json({ error: "Source not found" }, { status: 404 });
  }

  if (
    input.sourceRevision &&
    String(source.updatedAt ?? "") !== input.sourceRevision
  ) {
    return Response.json(
      { error: "Source changed. Reload before duplicating." },
      { status: 409 }
    );
  }

  const existing = await req.payload.find({
    collection: "lookbooks",
    where: { slug: { equals: input.slug } },
    limit: 1,
    depth: 0,
    draft: true,
    overrideAccess: false,
    user: req.user,
    req,
  });
  if (existing.docs.length > 0) {
    return Response.json(
      { error: "A lookbook with this slug already exists" },
      { status: 409 }
    );
  }

  const looks = stripRowIds(source.looks).map((look, index) => ({
    ...look,
    lookKey: `look-${randomUUID()}`,
    products: stripRowIds(look.products),
    title: look.title ?? `Look ${index + 1}`,
  }));

  try {
    const created = await req.payload.create({
      collection: "lookbooks",
      draft: true,
      overrideAccess: false,
      user: req.user,
      req,
      data: {
        title: input.title,
        slug: input.slug,
        season: input.season ?? source.season ?? null,
        campaignLabel: source.campaignLabel ?? null,
        collectionRef: source.collectionRef ?? null,
        contentKind: source.contentKind ?? "runway",
        description: source.description ?? null,
        cover: relationId(source.cover),
        looks,
        theme: source.theme ?? "studio-light",
        presentation: source.presentation ?? {
          loop: true,
          preset: "runway-v1",
        },
        seo: source.seo ?? {},
        assetReviews: [],
        releaseMedia: {},
        sourceLookbook: relationId(source.id),
        _status: "draft",
      } as never,
    });

    return Response.json({
      id: created.id,
      slug: created.slug,
      warnings: [
        "Media approvals were reset. Review every asset before publishing.",
      ],
    });
  } catch {
    return Response.json(
      { error: "Could not duplicate lookbook" },
      { status: 409 }
    );
  }
};

export const lookbookReadiness: PayloadHandler = async (req) => {
  const user = await authenticatedUser(req);
  if (!user) return unauthorized();
  req.user = user;
  const id = routeId(req);
  if (!id) return badRequest("Missing lookbook id");

  let lookbook: AnyRecord;
  try {
    lookbook = (await findDraft(req, id)) as unknown as AnyRecord;
  } catch {
    return Response.json({ error: "Lookbook not found" }, { status: 404 });
  }

  const mediaState = await buildMediaReviewState(req.payload, lookbook, req);
  const commerceIssues = await validateCommerceMappings(
    req.payload,
    lookbook,
    req
  );
  const issues = mergeIssues(
    findStructuralIssues(lookbook),
    mediaState.issues,
    commerceIssues
  );
  const report = createReadinessReport({
    lookbookId: id,
    revision: String(lookbook.updatedAt ?? "unknown"),
    issues,
  });

  return Response.json({ report, media: mediaState.media });
};

const reviewSchema = z.object({
  role: z.string().trim().min(1).max(240),
  mediaId: z.union([z.string(), z.number()]),
  decision: z.enum(["approved", "rejected", "pending"]),
  notes: z.string().trim().max(2000).optional(),
});

export const reviewLookbookAsset: PayloadHandler = async (req) => {
  const user = await authenticatedUser(req);
  if (!user) return unauthorized();
  req.user = user;
  const id = routeId(req);
  if (!id) return badRequest("Missing lookbook id");

  const parsed = reviewSchema.safeParse(await readBody(req));
  if (!parsed.success) return badRequest("Invalid review request");
  const input = parsed.data;

  let lookbook: AnyRecord;
  try {
    lookbook = (await findDraft(req, id)) as unknown as AnyRecord;
  } catch {
    return Response.json({ error: "Lookbook not found" }, { status: 404 });
  }

  const refs = await collectReferencedMedia(req.payload, lookbook, req);
  const ref = refs.find(
    (entry) =>
      entry.role === input.role && entry.mediaId === String(input.mediaId)
  );
  if (!ref) {
    return Response.json(
      { error: "Media is not used by this lookbook role" },
      { status: 422 }
    );
  }

  let revision: string;
  try {
    const media = (await req.payload.findByID({
      collection: "media",
      id: ref.mediaId,
      depth: 0,
      overrideAccess: false,
      user: req.user,
      req,
    })) as unknown as AnyRecord;
    revision = mediaRevision(media);
  } catch {
    return Response.json({ error: "Media not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const rows = Array.isArray(lookbook.assetReviews)
    ? lookbook.assetReviews.filter(
        (row): row is AnyRecord => Boolean(row) && typeof row === "object"
      )
    : [];
  const nextRow: AnyRecord = {
    role: input.role,
    media: ref.mediaId,
    derivativeRevision: revision,
    policyVersion: LOOKBOOK_MEDIA_POLICY_VERSION,
    decision: input.decision,
    notes: input.notes ?? null,
    reviewer: req.user.id,
    reviewedAt: now,
  };
  const existingIndex = rows.findIndex(
    (row) => row.role === input.role && relationId(row.media) === ref.mediaId
  );
  if (existingIndex >= 0) {
    nextRow.id = rows[existingIndex].id;
    rows[existingIndex] = nextRow;
  } else {
    rows.push(nextRow);
  }

  await req.payload.update({
    collection: "lookbooks",
    id,
    draft: true,
    overrideAccess: false,
    user: req.user,
    req,
    data: { assetReviews: rows, _status: "draft" } as never,
  });

  return Response.json({ ok: true, revision });
};
