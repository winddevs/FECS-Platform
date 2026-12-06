import type { Block } from "payload";

export const RunwayLookbook: Block = {
  slug: "runwayLookbook",
  interfaceName: "RunwayLookbookBlock",
  labels: {
    singular: "Runway Lookbook",
    plural: "Runway Lookbooks",
  },
  fields: [
    {
      name: "lookbook",
      type: "relationship",
      relationTo: "lookbooks",
      required: true,
    },
    {
      name: "presentation",
      type: "select",
      defaultValue: "embedded",
      options: [
        { label: "Full width", value: "full" },
        { label: "Embedded", value: "embedded" },
      ],
    },
    {
      name: "ctaLabel",
      type: "text",
      localized: true,
      label: "Full lookbook link label",
    },
  ],
};

export default RunwayLookbook;
