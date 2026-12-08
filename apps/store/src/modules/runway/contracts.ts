import type { GroundAnchor } from "./motion/depth";

export type PublicImage = {
  src: string;
  width: number;
  height: number;
  alt: string;
  /**
   * Public-safe geometry for a reviewed full-body cutout. The renderer also
   * has a tight-cutout fallback and can measure transparent padding client-side
   * when no reviewed geometry is available.
   */
  groundAnchor?: GroundAnchor;
};

export type RunwayVariant = {
  id: string;
  title: string;
  options: { optionId: string; name: string; value: string }[];
  priceLabel: string | null;
  currencyCode: string | null;
  availability: "available" | "unavailable" | "unknown";
};

export type RunwayProduct = {
  id: string;
  handle: string;
  title: string;
  href: string;
  image: PublicImage | null;
  availability: "available" | "unavailable" | "unknown";
  priceLabel: string | null;
  options: { id: string; title: string; values: string[] }[];
  variants: RunwayVariant[];
  variantHint: string | null;
};

export type RunwayLook = {
  key: string;
  title: string;
  caption: string | null;
  model: PublicImage;
  products: RunwayProduct[];
  editorialOnly: boolean;
};

export type RunwayDTO = {
  id: string;
  slug: string;
  locale: string;
  countryCode: string;
  /** Heading shown for the lookbook: the Medusa collection name (a proper noun, not translated), else the CMS title. */
  title: string;
  description: string;
  cover: PublicImage | null;
  theme: "studio-light" | "studio-dark";
  loop: boolean;
  looks: RunwayLook[];
  commerceState: "ready" | "degraded";
};

export type EditorialProduct = {
  cmsProductId: string;
  medusaId: string | null;
  variantHint: string | null;
  image: PublicImage | null;
};

export type EditorialLook = {
  key: string;
  title: string;
  caption: string | null;
  alt: string;
  model: PublicImage;
  editorialOnly: boolean;
  products: EditorialProduct[];
};

export type EditorialLookbook = {
  id: string;
  slug: string;
  title: string;
  description: string;
  collectionRef: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  cover: PublicImage | null;
  theme: "studio-light" | "studio-dark";
  loop: boolean;
  looks: EditorialLook[];
};
