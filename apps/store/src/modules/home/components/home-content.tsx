import { getHomeData } from "@lib/data/home";
import { listLookbookIndex } from "@lib/data/lookbooks";
import { getTranslations } from "next-intl/server";

import Banners from "./banners";
import CategoryTiles from "./category-tiles";
import Hero, { type HeroSlide } from "./hero";
import LatestProducts from "./latest-products";
import LookbookShowcase from "./lookbook-showcase";
import Marquee from "./marquee";
import Quote from "./quote";
import Values from "./values";

export default async function HomeContent({
  countryCode,
  locale,
}: {
  countryCode: string;
  locale: string;
}) {
  const t = await getTranslations("home.hero.slides");
  const [data, lookbooks] = await Promise.all([
    getHomeData(countryCode),
    listLookbookIndex({ locale, limit: 3 }).catch(() => ({
      docs: [],
      total: 0,
      totalPages: 0,
    })),
  ]);

  const slides: HeroSlide[] = (["one", "two"] as const).map((key, index) => ({
    id: key,
    eyebrow: t(`${key}.eyebrow`),
    title: t(`${key}.title`),
    subtitle: t(`${key}.subtitle`),
    cta: t(`${key}.cta`),
    href: "/store",
    image: data?.backdrops[index] ?? null,
  }));

  return (
    <>
      <Hero slides={slides} />
      <Marquee />
      <LookbookShowcase
        slug={lookbooks.docs[0]?.slug ?? null}
        locale={locale}
        countryCode={countryCode}
      />
      {data && (
        <>
          <CategoryTiles tiles={data.tiles} />
          <Banners backdrops={data.backdrops} />
          <LatestProducts data={data} />
        </>
      )}
      <Values />
      <Quote />
    </>
  );
}
