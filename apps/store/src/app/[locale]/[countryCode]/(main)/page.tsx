import { getPageBySlug } from "@lib/data/pages";
import { localizedAlternates } from "@lib/seo/alternates";
import { JsonLd } from "@lib/seo/json-ld";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
} from "@lib/seo/organization";
import HomeContent from "@modules/home/components/home-content";
import HomeFallback from "@modules/home/components/home-fallback";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { draftMode } from "next/headers";
import type { TypedLocale } from "payload";
import { Suspense } from "react";

import { RenderBlocks } from "@/blocks/RenderBlocks";
import { generateMeta } from "@/utilities/generateMeta";

// The landing blocks stream per-request catalog data, so navigation into the
// home page is allowed to block (the shared layouts already opt out).
export const instant = false;

export async function generateMetadata(props: {
  params: Promise<{ locale: string; countryCode: string }>;
}): Promise<Metadata> {
  const { locale, countryCode } = await props.params;
  const page = await getPageBySlug({
    slug: "home",
    locale: locale as TypedLocale,
  });

  if (page) {
    return generateMeta({ doc: page });
  }

  const t = await getTranslations({ locale, namespace: "metadata" });
  return {
    title: t("title"),
    description: t("description"),
    alternates: localizedAlternates({ locale, countryCode }),
  };
}

export default async function Home(props: {
  params: Promise<{ locale: string; countryCode: string }>;
}) {
  const { locale, countryCode } = await props.params;
  const { isEnabled: draft } = await draftMode();
  const typedLocale = locale as TypedLocale;
  const page = await getPageBySlug({
    slug: "home",
    locale: typedLocale,
    draft,
  });

  return (
    <>
      <JsonLd id="organization-json-ld" code={buildOrganizationJsonLd()} />
      <JsonLd
        id="website-json-ld"
        code={buildWebSiteJsonLd({ locale, countryCode })}
      />
      {page ? (
        <article>
          <RenderBlocks
            blocks={page.layout}
            locale={typedLocale}
            countryCode={countryCode}
          />
        </article>
      ) : (
        <Suspense fallback={<HomeFallback />}>
          <HomeContent countryCode={countryCode} locale={locale} />
        </Suspense>
      )}
    </>
  );
}
