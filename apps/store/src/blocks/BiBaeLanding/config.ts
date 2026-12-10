import type { Block } from "payload";

export const BiBaeLanding: Block = {
  slug: "biBaeLanding",
  interfaceName: "BiBaeLandingBlock",
  labels: {
    singular: "BiBae Landing",
    plural: "BiBae Landings",
  },
  fields: [
    {
      name: "hero",
      type: "group",
      fields: [
        { name: "eyebrow", type: "text", required: true },
        { name: "title", type: "text", required: true },
        { name: "subtitle", type: "textarea", required: true },
        { name: "ctaLabel", type: "text", required: true },
        { name: "ctaUrl", type: "text", required: true },
        {
          name: "primaryImage",
          type: "upload",
          relationTo: "media",
          admin: {
            description:
              "Left campaign image; use a sharp source at least 2560px wide for Retina hero crops. Falls back to latest products.",
          },
        },
        {
          name: "secondaryImage",
          type: "upload",
          relationTo: "media",
          admin: {
            description:
              "Right campaign image; use a sharp source at least 2560px wide for Retina hero crops. Falls back to latest products.",
          },
        },
      ],
    },
    {
      name: "newArrivals",
      type: "group",
      fields: [
        { name: "title", type: "text", required: true },
        { name: "viewAllLabel", type: "text", required: true },
        { name: "viewAllUrl", type: "text", required: true },
      ],
    },
    {
      name: "editorial",
      type: "group",
      fields: [
        { name: "eyebrow", type: "text", required: true },
        {
          name: "title",
          type: "textarea",
          required: true,
          admin: { description: "Use a new line for the second line." },
        },
        { name: "description", type: "textarea", required: true },
        { name: "ctaLabel", type: "text", required: true },
        { name: "ctaUrl", type: "text", required: true },
        { name: "image", type: "upload", relationTo: "media" },
      ],
    },
    {
      name: "selectedPieces",
      type: "group",
      fields: [
        { name: "title", type: "text", required: true },
        { name: "ctaLabel", type: "text", required: true },
        { name: "ctaUrl", type: "text", required: true },
        { name: "exploreLabel", type: "text", required: true },
      ],
    },
    {
      name: "closing",
      type: "group",
      fields: [
        { name: "eyebrow", type: "text", required: true },
        { name: "title", type: "text", required: true },
        { name: "text", type: "textarea", required: true },
      ],
    },
  ],
};

export default BiBaeLanding;
