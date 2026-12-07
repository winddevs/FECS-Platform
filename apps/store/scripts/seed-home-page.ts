/**
 * Creates the localized CMS-driven landing page (slug `home`).
 * Existing content is preserved unless FORCE_HOME_SEED=1 is set.
 *
 *   cd apps/store
 *   pnpm exec payload run scripts/seed-home-page.ts
 */
import "dotenv/config";
import config from "@payload-config";
import { getPayload } from "payload";

const force = process.env.FORCE_HOME_SEED === "1";
const payload = await getPayload({ config });
const context = { disableRevalidate: true };

const existing = await payload.find({
  collection: "pages",
  where: { slug: { equals: "home" } },
  limit: 1,
  depth: 0,
  locale: "vi",
  fallbackLocale: false,
  overrideAccess: true,
});

if (existing.docs.length > 0 && !force) {
  payload.logger.info("Home page already exists, skipping");
  process.exit(0);
}

const media = await payload.find({
  collection: "media",
  limit: 4,
  depth: 0,
  sort: "id",
  overrideAccess: true,
});
const imageAt = (index: number) => media.docs[index]?.id;

const copy = {
  vi: {
    title: "Trang chủ",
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
      eyebrow: "THE STYLING EDIT / 01",
      title: "Everyday,\nreconsidered.",
      description:
        "Những bản phối có chủ đích. Khám phá sự cân bằng giữa đường nét, chất liệu và chuyển động.",
      ctaLabel: "Khám phá Lookbook",
      ctaUrl: "/lookbooks",
    },
    selectedPieces: {
      title: "Selected pieces",
      ctaLabel: "Shop the look",
      ctaUrl: "/lookbooks",
      exploreLabel: "Khám phá",
    },
    closing: {
      eyebrow: "BIBAE STUDIOS",
      title: "Designed for everyday living.",
      text: "Hiện đại. Tinh tế. Tự nhiên.",
    },
  },
  en: {
    title: "Home",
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

const blockFor = (locale: "vi" | "en") => ({
  blockType: "biBaeLanding" as const,
  hero: {
    ...copy[locale].hero,
    primaryImage: imageAt(0),
    secondaryImage: imageAt(1),
  },
  newArrivals: copy[locale].newArrivals,
  editorial: { ...copy[locale].editorial, image: imageAt(2) },
  selectedPieces: copy[locale].selectedPieces,
  closing: copy[locale].closing,
});

const vi = copy.vi;
const page = await payload.create({
  collection: "pages",
  locale: "vi",
  data: {
    title: vi.title,
    slug: "home",
    hero: { type: "none" },
    layout: [blockFor("vi")],
    _status: "published",
    publishedAt: new Date().toISOString(),
  },
  depth: 0,
  overrideAccess: true,
  context,
});

await payload.update({
  collection: "pages",
  id: page.id,
  locale: "en",
  data: {
    title: copy.en.title,
    hero: { type: "none" },
    layout: [blockFor("en")],
    _status: "published",
  },
  depth: 0,
  overrideAccess: true,
  context,
});

payload.logger.info("Home page seeded in vi and en");
process.exit(0);
