import { getLookbookEditorial } from "@lib/data/lookbooks";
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

  return createMetadata({
    title: editorial.seoTitle ?? editorial.title,
    description:
      editorial.seoDescription ?? editorial.description ?? editorial.title,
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
      <header
        style={{
          width: "min(100% - 2rem, 1600px)",
          margin: "0 auto",
          padding: "clamp(1rem, 3vw, 3rem) 0 1.5rem",
        }}
      >
        <p
          style={{
            margin: "0 0 0.5rem",
            fontSize: "0.75rem",
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            opacity: 0.7,
          }}
        >
          Lookbook
        </p>
        <h1
          style={{
            margin: 0,
            fontSize: "clamp(2rem, 5vw, 5rem)",
            fontWeight: 400,
            letterSpacing: "-0.04em",
            lineHeight: 0.98,
          }}
        >
          {editorial.title}
        </h1>
        {editorial.description ? (
          <p style={{ maxWidth: "62ch", lineHeight: 1.7, opacity: 0.75 }}>
            {editorial.description}
          </p>
        ) : null}
      </header>
      <RunwayExperience data={data} />
      <JsonLd
        id="lookbook-breadcrumbs"
        code={buildBreadcrumbJsonLd([
          { name: "Home", path: `/${locale}/${countryCode}` },
          {
            name: "Lookbooks",
            path: `/${locale}/${countryCode}/lookbooks`,
          },
          { name: editorial.title, path },
        ])}
      />
      <JsonLd
        id="lookbook-collection"
        code={buildCollectionPageJsonLd({
          name: editorial.title,
          description: editorial.description,
          path,
          locale,
        })}
      />
    </main>
  );
}
