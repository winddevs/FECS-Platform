/**
 * Protects media that existed before IMAGE_PROTECTION_URL was enabled.
 *
 * New uploads go straight to the private prefix.  Legacy uploads are still
 * public under cms/media, so this script:
 *   1. copies each original (and its generated sizes) to cms/originals,
 *   2. runs the protection engine,
 *   3. replaces the public object with the protected derivative,
 *   4. stores the provenance manifest on the media record.
 *
 * Run from apps/store with the same env as the app plus IMAGE_PROTECTION_URL:
 *
 *   IMAGE_PROTECTION_URL=http://127.0.0.1:8090 \
 *   IMAGE_PROTECTION_API_KEY=... \
 *   pnpm exec payload run scripts/backfill-image-protection.ts
 *
 * Options:
 *   DRY_RUN=1                list work without writing
 *   BACKFILL_MEDIA_ID=123    only one media row
 *   BACKFILL_LIMIT=25        stop after 25 rows
 *   BACKFILL_INCLUDE_PROTECTED=1  reprocess already protected rows
 */
import { randomBytes } from "node:crypto";

import config from "@payload-config";
import { getPayload } from "payload";

import {
  protectImage,
  type ProtectionManifest,
} from "../src/lib/image-protection/client";
import {
  IMAGE_PROTECTION_ALLOW_UNPROTECTED,
  IMAGE_PROTECTION_ENABLED,
  ORIGINAL_MEDIA_PREFIX,
  type ImageProtectionProfile,
  type VisibleWatermarkMode,
} from "../src/lib/image-protection/config";
import {
  assertMediaCanBeStored,
  isProtectedRasterImage,
} from "../src/lib/image-protection/policy";
import { deriveProtectionState } from "../src/lib/image-protection/protection-state";
import {
  productImageMinWidth,
  productImageQualityWarning,
  sourceDimensionsFromManifest,
} from "../src/lib/image-protection/quality";
import {
  getObjectBytes,
  objectExists,
  originalMediaKey,
  publicMediaKey,
  putOriginalObjectIfAbsent,
  putPublicObject,
} from "../src/lib/image-protection/storage";
import type { Media } from "../src/payload-types";

const PROFILES = new Set<ImageProtectionProfile>([
  "editorial",
  "ecommerce",
  "social",
]);

type MediaSizes = NonNullable<Media["sizes"]>;
type MediaSize = NonNullable<MediaSizes[keyof MediaSizes]>;

const dryRun = process.env.DRY_RUN === "1";
const includeProtected = process.env.BACKFILL_INCLUDE_PROTECTED === "1";
const targetId = process.env.BACKFILL_MEDIA_ID
  ? Number(process.env.BACKFILL_MEDIA_ID)
  : null;
const limit = process.env.BACKFILL_LIMIT
  ? Number(process.env.BACKFILL_LIMIT)
  : Number.POSITIVE_INFINITY;

if (!IMAGE_PROTECTION_ENABLED) {
  throw new Error("IMAGE_PROTECTION_URL is required for the backfill");
}
if (targetId !== null && !Number.isInteger(targetId)) {
  throw new Error("BACKFILL_MEDIA_ID must be an integer");
}

const payload = await getPayload({ config });

const asProfile = (value: unknown): ImageProtectionProfile =>
  typeof value === "string" && PROFILES.has(value as ImageProtectionProfile)
    ? (value as ImageProtectionProfile)
    : "ecommerce";

const asVisibleMode = (value: unknown): VisibleWatermarkMode =>
  value === "omit" ? "omit" : "auto";

const sourceKeyFor = (doc: Media, filename: string): string => {
  if (doc.prefix === ORIGINAL_MEDIA_PREFIX) {
    return originalMediaKey(filename);
  }
  if (doc.prefix && doc.prefix !== "cms/media") {
    return `${doc.prefix.replace(/\/+$/, "")}/${filename}`;
  }
  return publicMediaKey(filename);
};

const publicSizeKeyFor = (filename: string): string => publicMediaKey(filename);

type PreparedSize = {
  name: string;
  size: MediaSize;
  bytes: Buffer;
};

