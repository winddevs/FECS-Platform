import config from "@payload-config";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import { getPayload } from "payload";

const SAFE_SEGMENT = /^[a-z0-9-]+$/i;

export async function GET(req: Request): Promise<Response> {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get("slug") ?? "";
  const locale = searchParams.get("locale") ?? "vi";
  const countryCode = searchParams.get("countryCode") ?? "vn";
  const previewSecret = searchParams.get("previewSecret") ?? "";

  if (
    !process.env.PREVIEW_SECRET ||
    previewSecret !== process.env.PREVIEW_SECRET ||
    !SAFE_SEGMENT.test(slug) ||
    !SAFE_SEGMENT.test(locale) ||
    !SAFE_SEGMENT.test(countryCode)
  ) {
    return new Response("You are not allowed to preview this lookbook", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: req.headers });
  if (!user) {
    return new Response("You are not allowed to preview this lookbook", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const result = await payload.find({
    collection: "lookbooks",
    where: { slug: { equals: slug } },
    limit: 1,
    pagination: false,
    depth: 0,
    draft: true,
    locale: locale as never,
    fallbackLocale: false,
    overrideAccess: false,
    user,
  });
  if (result.docs.length === 0) {
    return new Response("Lookbook not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const draft = await draftMode();
  draft.enable();
  redirect(`/${locale}/${countryCode}/lookbooks/${slug}`);
}
