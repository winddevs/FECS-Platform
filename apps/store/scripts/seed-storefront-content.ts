/**
 * Idempotent production seed for the localized storefront chrome and landing.
 *
 * - Header: three reference links for vi/en (only fills an empty menu).
 * - Home: a `home` page with the BiBaeLanding block, using the campaign media
 *   `bb-15.jpg` and `bb-9.jpg` by filename (never "first media").
 *
 * Existing content is preserved unless STOREFRONT_SEED_OVERWRITE=1 is set.
 * Run before `release store` so the build sees the final CMS content:
 *
 *   scripts/deploy.sh seed-content
 *   scripts/deploy.sh release store
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";

import config from "@payload-config";
import type { BiBaeLandingBlock, Page } from "@payload-types";
import { getPayload } from "payload";

const overwrite = process.env.STOREFRONT_SEED_OVERWRITE === "1";
const payload = await getPayload({ config });
const context = { disableRevalidate: true };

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

const copy = {
  vi: {
    hero: {
      eyebrow: "BIBAE / THE COLLECTION",
      title: "IN BETWEEN",
      subtitle: "Vẻ đẹp trong những điều vừa đủ.",
      ctaLabel: "Khám phá bộ sưu tập",
      ctaUrl: "/collections/in-between",
    },
    newArrivals: {
      title: "Thiết kế mới",
      viewAllLabel: "Xem tất cả",
      viewAllUrl: "/store",
    },
    editorial: {
      eyebrow: "GÓC PHỐI ĐỒ / 01",
      title: "Mỗi ngày,\nđược nâng niu.",
      description:
        "Những bản phối có chủ đích. Khám phá sự cân bằng giữa đường nét, chất liệu và chuyển động.",
      ctaLabel: "Khám phá Lookbook",
      ctaUrl: "/lookbooks",
    },
    selectedPieces: {
      title: "Thiết kế tuyển chọn",
      ctaLabel: "Mua theo Look",
      ctaUrl: "/lookbooks",
      exploreLabel: "Khám phá",
    },
    closing: {
      eyebrow: "BIBAE STUDIOS",
      title: "Thiết kế cho cuộc sống thường ngày.",
      text: "Hiện đại. Tinh tế. Tự nhiên.",
    },
  },
  en: {
    hero: {
      eyebrow: "BIBAE / THE COLLECTION",
      title: "IN BETWEEN",
      subtitle: "Beauty in just enough.",
      ctaLabel: "Explore the collection",
      ctaUrl: "/collections/in-between",
    },
    newArrivals: {
      title: "New designs",
      viewAllLabel: "View all",
      viewAllUrl: "/store",
    },
    editorial: {
      eyebrow: "THE STYLING EDIT / 01",
      title: "Everyday,\nreconsidered.",
      description:
        "Intentional combinations. Explore the balance between silhouette, material and movement.",
      ctaLabel: "Explore the Lookbook",
      ctaUrl: "/lookbooks",
    },
    selectedPieces: {
      title: "Selected pieces",
      ctaLabel: "Shop the look",
      ctaUrl: "/lookbooks",
      exploreLabel: "Discover",
    },
    closing: {
      eyebrow: "BIBAE STUDIOS",
      title: "Designed for everyday living.",
      text: "Modern. Refined. Natural.",
    },
  },
} as const;

const mediaFor = async (filename: string): Promise<number> => {
  const result = await payload.find({
    collection: "media",
    where: { url: { like: filename } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const id = result.docs[0]?.id;
  if (typeof id !== "number") {
    throw new Error(
      `Missing required campaign media "${filename}". Upload it in CMS > Media before seeding.`
    );
  }
  return id;
};

const heroPrimary = await mediaFor("bb-15.jpg");
const heroSecondary = await mediaFor("bb-9.jpg");

payload.logger.info(
  `Storefront seed: campaign media ${heroPrimary} / ${heroSecondary} (overwrite=${overwrite})`
);

const landingBlock = (locale: "vi" | "en"): BiBaeLandingBlock => ({
  blockType: "biBaeLanding",
  id: randomUUID(),
  hero: {
    ...copy[locale].hero,
    primaryImage: heroPrimary,
    secondaryImage: heroSecondary,
  },
  newArrivals: copy[locale].newArrivals,
  editorial: { ...copy[locale].editorial, image: heroSecondary },
  selectedPieces: copy[locale].selectedPieces,
  closing: copy[locale].closing,
});

const mergeLanding = (
  layout: Page["layout"],
  locale: "vi" | "en"
): Page["layout"] => {
  const next = [...layout];
  const index = next.findIndex((block) => block.blockType === "biBaeLanding");
  const block = landingBlock(locale);

  if (index >= 0) {
    const existing = next[index];
    if (existing.blockType === "biBaeLanding") {
      block.id = existing.id;
    }
    next[index] = block;
  } else {
    next.unshift(block);
  }
  return next;
};

for (const locale of ["vi", "en"] as const) {
  const header = await payload.findGlobal({
    slug: "header",
    locale,
    depth: 0,
    fallbackLocale: false,
    overrideAccess: true,
  });

  if ((header.navItems?.length ?? 0) === 0 || overwrite) {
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
    payload.logger.info(`Header ${locale}: localized navigation ready`);
  } else {
    payload.logger.info(`Header ${locale}: existing navigation preserved`);
  }

  const existing = await payload.find({
    collection: "pages",
    where: { slug: { equals: "home" } },
    limit: 1,
    depth: 0,
    locale,
    fallbackLocale: false,
    overrideAccess: true,
  });
  const page = existing.docs[0];

  if (!page) {
    if (locale === "vi") {
      await payload.create({
        collection: "pages",
        locale,
        data: {
          title: "Home",
          slug: "home",
          hero: { type: "none" },
          layout: [landingBlock(locale)],
          _status: "published",
          publishedAt: new Date().toISOString(),
        },
        depth: 0,
        overrideAccess: true,
        context,
      });
      payload.logger.info("Home page created (vi)");
    }
    continue;
  }

  const hasLanding = page.layout.some(
    (block) => block.blockType === "biBaeLanding"
  );
  if (hasLanding && !overwrite) {
    payload.logger.info(`Home ${locale}: existing landing block preserved`);
    continue;
  }

  await payload.update({
    collection: "pages",
    id: page.id,
    locale,
    data: {
      hero: { type: "none" },
      layout: mergeLanding(page.layout, locale),
      _status: "published",
    },
    depth: 0,
    overrideAccess: true,
    context,
  });
  payload.logger.info(`Home ${locale}: landing block ready`);
}

process.exit(0);
