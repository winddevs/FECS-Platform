import { getLookbookEditorial, getLookbookHeading } from "@lib/data/lookbooks";
import { localizedAlternates } from "@lib/seo/alternates";
import {
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
} from "@lib/seo/breadcrumbs";
import { JsonLd } from "@lib/seo/json-ld";
import { createMetadata } from "@lib/seo/metadata";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";

import { isRunwayEnabled } from "@/modules/lookbook-studio/flags";
import { getPreviewLookbook } from "@/modules/lookbook-studio/server/preview";
import { resolveRunwayDTO } from "@/modules/lookbook-studio/server/resolve-runway";
import { RunwayExperience } from "@/modules/runway/components/RunwayExperience";

type Args = {
  params: Promise<{
    slug: string;
    locale: string;
    countryCode: string;
  }>;
};

const load = async (slug: string, locale: string, preview: boolean) => {
  if (!isRunwayEnabled()) return null;
  return preview
    ? getPreviewLookbook(slug, locale)
    : getLookbookEditorial(slug, locale);
};

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug, locale, countryCode } = await params;
  const { isEnabled: preview } = await draftMode();
  const editorial = await load(slug, locale, preview);
  if (!editorial) {
    return { title: "Lookbook", robots: { index: false, follow: false } };
  }

  const heading = await getLookbookHeading(editorial);

  return createMetadata({
    title: editorial.seoTitle ?? heading,
    description: editorial.seoDescription ?? editorial.description ?? heading,
    image: editorial.cover?.src,
    locale,
    alternates: localizedAlternates({
      locale,
      countryCode,
      path: `/lookbooks/${slug}`,
    }),
    robots: preview
      ? { index: false, follow: false, noarchive: true }
      : undefined,
  });
}

export default async function LookbookPage({ params }: Args) {
  const { slug, locale, countryCode } = await params;
  setRequestLocale(locale);
  const { isEnabled: preview } = await draftMode();
  const editorial = await load(slug, locale, preview);
  if (!editorial) notFound();

  const data = await resolveRunwayDTO(editorial, locale, countryCode);
  const path = `/${locale}/${countryCode}/lookbooks/${slug}`;

  return (
    <main>
      <RunwayExperience data={data} variant="page" />
      <JsonLd
        id="lookbook-breadcrumbs"
        code={buildBreadcrumbJsonLd([
          { name: "Home", path: `/${locale}/${countryCode}` },
          {
            name: "Lookbooks",
            path: `/${locale}/${countryCode}/lookbooks`,
          },
          { name: data.title, path },
        ])}
      />
      <JsonLd
        id="lookbook-collection"
        code={buildCollectionPageJsonLd({
          name: data.title,
          description: editorial.description,
          path,
          locale,
        })}
      />
    </main>
  );
}
