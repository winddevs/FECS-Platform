import { revalidatePath, revalidateTag } from "next/cache";

import {
  IMMEDIATE_EXPIRY,
  REVALIDATE_SECRET_HEADER,
  isAuthorizedRevalidation,
  tagsForSlug,
} from "@/modules/lookbook-studio/server/revalidation";

const noStore = { "Cache-Control": "no-store" } as const;

/**
 * Lets out-of-process writers (seed, backfill, scripts) invalidate lookbook
 * caches. Secret-protected, POST only, and it can only touch the fixed lookbook
 * tags: the caller cannot choose a tag or a path.
 */
export async function POST(request: Request): Promise<Response> {
  const authorized = isAuthorizedRevalidation(
    request.headers.get(REVALIDATE_SECRET_HEADER),
    process.env.REVALIDATE_SECRET
  );
  if (!authorized) {
    return new Response(null, { status: 401, headers: noStore });
  }

  let slug: string | null = null;
  try {
    const body = (await request.json()) as { slug?: unknown };
    slug = typeof body.slug === "string" ? body.slug : null;
  } catch {
    // An empty or invalid body simply means "refresh everything lookbook".
  }

  for (const tag of tagsForSlug(slug)) {
    revalidateTag(tag, IMMEDIATE_EXPIRY);
  }
  revalidatePath("/[locale]/[countryCode]/lookbooks", "page");
  revalidatePath("/[locale]/[countryCode]/lookbooks/[slug]", "page");

  return new Response(null, { status: 204, headers: noStore });
}