const prepareOriginal = async (
  doc: Media,
  filename: string,
  mimeType: string
): Promise<{ bytes: Buffer; sourceIsPrivate: boolean }> => {
  const privateKey = originalMediaKey(filename);
  const privateExists = await objectExists(privateKey, "original");
  const sourceIsPrivate = doc.prefix === ORIGINAL_MEDIA_PREFIX || privateExists;
  if (doc.prefix === ORIGINAL_MEDIA_PREFIX && !privateExists) {
    throw new Error(`Private original is missing: ${privateKey}`);
  }

  const sourceKey = sourceIsPrivate ? privateKey : sourceKeyFor(doc, filename);
  const bytes = await getObjectBytes(
    sourceKey,
    sourceIsPrivate ? "original" : "public"
  );
  if (!sourceIsPrivate && !dryRun) {
    await putOriginalObjectIfAbsent(filename, bytes, mimeType);
  }
  return { bytes, sourceIsPrivate };
};

const prepareSize = async (
  doc: Media,
  name: string,
  size: MediaSize,
  fallbackMimeType: string
): Promise<PreparedSize | null> => {
  if (typeof size.filename !== "string" || !size.filename) {
    return null;
  }
  const filename = size.filename;
  const privateKey = originalMediaKey(filename);
  const privateExists = await objectExists(privateKey, "original");
  if (!privateExists && doc.prefix === ORIGINAL_MEDIA_PREFIX) {
    throw new Error(`Private derivative original is missing: ${privateKey}`);
  }

  const bytes = await getObjectBytes(
    privateExists ? privateKey : publicSizeKeyFor(filename),
    privateExists ? "original" : "public"
  );
  if (!privateExists && !dryRun) {
    await putOriginalObjectIfAbsent(
      filename,
      bytes,
      size.mimeType || fallbackMimeType
    );
  }
  return { name, size, bytes };
};

const checkpointPrivatePrefix = async (doc: Media): Promise<void> => {
  if (dryRun || doc.prefix === ORIGINAL_MEDIA_PREFIX) {
    return;
  }
  // Persist the private source before any public derivative can be replaced.
  // A retry then always resumes from the clean private original.
  await payload.update({
    collection: "media",
    id: doc.id,
    data: {
      prefix: ORIGINAL_MEDIA_PREFIX,
      protectionStatus: "pending",
      protectionError: null,
    },
    context: { skipCloudStorage: true },
  });
};

