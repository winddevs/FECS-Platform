import config from "@payload-config";
import { headers } from "next/headers";
import { getPayload } from "payload";

import type { EditorialLookbook } from "@/modules/runway/contracts";

import type { ReleaseMediaMap } from "../contracts";
import { mediaRevision, validateMediaForRole } from "../media-policy";
import { collectReferencedMedia, relationId } from "./media";
import { toEditorialLookbook } from "./read-model";

const loadDraftMedia = async (
  slug: string,
  locale: string
): Promise<EditorialLookbook | null> => {
  const payload = await getPayload({ config });
  const requestHeaders = await headers();
  const { user } = await payload.auth({ headers: requestHeaders });
  if (!user) return null;

  const result = await payload.find({
    collection: "lookbooks",
    where: { slug: { equals: slug } },
    limit: 1,
    pagination: false,
    depth: 2,
    draft: true,
    locale: locale as never,
    fallbackLocale: false,
    overrideAccess: false,
    user,
  });
  const doc = result.docs[0] as unknown as Record<string, unknown> | undefined;
  if (!doc) return null;

  // Preview uses the current protected working derivatives, including assets
  // that are still awaiting visual approval. It is authenticated and no-store;
  // it never resolves the public release snapshot or private originals.
  const refs = await collectReferencedMedia(payload, doc);
  const releaseMedia: ReleaseMediaMap = {};
  for (const ref of refs) {
    try {
      const media = await payload.findByID({
        collection: "media",
        id: ref.mediaId,
        depth: 0,
        overrideAccess: false,
        user,
      });
      const codes = validateMediaForRole(media, ref.kind);
      if (codes.length > 0) continue;
      releaseMedia[ref.key] = {
        mediaId: ref.mediaId,
        revision: mediaRevision(media),
        role: ref.role,
        url: String(media.url),
        width: Number(media.width),
        height: Number(media.height),
        alt: ref.label,
      };
    } catch {
      // Missing/unauthorized media simply stays absent in preview.
    }
  }

  return toEditorialLookbook(payload, { ...doc, releaseMedia }, locale);
};

/** No cache wrapper here: preview must always be authenticated and no-store. */
export const getPreviewLookbook = async (
  slug: string,
  locale: string
): Promise<EditorialLookbook | null> => loadDraftMedia(slug, locale);

export { relationId };
