import config from "@payload-config";
import { cacheTag } from "next/cache";
import { getPayload, type TypedLocale } from "payload";

export const getPageBySlug = async ({
  slug,
  locale,
  draft = false,
}: {
  slug: string;
  locale: TypedLocale;
  draft?: boolean;
}) => {
  "use cache";
  cacheTag("pages", `page:${slug}`);

  const payload = await getPayload({ config });
  const result = await payload.find({
    collection: "pages",
    draft,
    limit: 1,
    pagination: false,
    depth: 2,
    locale,
    overrideAccess: draft,
    where: {
      slug: {
        equals: slug,
      },
    },
  });

  return result.docs?.[0] ?? null;
};
