import { randomBytes } from "node:crypto";

import type {
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
} from "payload";

import { protectImage, type ProtectionManifest } from "./client";
import {
  IMAGE_PROTECTION_ALLOW_UNPROTECTED,
  IMAGE_PROTECTION_ENABLED,
  ORIGINAL_MEDIA_PREFIX,
  PUBLIC_MEDIA_PREFIX,
  type ImageProtectionProfile,
  type VisibleWatermarkMode,
} from "./config";
import { assertMediaCanBeStored, isProtectedRasterImage } from "./policy";
import { deriveProtectionState } from "./protection-state";
import {
  productImageMinWidth,
  productImageQualityWarning,
  sourceDimensionsFromManifest,
} from "./quality";
import {
  deletePublicObjects,
  putOriginalObjectIfAbsent,
  putPublicObject,
} from "./storage";

const PROFILE_VALUES = new Set<ImageProtectionProfile>([
  "editorial",
  "ecommerce",
  "social",
]);

type MediaSize = {
  filename?: string | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  filesize?: number | null;
  url?: string | null;
};

type MediaData = {
  filename?: string | null;
  mimeType?: string | null;
  prefix?: string | null;
  width?: number | null;
  height?: number | null;
  sizes?: Record<string, MediaSize> | null;
  watermarkProfile?: string | null;
  visibleWatermarkMode?: string | null;
  campaignAllowVisibleOmit?: boolean | null;
  watermarkId?: string | null;
  protectionStatus?: string | null;
  protectionManifest?: unknown;
  protectionError?: string | null;
  protectedAt?: string | null;
};

type MediaDocument = MediaData & {
  id?: string | number;
};

const asProfile = (value: unknown): ImageProtectionProfile =>
  typeof value === "string" &&
  PROFILE_VALUES.has(value as ImageProtectionProfile)
    ? (value as ImageProtectionProfile)
    : "ecommerce";

const asVisibleMode = (value: unknown): VisibleWatermarkMode =>
  value === "omit" ? "omit" : "auto";

const createWatermarkId = (): string => `bb_${randomBytes(8).toString("hex")}`;

const sizeFilenames = (doc: MediaDocument): string[] => {
  const filenames: string[] = [];
  if (typeof doc.filename === "string") {
    filenames.push(doc.filename);
  }
  for (const size of Object.values(doc.sizes ?? {})) {
    if (typeof size?.filename === "string") {
      filenames.push(size.filename);
    }
  }
  return filenames;
};

const protectRaster = async (
  media: MediaData,
  file: { data: Buffer; mimetype?: string },
  mimeType: string,
  uploadSizes: Record<string, Buffer>
): Promise<MediaData> => {
  const filename = media.filename;
  if (typeof filename !== "string" || !filename) {
    throw new Error("Protected media is missing a filename");
  }

  const profile = asProfile(media.watermarkProfile);
  const visibleMode = asVisibleMode(media.visibleWatermarkMode);
  const campaignAllowVisibleOmit = media.campaignAllowVisibleOmit === true;
  const watermarkId = createWatermarkId();

  // Client uploads are already in S3 before this hook runs. Preserve the clean
  // bytes privately even when the cloud adapter skips its own upload pass.
  await putOriginalObjectIfAbsent(filename, file.data, mimeType);

  const original = await protectImage({
    data: file.data,
    filename,
    profile,
    visibleMode,
    campaignAllowVisibleOmit,
    watermarkId,
    allowUnverifiedDerivative: false,
  });
  await putPublicObject(filename, original.bytes, "image/png");

  const manifests: Record<string, ProtectionManifest> = {
    original: original.manifest,
  };
  const sizes: Record<string, MediaSize> = { ...media.sizes };

  await Promise.all(
    Object.entries(sizes).map(async ([name, size]) => {
      if (typeof size?.filename !== "string" || !size.filename) {
        return;
      }
      const sizeBuffer = uploadSizes[name];
      if (!sizeBuffer) {
        throw new Error(`Missing generated image size buffer: ${name}`);
      }
      await putOriginalObjectIfAbsent(
        size.filename,
        sizeBuffer,
        size.mimeType || mimeType
      );
      const protectedSize = await protectImage({
        data: sizeBuffer,
        filename: size.filename,
        profile,
        visibleMode,
        campaignAllowVisibleOmit,
        watermarkId,
        allowUnverifiedDerivative: true,
      });
      await putPublicObject(size.filename, protectedSize.bytes, "image/png");
      manifests[name] = protectedSize.manifest;
      sizes[name] = {
        ...size,
        width: protectedSize.manifest.output.width,
        height: protectedSize.manifest.output.height,
      };
    })
  );

  const sourceDimensions = sourceDimensionsFromManifest(original.manifest);
  const qualityWarning = sourceDimensions
    ? productImageQualityWarning({
        filename,
        ...sourceDimensions,
        minWidth: productImageMinWidth(),
      })
    : null;
  const protectionState = deriveProtectionState(
    manifests,
    watermarkId,
    qualityWarning
  );

  return {
    ...media,
    prefix: ORIGINAL_MEDIA_PREFIX,
    width: original.manifest.output.width,
    height: original.manifest.output.height,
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
    mimeType,
  };
};

