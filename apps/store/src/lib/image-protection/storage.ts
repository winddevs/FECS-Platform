import { Buffer } from "node:buffer";

import {
  DeleteObjectCommand,
  GetObjectCommand,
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

const getBucket = (): string => {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) {
    throw new Error("S3_BUCKET is not configured for image protection");
  }
  return bucket;
};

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
      Bucket: getBucket(),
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
      Bucket: getBucket(),
      Key: originalMediaKey(filename),
      Body: body,
      ContentType: contentType,
      ContentLength: body.length,
    })
  );
};

/** Reads an object by key; used by the legacy-media backfill. */
export const getObjectBytes = async (key: string): Promise<Buffer> => {
  const response = await getClient().send(
    new GetObjectCommand({ Bucket: getBucket(), Key: key })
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
          Bucket: getBucket(),
          Key: publicMediaKey(filename),
        })
      )
    )
  );
};
