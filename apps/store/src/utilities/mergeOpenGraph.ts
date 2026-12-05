import type { Metadata } from "next";

import { getServerSideURL } from "./getURL";

const defaultOpenGraph: Metadata["openGraph"] = {
  type: "website",
  description: "Comfort × Fashion × Everyday Living",
  images: [
    {
      url: `${getServerSideURL()}/public-logo.png`,
    },
  ],
  siteName: "BIBAE STUDIOS",
  title: "BIBAE STUDIOS",
};

export const mergeOpenGraph = (
  og?: Metadata["openGraph"]
): Metadata["openGraph"] => {
  return {
    ...defaultOpenGraph,
    ...og,
    images: og?.images ? og.images : defaultOpenGraph.images,
  };
};
