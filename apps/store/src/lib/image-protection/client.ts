import { Buffer } from "node:buffer";

import {
  getEngineAPIKey,
  getEngineTimeoutMs,
  getEngineURL,
  type ImageProtectionProfile,
  type VisibleWatermarkMode,
} from "./config";

export interface ProtectionManifest {
  status: string;
  watermark_id: string;
  output: {
    width: number;
    height: number;
    format: string;
    mime_type: string;
    bytes: number;
  };
  provenance: Record<string, unknown>;
  warnings?: string[];
  [key: string]: unknown;
}

export interface ProtectedImage {
  bytes: Buffer;
  manifest: ProtectionManifest;
}

export interface ProtectImageInput {
  data: Buffer;
  filename: string;
  profile: ImageProtectionProfile;
  visibleMode: VisibleWatermarkMode;
  campaignAllowVisibleOmit: boolean;
  watermarkId: string;
}

export class ImageProtectionRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageProtectionRequestError";
  }
}

const parseManifest = (header: string | null): ProtectionManifest => {
  if (!header) {
    throw new ImageProtectionRequestError(
      "Protection engine response is missing X-BIBAE-Manifest"
    );
  }
  try {
    const manifest = JSON.parse(
      Buffer.from(header, "base64url").toString("utf8")
    ) as ProtectionManifest;
    if (
      typeof manifest.watermark_id !== "string" ||
      typeof manifest.status !== "string" ||
      !manifest.output ||
      !manifest.provenance
    ) {
      throw new Error("invalid manifest shape");
    }
    return manifest;
  } catch (error) {
    throw new ImageProtectionRequestError(
      `Protection engine returned an invalid manifest: ${
        error instanceof Error ? error.message : "unknown error"
      }`
    );
  }
};

/** Calls the Python engine; the caller owns persistence and authorization. */
export const protectImage = async ({
  data,
  filename,
  profile,
  visibleMode,
  campaignAllowVisibleOmit,
  watermarkId,
}: ProtectImageInput): Promise<ProtectedImage> => {
  const form = new FormData();
  form.append("file", new Blob([Uint8Array.from(data)]), filename);
  form.append("profile", profile);
  form.append("visible_mode", visibleMode);
  form.append(
    "campaign_allow_visible_omit",
    campaignAllowVisibleOmit ? "true" : "false"
  );
  form.append("watermark_id", watermarkId);

  const apiKey = getEngineAPIKey();
  const response = await fetch(`${getEngineURL()}/v1/protect`, {
    method: "POST",
    headers: apiKey ? { "x-api-key": apiKey } : undefined,
    body: form,
    signal: AbortSignal.timeout(getEngineTimeoutMs()),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new ImageProtectionRequestError(
      `Protection engine failed (${response.status}): ${detail || response.statusText}`
    );
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  return {
    bytes,
    manifest: parseManifest(response.headers.get("x-bibae-manifest")),
  };
};
