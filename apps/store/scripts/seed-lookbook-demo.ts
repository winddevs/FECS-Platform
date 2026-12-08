import "dotenv/config";
import { access } from "node:fs/promises";

import config from "@payload-config";
import { getPayload } from "payload";

import { LOOKBOOK_MEDIA_POLICY_VERSION } from "../src/modules/lookbook-studio/contracts";

const payload = await getPayload({ config });
const user = await payload.findByID({
  collection: "users",
  id: 1,
  depth: 0,
  overrideAccess: true,
});

const sourceMedia = await payload.find({
  collection: "media",
  where: { id: { in: [8, 9, 10, 12, 13, 15, 16, 17, 18] } },
  limit: 9,
  depth: 0,
  overrideAccess: true,
});
const sources = sourceMedia.docs as unknown as {
  id: number;
  url: string;
  protectionStatus: string;
  updatedAt: string;
  width: number;
  height: number;
}[];
if (sources.length < 3) throw new Error("Expected local source media 8, 9, 10");

// Real background-removed cutouts (alpha PNG), produced by the Rust cutout
// engine and stored in the gitignored folder below. The seed deliberately does
// not draw a fake silhouette mask: a hand-made mask leaves studio backdrop
// around the model, which is not what a real cutout is. See
// docs/platform/operations/lookbook-studio/README.md, "Tạo cutout cho dữ liệu mẫu".
const cutoutDir =
  process.env.LOOKBOOK_CUTOUT_DIR ?? `${process.cwd()}/.lookbook-fixtures`;
const cutoutFiles = ["model-1.png", "model-2.png", "model-3.png"];
for (const file of cutoutFiles) {
  try {
    await access(`${cutoutDir}/${file}`);
  } catch {
    throw new Error(
      `Missing ${cutoutDir}/${file}. Generate it with the Rust /v1/cutout engine (docs/platform/operations/lookbook-studio/README.md).`
    );
  }
}
const createdModels: { id: number; updatedAt: string }[] = [];
for (let index = 0; index < 6; index += 1) {
  const filePath = `${cutoutDir}/${cutoutFiles[index % cutoutFiles.length]}`;
  const media = await payload.create({
    collection: "media",
    overrideAccess: false,
    user,
    data: {
      alt: `Local QA full-body cutout ${index + 1}`,
      watermarkProfile: "editorial",
    },
    filePath,
  });
  createdModels.push({
    id: Number(media.id),
    updatedAt: String(media.updatedAt),
  });
  console.log(
    `model ${index + 1}: media=${media.id} status=${media.protectionStatus}`
  );
}
// Product images for the rail: background-removed editorial cutouts, one Media
// per product. The look references them through `editorialImage`, so the
// catalogue photo (with its studio backdrop) is never shown in the rail.
const uniqueProductIds = [...new Set([7, 8, 10, 11, 12, 13])];
const productCutouts = new Map<number, { id: number; updatedAt: string }>();
for (const productId of uniqueProductIds) {
  const filePath = `${cutoutDir}/products/${productId}.png`;
  try {
    await access(filePath);
  } catch {
    throw new Error(
      `Missing ${filePath}. Generate it with the Rust /v1/cutout engine (docs/platform/operations/lookbook-studio/README.md).`
    );
  }
  const media = await payload.create({
    collection: "media",
    overrideAccess: false,
    user,
    data: {
      alt: `Local QA product cutout ${productId}`,
      watermarkProfile: "ecommerce",
    },
    filePath,
  });
  productCutouts.set(productId, {
    id: Number(media.id),
    updatedAt: String(media.updatedAt),
  });
  console.log(
    `product ${productId}: media=${media.id} status=${media.protectionStatus}`
  );
}
const cover = sources.find((media) => media.id === 9)!;
const lookKeys = [
  "look-local-1",
  "look-local-2",
  "look-local-3",
  "look-local-4",
  "look-local-5",
  "look-local-6",
];
const productIds = [7, 8, 10, 11, 12, 13, 7, 8, 10, 11, 12, 13];
const mediaForReview = [
  { role: "cover", mediaId: Number(cover.id), updatedAt: cover.updatedAt },
  ...createdModels.map((media, index) => ({
    role: `look:${lookKeys[index]}:model`,
    mediaId: media.id,
    updatedAt: media.updatedAt,
  })),
  ...lookKeys.flatMap((lookKey, lookIndex) =>
    [productIds[lookIndex * 2], productIds[lookIndex * 2 + 1]].map(
      (productId) => {
        const cutout = productCutouts.get(productId)!;
        return {
          role: `look:${lookKey}:product:${productId}`,
          mediaId: cutout.id,
          updatedAt: cutout.updatedAt,
        };
      }
    )
  ),
];
const assetReviews = mediaForReview.map((entry) => ({
  role: entry.role,
  media: entry.mediaId,
  derivativeRevision: entry.updatedAt,
  policyVersion: LOOKBOOK_MEDIA_POLICY_VERSION,
  decision: "approved",
  reviewer: user.id,
  reviewedAt: new Date().toISOString(),
}));

const staleLookbooks = await payload.find({
  collection: "lookbooks",
  where: {
    or: [
      { slug: { equals: "in-between" } },
      { slug: { equals: "atelier-local-01" } },
    ],
  },
  limit: 10,
  depth: 0,
  overrideAccess: true,
});
for (const stale of staleLookbooks.docs) {
  await payload.delete({
    collection: "lookbooks",
    id: stale.id,
    overrideAccess: false,
    user,
  });
}

const lookData = lookKeys.map((lookKey, index) => ({
  lookKey,
  title: `Look 0${index + 1}`,
  caption: "Synthetic local verification look",
  modelImage: createdModels[index].id,
  alt: `Model in synthetic local look ${index + 1}`,
  editorialOnly: false,
  products: [productIds[index * 2], productIds[index * 2 + 1]].map(
    (productId) => ({
      product: productId,
      editorialImage: productCutouts.get(productId)!.id,
    })
  ),
}));

const lookbook = await payload.create({
  collection: "lookbooks",
  draft: true,
  locale: "vi",
  overrideAccess: false,
  user,
  data: {
    title: "IN BETWEEN",
    slug: "in-between",
    collectionRef: "pcol_01M921QR6MVCJ6EJ2JYCWNKNK2",
    description: "Vẻ đẹp trong những điều vừa đủ",
    season: "SS27",
    campaignLabel: "Local verification",
    contentKind: "runway",
    cover: cover.id,
    theme: "studio-light",
    presentation: { loop: true, preset: "runway-v1" },
    seo: {
      title: "IN BETWEEN",
      description: "Vẻ đẹp trong những điều vừa đủ",
    },
    looks: lookData,
    assetReviews,
    _status: "draft",
  } as never,
});

console.log(`created draft lookbook ${lookbook.id}`);
const published = await payload.update({
  collection: "lookbooks",
  id: lookbook.id,
  overrideAccess: false,
  user,
  data: { _status: "published" } as never,
});
console.log(`published lookbook ${published.id} status=${published._status}`);

const createdLooks = (lookbook.looks ?? []) as { id: string }[];
await payload.update({
  collection: "lookbooks",
  id: lookbook.id,
  locale: "en",
  overrideAccess: false,
  user,
  data: {
    title: "IN BETWEEN",
    description: "Beauty in just enough",
    seo: {
      title: "IN BETWEEN",
      description: "Beauty in just enough",
    },
    looks: lookData.map((look, index) => ({
      ...look,
      id: createdLooks[index]?.id,
    })),
  } as never,
});
process.exit(0);
