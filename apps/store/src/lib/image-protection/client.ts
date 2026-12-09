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
  watermark_id: string | null;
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
  allowUnverifiedDerivative?: boolean;
}

export class ImageProtectionRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageProtectionRequestError";
  }
}

const parseManifestValue = (value: unknown): ProtectionManifest => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("invalid manifest shape");
  }
  const manifest = value as ProtectionManifest;
  if (
    !(
      typeof manifest.watermark_id === "string" ||
      manifest.watermark_id === null
    ) ||
    typeof manifest.status !== "string" ||
    !manifest.output ||
    !manifest.provenance
  ) {
    throw new Error("invalid manifest shape");
  }
  return manifest;
};

const parseManifest = (header: string | null): ProtectionManifest => {
  if (!header) {
    throw new ImageProtectionRequestError(
      "Protection engine response is missing X-BIBAE-Manifest"
    );
  }
  try {
    return parseManifestValue(
      JSON.parse(Buffer.from(header, "base64url").toString("utf8"))
    );
  } catch (error) {
    throw new ImageProtectionRequestError(
      `Protection engine returned an invalid manifest: ${
        error instanceof Error ? error.message : "unknown error"
      }`
    );
  }
};

const fetchFullManifest = async (
  manifestId: string
): Promise<ProtectionManifest | null> => {
  const apiKey = getEngineAPIKey();
  try {
    const response = await fetch(
      `${getEngineURL()}/v1/manifests/${encodeURIComponent(manifestId)}`,
      {
        headers: apiKey ? { "x-api-key": apiKey } : undefined,
        signal: AbortSignal.timeout(getEngineTimeoutMs()),
      }
    );
    if (!response.ok) {
      return null;
    }
    const manifest = parseManifestValue(await response.json());
    return manifest.manifest_id === manifestId ? manifest : null;
  } catch {
    return null;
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
  allowUnverifiedDerivative = false,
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
  form.append(
    "allow_unverified_derivative",
    allowUnverifiedDerivative ? "true" : "false"
  );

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
  const compactManifest = parseManifest(
    response.headers.get("x-bibae-manifest")
  );
  const manifestId = response.headers.get("x-bibae-manifest-id");
  if (!manifestId) {
    return { bytes, manifest: compactManifest };
  }

  const fullManifest = await fetchFullManifest(manifestId);
  if (fullManifest) {
    return { bytes, manifest: fullManifest };
  }

  const warnings = Array.isArray(compactManifest.warnings)
    ? compactManifest.warnings.filter(
        (warning): warning is string => typeof warning === "string"
      )
    : [];
  return {
    bytes,
    manifest: {
      ...compactManifest,
      warnings: [
        ...warnings,
        "Full audit manifest could not be retrieved from the protection engine",
      ],
    },
  };
};
