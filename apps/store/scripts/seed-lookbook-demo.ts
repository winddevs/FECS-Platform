import "dotenv/config";
import { writeFile } from "node:fs/promises";

import config from "@payload-config";
import { getPayload } from "payload";
import sharp from "sharp";

import { LOOKBOOK_MEDIA_POLICY_VERSION } from "../src/modules/lookbook-studio/contracts";

const payload = await getPayload({ config });
const user = await payload.findByID({
  collection: "users",
  id: 1,
  depth: 0,
  overrideAccess: true,
});

const products = await payload.find({
  collection: "products",
  where: { id: { in: [7, 8, 10] } },
  limit: 3,
  depth: 0,
  overrideAccess: true,
});

const sourceMedia = await payload.find({
  collection: "media",
  where: { id: { in: [8, 9, 10, 12, 13, 15] } },
  limit: 6,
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

const mask = Buffer.from(
  `<svg width="1024" height="1536" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="512" cy="210" rx="112" ry="142" fill="white"/>
    <path d="M440 345 Q512 310 584 345 L650 690 L790 1270 Q512 1370 234 1270 L374 690 Z" fill="white"/>
    <path d="M385 410 L160 930 Q150 980 205 990 L420 730 Z" fill="white"/>
    <path d="M639 410 L864 930 Q874 980 819 990 L604 730 Z" fill="white"/>
    <path d="M390 1240 L350 1480 L470 1480 L520 1040 Z" fill="white"/>
    <path d="M634 1240 L674 1480 L554 1480 L504 1040 Z" fill="white"/>
  </svg>`
);

const createdModels: { id: number; updatedAt: string }[] = [];
for (const [index, source] of sources
  .filter((media) => [8, 9, 10].includes(media.id))
  .entries()) {
  const response = await fetch(source.url);
  if (!response.ok) throw new Error(`Could not read ${source.url}`);
  const photo = Buffer.from(await response.arrayBuffer());
  const cutout = await sharp({
    create: {
      width: 1024,
      height: 1536,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: await sharp(photo)
          .resize(1024, 1536, { fit: "cover" })
          .png()
          .toBuffer(),
      },
      { input: mask, blend: "dest-in" },
    ])
    .png()
    .toBuffer();
  const filePath = `/tmp/lookbook-local-model-${index + 1}.png`;
  await writeFile(filePath, cutout);

  const media = await payload.create({
    collection: "media",
    overrideAccess: false,
    user,
    data: {
      alt: `Local QA synthetic full-body cutout ${index + 1}`,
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

const cover = sources.find((media) => media.id === 9)!;
const lookKeys = ["look-local-1", "look-local-2", "look-local-3"];
const productIds = products.docs.map((product) => Number(product.id));
const productMedia = products.docs.map((product) => ({
  productId: Number(product.id),
  thumbnailId: Number(product.thumbnail),
}));
const mediaForReview = [
  { role: "cover", mediaId: Number(cover.id), updatedAt: cover.updatedAt },
  ...createdModels.map((media, index) => ({
    role: `look:${lookKeys[index]}:model`,
    mediaId: media.id,
    updatedAt: media.updatedAt,
  })),
  ...productMedia.flatMap((entry) => {
    const media = sources.find((item) => item.id === entry.thumbnailId);
    return media
      ? [
          {
            role: `product:${entry.productId}`,
            mediaId: entry.thumbnailId,
            updatedAt: media.updatedAt,
          },
        ]
      : [];
  }),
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

const existing = await payload.find({
  collection: "lookbooks",
  where: { slug: { equals: "atelier-local-01" } },
  limit: 1,
  depth: 0,
  overrideAccess: true,
});
if (existing.docs[0]) {
  await payload.delete({
    collection: "lookbooks",
    id: existing.docs[0].id,
    overrideAccess: false,
    user,
  });
}

const lookbook = await payload.create({
  collection: "lookbooks",
  draft: true,
  overrideAccess: false,
  user,
  data: {
    title: "Atelier Local 01",
    slug: "atelier-local-01",
    description:
      "Local QA lookbook generated from licensed CMS media. Not for production.",
    season: "SS27",
    campaignLabel: "Local verification",
    contentKind: "runway",
    cover: cover.id,
    theme: "studio-light",
    presentation: { loop: true, preset: "runway-v1" },
    seo: {
      title: "Atelier Local 01",
      description: "Local QA lookbook for Runway and Studio.",
    },
    looks: lookKeys.map((lookKey, index) => ({
      lookKey,
      title: `Look 0${index + 1}`,
      caption: "Synthetic local verification look",
      modelImage: createdModels[index].id,
      alt: `Model in synthetic local look ${index + 1}`,
      editorialOnly: false,
      products: [
        {
          product: productIds[index],
        },
      ],
    })),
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
process.exit(0);
