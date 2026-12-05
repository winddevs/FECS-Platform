import type { Readable } from "node:stream";

import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import type { IFileModuleService } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";

import {
  contentTypeForFilename,
  isValidMediaKey,
} from "../../../../lib/media/medusa-media";

const isMissingObject = (error: unknown): boolean => {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    candidate.name === "NoSuchKey" ||
    candidate.name === "NotFound" ||
    candidate.Code === "NoSuchKey" ||
    candidate.$metadata?.httpStatusCode === 404
  );
};

/**
 * Streams an original Medusa media object to an authenticated admin user.
 *
 * `ecommerce-medusa` is private, so the admin dashboard and the Payload sync
 * read originals here instead of from a public bucket URL. Storefront-facing
 * product records must point at protected Payload derivatives, never here.
 */
export const GET = async (
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> => {
  const key = req.params.key ?? "";

  if (!isValidMediaKey(key)) {
    res.status(400).json({ message: "Invalid media key" });
    return;
  }

  const fileService = req.scope.resolve<IFileModuleService>(Modules.FILE);
  let stream: Readable;
  try {
    stream = await fileService.getDownloadStream(key);
  } catch (error) {
    if (isMissingObject(error)) {
      res.status(404).json({ message: "Media not found" });
      return;
    }
    throw error;
  }

  const contentType = contentTypeForFilename(key);
  const safeInline =
    contentType.startsWith("image/") && contentType !== "image/svg+xml";

  res.setHeader(
    "Content-Type",
    safeInline ? contentType : "application/octet-stream"
  );
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!safeInline) {
    res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
  }
  res.setHeader(
    "Content-Disposition",
    `${safeInline ? "inline" : "attachment"}; filename="${encodeURIComponent(key)}"`
  );
  stream.on("error", () => res.destroy());
  stream.pipe(res);
};
