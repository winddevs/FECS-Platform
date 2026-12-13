import type { CollectionConfig } from "payload";

import { authenticated } from "@/access/authenticated";
import { authenticatedField } from "@/access/authenticatedField";
import { authenticatedOrPublished } from "@/access/authenticatedOrPublished";
import { slugField } from "@/fields/slug";
import { LOOKBOOK_PICKER_FILTERS } from "@/lib/media-purpose";
import {
  duplicateLookbook,
  lookbookReadiness,
  reviewLookbookAsset,
} from "@/modules/lookbook-studio/server/endpoints";
import { prepareLookbookForSave } from "@/modules/lookbook-studio/server/publication";
import { generateLookbookPreviewPath } from "@/utilities/generateLookbookPreviewPath";

import {
  revalidateLookbookDelete,
  revalidateLookbookPublish,
} from "./Lookbooks/hooks/revalidateLookbook";

export const Lookbooks: CollectionConfig = {
  slug: "lookbooks",
  labels: {
    singular: "Lookbook",
    plural: "Lookbooks",
  },
  access: {
    create: authenticated,
    delete: authenticated,
    read: authenticatedOrPublished,
    readVersions: authenticated,
    update: authenticated,
  },
  admin: {
    defaultColumns: ["title", "slug", "season", "_status", "updatedAt"],
    group: "BiBae Lookbook Studio",
    useAsTitle: "title",
    preview: (data, { req }) =>
      generateLookbookPreviewPath({
        slug: typeof data?.slug === "string" ? data.slug : "",
        req,
      }),
  },
  endpoints: [
    { path: "/duplicate", method: "post", handler: duplicateLookbook },
    { path: "/:id/readiness", method: "get", handler: lookbookReadiness },
    { path: "/:id/review", method: "post", handler: reviewLookbookAsset },
  ],
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: "General",
          fields: [
            {
              name: "title",
              type: "text",
              localized: true,
              required: true,
            },
            {
              name: "description",
              type: "textarea",
              localized: true,
            },
            {
              name: "cover",
              type: "upload",
              relationTo: "media",
              required: true,
              label: "Cover image",
              filterOptions: LOOKBOOK_PICKER_FILTERS.cover,
              admin: {
                description:
                  'Only Media with Purpose "Lookbook cover" are listed.',
              },
            },
            {
              type: "row",
              fields: [
                {
                  name: "season",
                  type: "text",
                  label: "Season",
                  admin: {
                    description: "For example SS27 or FW26. Editorial only.",
                  },
                },
                {
                  name: "campaignLabel",
                  type: "text",
                  localized: true,
                  label: "Campaign label",
                },
              ],
            },
            {
              name: "collectionRef",
              type: "text",
              label: "Medusa Collection ID",
              admin: {
                description:
                  "Optional reference only. Lookbook does not create or copy a Medusa collection.",
              },
            },
            {
              name: "contentKind",
              type: "select",
              defaultValue: "runway",
              label: "Content kind",
              options: [
                { label: "Runway", value: "runway" },
                { label: "Editorial", value: "editorial" },
              ],
            },
            {
              name: "theme",
              type: "select",
              defaultValue: "studio-light",
              options: [
                { label: "Studio light", value: "studio-light" },
                { label: "Studio dark", value: "studio-dark" },
              ],
            },
            {
              name: "presentation",
              type: "group",
              label: "Presentation",
              fields: [
                {
                  name: "loop",
                  type: "checkbox",
                  defaultValue: true,
                  label: "Infinite loop (3+ looks)",
                },
                {
                  name: "preset",
                  type: "select",
                  defaultValue: "runway-v1",
                  label: "Motion preset",
                  options: [{ label: "Runway v1", value: "runway-v1" }],
                },
              ],
            },
          ],
        },
        {
          label: "Looks",
          fields: [
            {
              name: "looks",
              type: "array",
              label: "Looks",
              minRows: 1,
              maxRows: 24,
              admin: {
                initCollapsed: true,
              },
              fields: [
                {
                  name: "lookKey",
                  type: "text",
                  required: true,
                  label: "Stable look key",
                  admin: {
                    readOnly: true,
                    description:
                      "Generated once. Reordering never changes this key.",
                  },
                },
                {
                  name: "title",
                  type: "text",
                  localized: true,
                  required: true,
                },
                {
                  name: "caption",
                  type: "textarea",
                  localized: true,
                },
                {
                  name: "modelImage",
                  type: "upload",
                  relationTo: "media",
                  required: true,
                  label: "Full-body transparent model image",
                  filterOptions: LOOKBOOK_PICKER_FILTERS.modelImage,
                  admin: {
                    description:
                      'Only PNG/WebP Media with Purpose "Lookbook model cutout" are listed.',
                  },
                },
                {
                  name: "alt",
                  type: "text",
                  localized: true,
                  required: true,
                  label: "Model image alt text",
                },
                {
                  name: "editorialOnly",
                  type: "checkbox",
                  defaultValue: false,
                  label: "Editorial only (no shop CTA)",
                  admin: {
                    description:
                      "Enable intentionally for looks that should not sell products.",
                  },
                },
                {
                  name: "products",
                  type: "array",
                  label: "Products",
                  maxRows: 6,
                  fields: [
                    {
                      name: "product",
                      type: "relationship",
                      relationTo: "products",
                      required: true,
                    },
                    {
                      name: "variantHint",
                      type: "text",
                      label: "Medusa Variant ID hint",
                      admin: {
                        description:
                          "Optional. Must belong to the selected product; no price is copied.",
                      },
                    },
                    {
                      name: "editorialImage",
                      type: "upload",
                      relationTo: "media",
                      label: "Protected editorial product image",
                      filterOptions: LOOKBOOK_PICKER_FILTERS.editorialImage,
                      admin: {
                        description:
                          'Only Media with Purpose "Lookbook product cutout" are listed.',
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: "SEO",
          fields: [
            {
              name: "seo",
              type: "group",
              label: "SEO",
              fields: [
                {
                  name: "title",
                  type: "text",
                  localized: true,
                  label: "Meta title",
                },
                {
                  name: "description",
                  type: "textarea",
                  localized: true,
                  label: "Meta description",
                },
              ],
            },
          ],
        },
        {
          label: "Media QA",
          fields: [
            {
              name: "assetReviews",
              type: "array",
              label: "Asset reviews",
              access: {
                read: authenticatedField,
              },
              admin: {
                initCollapsed: true,
                description:
                  "Approvals are tied to the exact media revision. Replacing media makes the review stale.",
              },
              fields: [
                {
                  name: "role",
                  type: "text",
                  required: true,
                  admin: { readOnly: true },
                },
                {
                  name: "media",
                  type: "upload",
                  relationTo: "media",
                  required: true,
                },
                {
                  name: "derivativeRevision",
                  type: "text",
                  required: true,
                  admin: { readOnly: true },
                },
                {
                  name: "policyVersion",
                  type: "text",
                  required: true,
                  admin: { readOnly: true },
                },
                {
                  name: "decision",
                  type: "select",
                  defaultValue: "pending",
                  options: [
                    { label: "Pending", value: "pending" },
                    { label: "Approved", value: "approved" },
                    { label: "Rejected", value: "rejected" },
                  ],
                },
                {
                  name: "notes",
                  type: "textarea",
                },
                {
                  name: "reviewer",
                  type: "relationship",
                  relationTo: "users",
                  admin: { readOnly: true },
                },
                {
                  name: "reviewedAt",
                  type: "date",
                  admin: { readOnly: true },
                },
              ],
            },
            {
              name: "releaseMedia",
              type: "json",
              access: {
                read: authenticatedField,
              },
              label: "Approved release snapshot",
              admin: {
                hidden: true,
                readOnly: true,
              },
            },
          ],
        },
      ],
    },
    {
      name: "archivedAt",
      type: "date",
      label: "Archived at",
      admin: {
        position: "sidebar",
        description:
          "Archived lookbooks keep their direct URL but leave active indexes.",
      },
    },
    {
      name: "sourceLookbook",
      type: "relationship",
      relationTo: "lookbooks",
      label: "Duplicated from",
      access: {
        read: authenticatedField,
      },
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (_data, _siblingData, { user }) => Boolean(user),
      },
    },
    {
      name: "studioPanel",
      type: "ui",
      admin: {
        position: "sidebar",
        components: {
          Field: "@/modules/lookbook-studio/admin/StudioPanel#StudioPanel",
        },
      },
    },
    ...slugField("title", {
      slugOverrides: { required: true, unique: true },
    }),
  ],
  hooks: {
    beforeChange: [prepareLookbookForSave],
    afterChange: [revalidateLookbookPublish],
    afterDelete: [revalidateLookbookDelete],
  },
  versions: {
    drafts: {
      autosave: {
        interval: 100,
      },
    },
    maxPerDoc: 50,
  },
};

export default Lookbooks;