const processMedia = async (doc: Media): Promise<"protected" | "skipped"> => {
  if (!doc.filename) {
    console.log(`media ${doc.id}: no filename, skipped`);
    return "skipped";
  }
  if (
    !includeProtected &&
    doc.protectionStatus === "protected" &&
    doc.prefix === ORIGINAL_MEDIA_PREFIX
  ) {
    console.log(`media ${doc.id}: already protected, skipped`);
    return "skipped";
  }

  const mimeType = doc.mimeType || "application/octet-stream";
  assertMediaCanBeStored({
    protectionEnabled: true,
    allowUnprotected: IMAGE_PROTECTION_ALLOW_UNPROTECTED,
    mimeType,
  });

  const original = await prepareOriginal(doc, doc.filename, mimeType);
  if (dryRun) {
    console.log(
      `media ${doc.id}: would protect ${doc.filename} (${mimeType}) from ${
        original.sourceIsPrivate ? "private" : "public"
      } storage`
    );
    return "protected";
  }

  const preparedSizes: PreparedSize[] = [];
  for (const [name, size] of Object.entries(doc.sizes ?? {})) {
    const prepared = await prepareSize(doc, name, size, mimeType);
    if (prepared) {
      preparedSizes.push(prepared);
    }
  }

  await checkpointPrivatePrefix(doc);

  if (!isProtectedRasterImage(mimeType)) {
    await payload.update({
      collection: "media",
      id: doc.id,
      data: {
        prefix: ORIGINAL_MEDIA_PREFIX,
        protectionStatus: "unprotected",
        protectionError:
          "This format is outside the raster image engine and needs its own protection pipeline",
        watermarkId: null,
        protectionManifest: null,
        protectedAt: null,
      },
      context: { skipCloudStorage: true },
    });
    console.log(`media ${doc.id}: ${mimeType} kept on pass-through pipeline`);
    return "protected";
  }

  const profile = asProfile(doc.watermarkProfile);
  const visibleMode = asVisibleMode(doc.visibleWatermarkMode);
  const campaignAllowVisibleOmit = doc.campaignAllowVisibleOmit === true;
  const watermarkId = `bb_${randomBytes(8).toString("hex")}`;

  const protectedOriginal = await protectImage({
    data: original.bytes,
    filename: doc.filename,
    profile,
    visibleMode,
    campaignAllowVisibleOmit,
    watermarkId,
  });
  await putPublicObject(doc.filename, protectedOriginal.bytes, "image/png");

  const manifests: Record<string, ProtectionManifest> = {
    original: protectedOriginal.manifest,
  };
  const sizes: Record<string, MediaSize> = { ...doc.sizes };

  for (const prepared of preparedSizes) {
    const protectedSize = await protectImage({
      data: prepared.bytes,
      filename: prepared.size.filename as string,
      profile,
      visibleMode,
      campaignAllowVisibleOmit,
      watermarkId,
    });
    await putPublicObject(
      prepared.size.filename as string,
      protectedSize.bytes,
      "image/png"
    );
    manifests[prepared.name] = protectedSize.manifest;
    sizes[prepared.name] = {
      ...prepared.size,
      width: protectedSize.manifest.output.width,
      height: protectedSize.manifest.output.height,
    };
  }

  const sourceDimensions = sourceDimensionsFromManifest(
    protectedOriginal.manifest
  );
  const qualityWarning = sourceDimensions
    ? productImageQualityWarning({
        filename: doc.filename,
        ...sourceDimensions,
        minWidth: productImageMinWidth(),
      })
    : null;
  const protectionState = deriveProtectionState(
    manifests,
    watermarkId,
    qualityWarning
  );
  await payload.update({
    collection: "media",
    id: doc.id,
    data: {
      prefix: ORIGINAL_MEDIA_PREFIX,
      width: protectedOriginal.manifest.output.width,
      height: protectedOriginal.manifest.output.height,
      sizes,
      watermarkProfile: profile,
      visibleWatermarkMode: visibleMode,
      campaignAllowVisibleOmit,
      watermarkId: protectionState.watermarkId,
      protectionStatus: protectionState.protectionStatus,
      protectionManifest: {
        ...protectionState.protectionManifest,
        profile,
        derivatives: manifests,
      },
      protectionError: protectionState.protectionError,
      protectedAt: new Date().toISOString(),
    },
    context: { skipCloudStorage: true },
  });

  console.log(
    `media ${doc.id}: ${
      protectionState.protectionStatus === "manual_review"
        ? "needs review"
        : "protected"
    } ${doc.filename} (${Object.keys(manifests).length} derivatives)${
      qualityWarning ? `; ${qualityWarning}` : ""
    }`
  );
  return "protected";
};

const run = async () => {
  let page = 1;
  let processed = 0;
  let failed = 0;
  let hasNextPage = true;

  while (hasNextPage && processed < limit) {
    const result = await payload.find({
      collection: "media",
      depth: 0,
      limit: targetId === null ? 50 : 1,
      page,
      where: targetId === null ? undefined : { id: { equals: targetId } },
    });

    for (const doc of result.docs) {
      if (processed >= limit) {
        break;
      }
      try {
        const outcome = await processMedia(doc);
        if (outcome === "protected") {
          processed += 1;
        }
      } catch (error) {
        failed += 1;
        console.error(
          `media ${doc.id}: ${
            error instanceof Error ? error.message : "unknown error"
          }`
        );
      }
    }

    hasNextPage = result.hasNextPage;
    page += 1;
  }

  console.log(
    `Backfill finished: ${processed} processed, ${failed} failed${
      dryRun ? " (dry run)" : ""
    }`
  );
  if (failed > 0) {
    process.exitCode = 1;
  }
};

await run();