const passThroughUnsupported = async (
  media: MediaData,
  file: { data: Buffer },
  mimeType: string,
  uploadSizes: Record<string, Buffer>
): Promise<MediaData> => {
  if (typeof media.filename === "string" && media.filename) {
    await putPublicObject(media.filename, file.data, mimeType);
  }
  const sizes = { ...media.sizes };
  for (const [name, size] of Object.entries(sizes)) {
    const buffer = uploadSizes[name];
    if (buffer && typeof size?.filename === "string" && size.filename) {
      await putPublicObject(size.filename, buffer, size.mimeType || mimeType);
    }
  }
  return {
    ...media,
    prefix: PUBLIC_MEDIA_PREFIX,
    protectionStatus: "unprotected",
    protectionError:
      "This format is outside the raster image engine and needs its own protection pipeline",
    watermarkId: null,
    protectionManifest: null,
    protectedAt: null,
  };
};

/**
 * Runs before Payload writes the media row.  Payload has already generated the
 * image sizes and (for client uploads) fetched the private object into
 * req.file, so one hook can protect the original and every public size.
 *
 * The S3 plugin's own afterChange hook then stores the original under
 * cms/originals/, which has no public bucket policy.
 */
export const protectMediaBeforeChange: CollectionBeforeChangeHook = async ({
  data,
  req,
}) => {
  if (!IMAGE_PROTECTION_ENABLED) {
    return data;
  }
  const media = data as MediaData;
  const file = req.file;
  if (!file?.data?.length || typeof media.filename !== "string") {
    return data;
  }

  const mimeType =
    (typeof media.mimeType === "string" && media.mimeType) ||
    file.mimetype ||
    "application/octet-stream";
  const uploadSizes = req.payloadUploadSizes ?? {};

  assertMediaCanBeStored({
    protectionEnabled: IMAGE_PROTECTION_ENABLED,
    allowUnprotected: IMAGE_PROTECTION_ALLOW_UNPROTECTED,
    mimeType,
  });

  if (isProtectedRasterImage(mimeType)) {
    return protectRaster(
      media,
      { data: file.data, mimetype: file.mimetype },
      mimeType,
      uploadSizes
    );
  }

  return passThroughUnsupported(
    media,
    { data: file.data },
    mimeType,
    uploadSizes
  );
};

/** Public derivatives must not outlive their media record. */
export const deleteProtectedMedia: CollectionAfterDeleteHook = async ({
  doc,
}) => {
  // Cleanup follows the document, not the current feature flag. Otherwise a
  // rollback that unsets IMAGE_PROTECTION_URL leaves public derivatives behind.
  await deletePublicObjects(sizeFilenames(doc as MediaDocument));
  return doc;
};
