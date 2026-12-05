import { Buffer } from "node:buffer";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

import { ORIGINAL_MEDIA_PREFIX, PUBLIC_MEDIA_PREFIX } from "./config";

let client: S3Client | null = null;

const getClient = (): S3Client => {
  if (client) {
    return client;
  }
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("S3 storage is not configured for image protection");
  }
  client = new S3Client({
    endpoint,
    region: process.env.S3_REGION || "auto",
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  });
  return client;
};

export type MediaBucket = "public" | "original";

const getPublicBucket = (): string => {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) {
    throw new Error("S3_BUCKET is not configured for image protection");
  }
  return bucket;
};

const getOriginalBucket = (): string => {
  const configured = process.env.S3_ORIGINALS_BUCKET;
  if (configured) {
    return configured;
  }
  if (process.env.S3_ENDPOINT?.includes(".r2.cloudflarestorage.com")) {
    throw new Error(
      "S3_ORIGINALS_BUCKET is required for Cloudflare R2 so clean originals stay private"
    );
  }
  return getPublicBucket();
};

export const requiresSeparateOriginalBucket = (): boolean =>
  Boolean(process.env.S3_ENDPOINT?.includes(".r2.cloudflarestorage.com")) &&
  !process.env.S3_ORIGINALS_BUCKET;

const getBucket = (bucket: MediaBucket): string =>
  bucket === "original" ? getOriginalBucket() : getPublicBucket();

const mediaKey = (prefix: string, filename: string): string => {
  const normalized = filename.replaceAll("\\", "/").replace(/^\/+/, "");
  const parts = normalized.split("/");
  if (
    !normalized ||
    parts.some((part) => part === "" || part === "." || part === "..")
  ) {
    throw new Error("Invalid media filename");
  }
  return `${prefix}/${normalized}`;
};

export const publicMediaKey = (filename: string): string =>
  mediaKey(PUBLIC_MEDIA_PREFIX, filename);

export const originalMediaKey = (filename: string): string =>
  mediaKey(ORIGINAL_MEDIA_PREFIX, filename);

/** Writes a derivative to the only publicly readable prefix. */
export const putPublicObject = async (
  filename: string,
  body: Buffer,
  contentType: string
): Promise<void> => {
  await getClient().send(
    new PutObjectCommand({
      Bucket: getBucket("public"),
      Key: publicMediaKey(filename),
      Body: body,
      ContentType: contentType,
      ContentLength: body.length,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
};

/** Writes the clean original to the private prefix. */
export const putOriginalObject = async (
  filename: string,
  body: Buffer,
  contentType: string
): Promise<void> => {
  await getClient().send(
    new PutObjectCommand({
      Bucket: getBucket("original"),
      Key: originalMediaKey(filename),
      Body: body,
      ContentType: contentType,
      ContentLength: body.length,
    })
  );
};

/** Returns false only for a missing object; other S3 errors still fail. */
export const objectExists = async (
  key: string,
  bucket: MediaBucket = "public"
): Promise<boolean> => {
  try {
    await getClient().send(
      new HeadObjectCommand({ Bucket: getBucket(bucket), Key: key })
    );
    return true;
  } catch (error) {
    const candidate = error as {
      name?: string;
      Code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    if (
      candidate?.name === "NoSuchKey" ||
      candidate?.name === "NotFound" ||
      candidate?.Code === "NoSuchKey" ||
      candidate?.$metadata?.httpStatusCode === 404
    ) {
      return false;
    }
    throw error;
  }
};

/**
 * Writes a clean original only when the private key is still empty. Backfills
 * use this so a retry can never replace a pristine original with a derivative.
 */
export const putOriginalObjectIfAbsent = async (
  filename: string,
  body: Buffer,
  contentType: string
): Promise<boolean> => {
  if (await objectExists(originalMediaKey(filename), "original")) {
    return false;
  }
  await putOriginalObject(filename, body, contentType);
  return true;
};
export const getObjectBytes = async (
  key: string,
  bucket: MediaBucket = "public"
): Promise<Buffer> => {
  const response = await getClient().send(
    new GetObjectCommand({ Bucket: getBucket(bucket), Key: key })
  );
  if (!response.Body) {
    throw new Error(`Object has no body: ${key}`);
  }
  return Buffer.from(await response.Body.transformToByteArray());
};

/** Removes public derivatives when the media record is deleted. */
export const deletePublicObjects = async (
  filenames: string[]
): Promise<void> => {
  const unique = [...new Set(filenames.filter(Boolean))];
  await Promise.all(
    unique.map((filename) =>
      getClient().send(
        new DeleteObjectCommand({
          Bucket: getBucket("public"),
          Key: publicMediaKey(filename),
        })
      )
    )
  );
};
