import type { GroundAnchor } from "./motion/depth";

export type PublicImage = {
  src: string;
  width: number;
  height: number;
  alt: string;
  groundAnchor?: GroundAnchor; // only for protected, validated full-body cutouts
  sources?: { src: string; width: number }[];
};
export type RunwayVariant = {
  id: string;
  title: string;
  options: { name: string; value: string }[];
  priceLabel: string | null;
  currencyCode: string | null;
  availability: "available" | "unavailable" | "unknown";
};
export type RunwayProduct = {
  type: "internal";
  itemKey: string;
  id: string;
  handle: string;
  title: string;
  href: string;
  image: PublicImage | null;
  availability: "available" | "unavailable" | "unknown";
  priceLabel: string | null;
  variants: RunwayVariant[];
  variantHint: string | null;
};
export type ExternalRunwayItem = {
  type: "external";
  itemKey: string;
  externalProductId: string;
  title: string;
  brand: string | null;
  category: string;
  merchantLabel: string;
  platform: string;
  image: PublicImage | null;
  outboundPath: string | null; // local published-placement route, not arbitrary target
  linkState: "active" | "unavailable";
};
export type StylingOnlyItem = {
  type: "styling";
  itemKey: string;
  title: string;
  image: PublicImage | null;
  description: string | null;
};
export type ConceptRunwayItem = {
  type: "concept";
  itemKey: string;
  conceptProductId: string;
  title: string;
  image: PublicImage | null;
  interestEnabled: boolean;
};
export type PublicStylingItem =
  | RunwayProduct
  | ExternalRunwayItem
  | StylingOnlyItem
  | ConceptRunwayItem;
export type RunwayLook = {
  key: string;
  title: string;
  caption: string | null;
  model: PublicImage;
  items: PublicStylingItem[];
};
export type RunwayDTO = {
  id: string;
  slug: string;
  locale: string;
  countryCode: string;
  title: string;
  description: string;
  cover: PublicImage;
  theme: "studio-light" | "studio-dark";
  loop: boolean;
  looks: RunwayLook[];
  commerceState: "ready" | "degraded";
};
