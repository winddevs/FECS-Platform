import type {
  CollectionAfterReadHook,
  CollectionConfig,
  FieldHook,
} from "payload";

import { anyone } from "@/access/anyone";
import { authenticatedField } from "@/access/authenticatedField";
import { isMedusaRequestFrom } from "@/access/isMedusaRequest";
import { revalidateLookbookDependencies } from "@/collections/Lookbooks/hooks/revalidateLookbook";
import {
  IMAGE_PROTECTION_ENABLED,
  ORIGINAL_MEDIA_PREFIX,
} from "@/lib/image-protection/config";
import {
  deleteProtectedMedia,
  protectMediaBeforeChange,
} from "@/lib/image-protection/protect-media";
import {
  DEFAULT_MEDIA_PURPOSE,
  MEDIA_PURPOSE_OPTIONS,
  purposeForNewUpload,
} from "@/lib/media-purpose";

const VERSION_RADIX = 36;

/**
 * The admin uses the stored prefix to request a client-upload signed URL.
 * Legacy rows still have `cms/media`; returning the private prefix here keeps
 * the browser from uploading a clean original to the public prefix.
 */
const usePrivateUploadPrefix: FieldHook = ({ value, req }) =>
  IMAGE_PROTECTION_ENABLED && req?.user ? ORIGINAL_MEDIA_PREFIX : value;

const withVersion = (url: unknown, version: string): unknown => {
  if (typeof url !== "string" || url === "" || url.includes("?v=")) {
    return url;
  }
  return `${url}${url.includes("?") ? "&" : "?"}v=${version}`;
};

/**
 * Adds ?v=<last change> to every file URL.
 *
 * Payload overwrites the same file name when an image is re-saved (focal point,
 * crop). CDNs keep images for a year, so a changing version in the URL is what
 * makes them fetch the new copy.
 */
const addFileVersion: CollectionAfterReadHook = ({ doc }) => {
  const changedAt = Date.parse(String(doc?.updatedAt ?? ""));
  if (!doc || Number.isNaN(changedAt)) {
    return doc;
  }
  const version = changedAt.toString(VERSION_RADIX);

  doc.url = withVersion(doc.url, version);
  doc.thumbnailURL = withVersion(doc.thumbnailURL, version);
  for (const size of Object.values(doc.sizes ?? {}) as { url?: unknown }[]) {
    if (size && typeof size === "object") {
      size.url = withVersion(size.url, version);
    }
  }
  return doc;
};

export const Media: CollectionConfig = {
  slug: "media",
  admin: {
    defaultColumns: [
      "filename",
      "purpose",
      "alt",
      "protectionStatus",
      "createdAt",
    ],
    listSearchableFields: ["filename", "alt"],
  },
  access: {
    read: anyone,
  },
  hooks: {
    beforeChange: [protectMediaBeforeChange],
    afterRead: [addFileVersion],
    afterChange: [revalidateLookbookDependencies],
    afterDelete: [deleteProtectedMedia, revalidateLookbookDependencies],
  },
  upload: {
    disableLocalStorage: true,
    imageSizes: [
      {
        name: "thumbnail",
        width: 400,
        height: 300,
        position: "centre",
      },
      {
        name: "card",
        width: 768,
        height: 1024,
        position: "centre",
      },
      {
        name: "tablet",
        width: 1024,
        position: "centre",
      },
    ],
    // Videos have no generated sizes, so fall back to no thumbnail for them.
    adminThumbnail: ({ doc }) => {
      const sizes = doc.sizes as
        | { thumbnail?: { url?: string | null } }
        | undefined;
      return sizes?.thumbnail?.url ?? null;
    },
    mimeTypes: ["image/*", "video/*"],
    pasteURL: {
      allowList: [
        { protocol: "http", hostname: "localhost" },
        {
          protocol: "https",
          hostname: "medusa-public-images.s3.eu-west-1.amazonaws.com",
        },
        {
          protocol: "https",
          hostname: "medusa-server-testing.s3.amazonaws.com",
        },
        {
          protocol: "https",
          hostname: "medusa-server-testing.s3.us-east-1.amazonaws.com",
        },
      ],
    },
  },
  fields: [
    {
      name: "prefix",
      type: "text",
      admin: {
        hidden: true,
        readOnly: true,
      },
      access: {
        read: authenticatedField,
      },
      hooks: {
        afterRead: [usePrivateUploadPrefix],
      },
    },
    {
      name: "alt",
      type: "text",
      label: "Alt Text",
    },
    {
      name: "purpose",
      type: "select",
      label: "Purpose",
      defaultValue: DEFAULT_MEDIA_PURPOSE,
      required: true,
      index: true,
      options: [...MEDIA_PURPOSE_OPTIONS],
      hooks: {
        beforeValidate: [
          ({ operation, req, value }) =>
            operation === "create"
              ? purposeForNewUpload(isMedusaRequestFrom(req), value)
              : value,
        ],
      },
      admin: {
        position: "sidebar",
        description:
          "Choose what this image is for. Lookbook fields only list images of the matching purpose: model cutout, cover or product cutout. Use Archived for images that were replaced.",
      },
    },
    {
      name: "watermarkProfile",
      type: "select",
      defaultValue: "ecommerce",
      label: "Watermark profile",
      options: [
        { label: "Editorial / Luxury", value: "editorial" },
        { label: "E-commerce", value: "ecommerce" },
        { label: "Social Media", value: "social" },
      ],
      admin: {
        position: "sidebar",
        description:
          "Applies the next time an image is uploaded. Re-upload to re-protect an existing file.",
      },
    },
    {
      name: "visibleWatermarkMode",
      type: "select",
      defaultValue: "auto",
      label: "Visible watermark",
      options: [
        { label: "Automatic safe placement", value: "auto" },
        { label: "Omit visible mark", value: "omit" },
      ],
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "campaignAllowVisibleOmit",
      type: "checkbox",
      defaultValue: false,
      label: "Campaign approves omitting the visible mark",
      admin: {
        position: "sidebar",
        condition: (_data, siblingData) =>
          siblingData?.visibleWatermarkMode === "omit",
        description:
          "Required for Social Media. Editorial and E-commerce may omit it by default.",
      },
    },
    {
      name: "protectionStatus",
      type: "select",
      defaultValue: IMAGE_PROTECTION_ENABLED ? "pending" : "unprotected",
      label: "Protection status",
      options: [
        { label: "Pending", value: "pending" },
        { label: "Protected", value: "protected" },
        { label: "Visible mark only", value: "visible_only" },
        { label: "Manual review", value: "manual_review" },
        { label: "Unprotected format", value: "unprotected" },
        { label: "Failed", value: "failed" },
      ],
      admin: {
        position: "sidebar",
        readOnly: true,
      },
    },
    {
      name: "watermarkId",
      type: "text",
      label: "Watermark ID",
      index: true,
      admin: {
        position: "sidebar",
        readOnly: true,
      },
    },
    {
      name: "protectionManifest",
      type: "json",
      label: "Protection manifest",
      access: {
        read: authenticatedField,
      },
      admin: {
        readOnly: true,
      },
    },
    {
      name: "protectionError",
      type: "textarea",
      label: "Protection note",
      access: {
        read: authenticatedField,
      },
      admin: {
        readOnly: true,
      },
    },
    {
      name: "protectedAt",
      type: "date",
      label: "Protected at",
      admin: {
        position: "sidebar",
        readOnly: true,
      },
    },
  ],
};
