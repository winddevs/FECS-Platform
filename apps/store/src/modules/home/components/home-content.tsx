import { getHomeData } from "@lib/data/home";
import { getTranslations } from "next-intl/server";

import Banners from "./banners";
import Hero, { type HeroSlide } from "./hero";
import LatestProducts from "./latest-products";
import Quote from "./quote";
import SelectedPieces from "./selected-pieces";

export default async function HomeContent({
  countryCode,
  locale,
}: {
  countryCode: string;
  locale: string;
}) {
  const t = await getTranslations("home.hero.slides");
  const data = await getHomeData(countryCode);
  const featuredCollection = data?.latest.find(
    (product) => product.collection?.handle
  )?.collection;
  const featuredHref = featuredCollection
    ? `/collections/${featuredCollection.handle}`
    : "/store";

  const slides: HeroSlide[] = (["one", "two"] as const).map((key, index) => ({
    id: key,
    eyebrow: t(`${key}.eyebrow`),
    title: t(`${key}.title`),
    subtitle: t(`${key}.subtitle`),
    cta: t(`${key}.cta`),
    href: index === 0 ? featuredHref : "/store",
    image: data?.backdrops[index] ?? null,
  }));

  return (
    <div className="sf-reference-home">
      <Hero slides={slides} />
      {data && (
        <>
          <LatestProducts data={data} />
          <div className="sf-reference-space" aria-hidden="true" />
          <Banners
            image={data.backdrops[1] ?? data.backdrops[0] ?? null}
            locale={locale}
          />
          <div className="sf-reference-space" aria-hidden="true" />
          <SelectedPieces products={data.latest.slice(0, 2)} locale={locale} />
          <div className="sf-reference-space" aria-hidden="true" />
        </>
      )}
      <Quote />
    </div>
  );
}
