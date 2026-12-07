/**
 * Seeds the localized primary header navigation from the COS/TOTEME reference.
 * Existing CMS navigation is preserved unless FORCE_HEADER_SEED=1 is set.
 *
 *   cd apps/store
 *   pnpm exec payload run scripts/seed-header-nav.ts
 *
 * Set FORCE_HEADER_SEED=1 to overwrite existing CMS navigation.
 */
import "dotenv/config";
import config from "@payload-config";
import { getPayload } from "payload";

const force = process.env.FORCE_HEADER_SEED === "1";

const navigation = {
  vi: [
    { label: "Hàng mới", url: "/store?sortBy=created_at" },
    { label: "Bộ sưu tập", url: "/collections/in-between" },
    { label: "Lookbook", url: "/lookbooks" },
  ],
  en: [
    { label: "New arrivals", url: "/store?sortBy=created_at" },
    { label: "Collections", url: "/collections/in-between" },
    { label: "Lookbook", url: "/lookbooks" },
  ],
} as const;

const payload = await getPayload({ config });
const context = { disableRevalidate: true };

for (const locale of ["vi", "en"] as const) {
  const existing = await payload.findGlobal({
    slug: "header",
    locale,
    depth: 0,
    fallbackLocale: false,
    overrideAccess: true,
  });

  if ((existing.navItems?.length ?? 0) > 0 && !force) {
    payload.logger.info(`Header ${locale}: navigation exists, skipping`);
    continue;
  }

  await payload.updateGlobal({
    slug: "header",
    locale,
    data: {
      navItems: navigation[locale].map((item) => ({
        type: "link" as const,
        linkFields: {
          link: {
            type: "custom" as const,
            newTab: false,
            label: item.label,
            url: item.url,
          },
        },
      })),
    },
    depth: 0,
    overrideAccess: true,
    context,
  });
  payload.logger.info(`Header ${locale}: reference navigation seeded`);
}

process.exit(0);
