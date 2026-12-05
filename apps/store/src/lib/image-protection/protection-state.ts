import type { ProtectionManifest } from "./client";

export type DerivedProtectionState = {
  protectionStatus: "protected" | "manual_review" | "visible_only";
  watermarkId: string | null;
  protectionManifest: {
    version: 1;
    watermark_id: string | null;
  };
};

const isWithoutProvenance = (manifest: ProtectionManifest): boolean =>
  manifest.status === "visible_only" ||
  manifest.provenance?.mode === "disabled";

/**
 * Maps engine responses to the Media collection's lifecycle state.
 *
 * A caller-generated request id is not proof of provenance. It is persisted
 * only when at least one derivative actually contains the invisible mark.
 */
export const deriveProtectionState = (
  manifests: Record<string, ProtectionManifest>,
  requestedWatermarkId: string
): DerivedProtectionState => {
  const derivatives = Object.values(manifests);
  const needsReview = derivatives.some(
    (manifest) => manifest.status === "manual_review"
  );
  const allVisibleOnly = derivatives.every(isWithoutProvenance);
  const embeddedId = allVisibleOnly
    ? null
    : (derivatives.find((manifest) => typeof manifest.watermark_id === "string")
        ?.watermark_id ?? requestedWatermarkId);

  return {
    protectionStatus: needsReview
      ? "manual_review"
      : allVisibleOnly
        ? "visible_only"
        : "protected",
    watermarkId: embeddedId,
    protectionManifest: {
      version: 1,
      watermark_id: embeddedId,
    },
  };
};
