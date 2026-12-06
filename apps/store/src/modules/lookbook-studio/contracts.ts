export const LOOKBOOK_LIMITS = {
  maxLooks: 24,
  maxProductsPerLook: 6,
  maxProductBatchSize: 50,
  maxPublishProductRefs: 144,
} as const;

export const LOOKBOOK_MEDIA_POLICY_VERSION = "lookbook-media-v1";

export type StudioIssueCode =
  | "ALPHA_INVALID"
  | "ASSET_QA_STALE"
  | "COMMERCE_UNAVAILABLE"
  | "COVER_REQUIRED"
  | "DIMENSIONS_INVALID"
  | "DUPLICATE_LOOK_KEY"
  | "LOOK_LIMIT"
  | "LOOK_PRODUCT_LIMIT"
  | "LOOK_REQUIRED"
  | "LOCALE_REQUIRED"
  | "MEDIA_MANUAL_REVIEW"
  | "MEDIA_REQUIRED"
  | "MISSING_MANIFEST"
  | "ORIGINAL_NOT_PRIVATE"
  | "PRODUCTS_REQUIRED"
  | "PRODUCT_MAPPING_INVALID"
  | "PRODUCT_OUT_OF_STOCK"
  | "PROTECTION_DISABLED"
  | "VARIANT_MISMATCH";

export type StudioIssue = {
  code: StudioIssueCode;
  severity: "blocker" | "warning";
  path: string;
  lookKey?: string;
  mediaId?: string;
  messageKey: string;
};

export type ReadinessReport = {
  lookbookId: string;
  revision: string;
  policyVersion: string;
  checkedAt: string;
  ready: boolean;
  issues: StudioIssue[];
};

export type MediaReviewDecision = "pending" | "approved" | "rejected";

export type ReleaseMediaEntry = {
  mediaId: string;
  revision: string;
  role: string;
  url: string;
  width: number;
  height: number;
  alt: string;
};

export type ReleaseMediaMap = Record<string, ReleaseMediaEntry>;

export type StudioMediaReviewItem = {
  key: string;
  role: string;
  mediaId: string;
  label: string;
  revision: string;
  protectionStatus: string;
  thumbnailUrl: string | null;
  decision: MediaReviewDecision;
  issues: StudioIssueCode[];
};

export const issue = (
  code: StudioIssueCode,
  path: string,
  options: Partial<Omit<StudioIssue, "code" | "path">> = {}
): StudioIssue => ({
  code,
  path,
  severity: options.severity ?? "blocker",
  messageKey: options.messageKey ?? `lookbook.issues.${code}`,
  lookKey: options.lookKey,
  mediaId: options.mediaId,
});
