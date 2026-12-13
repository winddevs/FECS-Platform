import type { Where } from "payload";

/**
 * What an image in the Media library is for.
 *
 * Product photos, Lookbook model cutouts and Lookbook covers all live in one
 * collection. Without a marker they cannot be told apart, so a JPEG product
 * photo could be picked as a "transparent model". The Lookbook pickers filter
 * on this value instead.
 */
export const MEDIA_PURPOSE_OPTIONS = [
  { label: "Product photo (Ảnh sản phẩm)", value: "product" },
  {
    label: "Lookbook model cutout (Model lookbook, nền trong suốt)",
    value: "lookbookModel",
  },
  { label: "Lookbook cover (Ảnh bìa lookbook)", value: "lookbookCover" },
  {
    label: "Lookbook product cutout (Ảnh sản phẩm trong lookbook)",
    value: "lookbookProduct",
  },
  { label: "Website content (Nội dung website)", value: "content" },
  { label: "Archived (Lưu trữ)", value: "archived" },
] as const;

export type MediaPurpose = (typeof MEDIA_PURPOSE_OPTIONS)[number]["value"];

export const DEFAULT_MEDIA_PURPOSE: MediaPurpose = "content";

/** A model cutout needs an alpha channel: only these formats can carry one. */
export const MODEL_MIME_TYPES = ["image/png", "image/webp"];

/**
 * Images uploaded by the Medusa backend are product photos. Anything else keeps
 * the value the editor chose, or the neutral default when none was given.
 */
export const purposeForNewUpload = (
  isFromMedusa: boolean,
  value: unknown
): unknown => {
  const unset = value === undefined || value === null || value === "";
  const isDefault = value === DEFAULT_MEDIA_PURPOSE;
  return isFromMedusa && (unset || isDefault) ? "product" : value;
};

/** `filterOptions` for the upload fields of the Lookbook collection. */
export const LOOKBOOK_PICKER_FILTERS: Record<
  "cover" | "modelImage" | "editorialImage",
  Where
> = {
  cover: { purpose: { equals: "lookbookCover" } },
  modelImage: {
    and: [
      { purpose: { equals: "lookbookModel" } },
      { mimeType: { in: MODEL_MIME_TYPES } },
    ],
  },
  editorialImage: { purpose: { equals: "lookbookProduct" } },
};
