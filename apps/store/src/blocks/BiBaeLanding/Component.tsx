import { getHomeData } from "@lib/data/home";
import { getTranslations } from "next-intl/server";

import Banners, {
  type EditorialContent,
} from "@/modules/home/components/banners";
import Hero, { type HeroSlide } from "@/modules/home/components/hero";
import LatestProducts, {
  type LatestProductsContent,
} from "@/modules/home/components/latest-products";
import Quote, { type QuoteContent } from "@/modules/home/components/quote";
import SelectedPieces, {
  type SelectedPiecesContent,
} from "@/modules/home/components/selected-pieces";

type MediaValue = number | { url?: string | null } | null | undefined;

type BiBaeLandingProps = {
  hero?: {
    eyebrow?: string | null;
    title?: string | null;
    subtitle?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    primaryImage?: MediaValue;
    secondaryImage?: MediaValue;
  } | null;
  newArrivals?: {
    title?: string | null;
    viewAllLabel?: string | null;
    viewAllUrl?: string | null;
  } | null;
  editorial?: {
    eyebrow?: string | null;
    title?: string | null;
    description?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    image?: MediaValue;
  } | null;
  selectedPieces?: {
    title?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    exploreLabel?: string | null;
  } | null;
  closing?: {
    eyebrow?: string | null;
    title?: string | null;
    text?: string | null;
  } | null;
  locale: string;
  countryCode: string;
};

const mediaUrl = (value: MediaValue): string | null => {
  if (!value || typeof value !== "object") return null;
  return typeof value.url === "string" && value.url ? value.url : null;
};

export const BiBaeLandingBlock = async ({
  hero,
  newArrivals,
  editorial,
  selectedPieces,
  closing,
  locale,
  countryCode,
}: BiBaeLandingProps) => {
  const t = await getTranslations("home");
  const data = await getHomeData(countryCode);

  const primaryImage =
    mediaUrl(hero?.primaryImage) ?? data?.backdrops[0] ?? null;
  const secondaryImage =
    mediaUrl(hero?.secondaryImage) ?? data?.backdrops[1] ?? null;

  const slides: HeroSlide[] = [
    {
      id: "primary",
      eyebrow: hero?.eyebrow ?? t("hero.slides.one.eyebrow"),
      title: hero?.title ?? t("hero.slides.one.title"),
      subtitle: hero?.subtitle ?? t("hero.slides.one.subtitle"),
      cta: hero?.ctaLabel ?? t("hero.slides.one.cta"),
      href: hero?.ctaUrl ?? "/store",
      image: primaryImage,
    },
    {
      id: "secondary",
      eyebrow: hero?.eyebrow ?? t("hero.slides.one.eyebrow"),
      title: hero?.title ?? t("hero.slides.one.title"),
      subtitle: hero?.subtitle ?? t("hero.slides.one.subtitle"),
      cta: hero?.ctaLabel ?? t("hero.slides.one.cta"),
      href: hero?.ctaUrl ?? "/store",
      image: secondaryImage,
    },
  ];

  const newArrivalsContent: LatestProductsContent = {
    title: newArrivals?.title ?? t("bestSellers.title"),
    viewAllLabel: newArrivals?.viewAllLabel ?? t("bestSellers.viewAll"),
    viewAllHref: newArrivals?.viewAllUrl ?? "/store",
  };

  const editorialContent: EditorialContent = {
    eyebrow: editorial?.eyebrow ?? t("editorial.eyebrow"),
    title: editorial?.title ?? t("editorial.title"),
    description: editorial?.description ?? t("editorial.description"),
    ctaLabel: editorial?.ctaLabel ?? t("editorial.cta"),
    ctaHref: editorial?.ctaUrl ?? "/lookbooks",
  };

  const selectedContent: SelectedPiecesContent = {
    title: selectedPieces?.title ?? t("selectedPieces.title"),
    ctaLabel: selectedPieces?.ctaLabel ?? t("selectedPieces.cta"),
    ctaHref: selectedPieces?.ctaUrl ?? "/lookbooks",
    exploreLabel: selectedPieces?.exploreLabel ?? t("selectedPieces.explore"),
  };

  const closingContent: QuoteContent = {
    eyebrow: closing?.eyebrow ?? t("quote.eyebrow"),
    title: closing?.title ?? t("quote.title"),
    text: closing?.text ?? t("quote.text"),
  };

  return (
    <div className="sf-reference-home">
      <Hero slides={slides} />
      {data && (
        <>
          <LatestProducts data={data} content={newArrivalsContent} />
          <div className="sf-reference-space" aria-hidden="true" />
          <Banners
            image={mediaUrl(editorial?.image) ?? data.backdrops[1] ?? null}
            content={editorialContent}
            locale={locale}
          />
          <div className="sf-reference-space" aria-hidden="true" />
          <SelectedPieces
            products={data.latest.slice(0, 2)}
            content={selectedContent}
            locale={locale}
          />
          <div className="sf-reference-space" aria-hidden="true" />
        </>
      )}
      <Quote content={closingContent} />
    </div>
  );
};

export default BiBaeLandingBlock;
