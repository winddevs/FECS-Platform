import {
  getSinglePublishedLookbook,
  listLookbookIndex,
} from "@lib/data/lookbooks";
import { localizedAlternates } from "@lib/seo/alternates";
import { createMetadata } from "@lib/seo/metadata";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PayloadImage } from "@/components/PayloadImage";
import { isRunwayEnabled } from "@/modules/lookbook-studio/flags";

type Args = {
  params: Promise<{ locale: string; countryCode: string }>;
  searchParams: Promise<{
    page?: string;
    q?: string;
    season?: string;
    archive?: string;
  }>;
};

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { locale, countryCode } = await params;
  const t = await getTranslations({ locale, namespace: "lookbook" });
  return createMetadata({
    title: t("indexTitle"),
    description: t("indexDescription"),
    locale,
    alternates: localizedAlternates({
      locale,
      countryCode,
      path: "/lookbooks",
    }),
  });
}

export default async function LookbooksIndex({ params, searchParams }: Args) {
  if (!isRunwayEnabled()) notFound();
  const { locale, countryCode } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "lookbook" });
  const archived = query.archive === "1";
  const page = Math.max(1, Number(query.page) || 1);
  const isUnfilteredIndex =
    !archived && !query.q?.trim() && !query.season?.trim();

  if (isUnfilteredIndex) {
    const single = await getSinglePublishedLookbook(locale);
    if (single) {
      redirect(`/${locale}/${countryCode}/lookbooks/${single.slug}`);
    }
  }

  const { docs, totalPages } = await listLookbookIndex({
    locale,
    page,
    limit: 12,
    search: query.q?.trim() || undefined,
    season: query.season?.trim() || undefined,
    archived,
  });

  const hrefFor = (next: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({
      q: query.q,
      season: query.season,
      archive: archived ? "1" : undefined,
      ...next,
    })) {
      if (value !== undefined && value !== "") {
        params.set(key, String(value));
      }
    }
    const qs = params.toString();
    return `/${locale}/${countryCode}/lookbooks${qs ? `?${qs}` : ""}`;
  };

  return (
    <main
      style={{
        width: "min(100% - 2rem, 1400px)",
        margin: "0 auto",
        padding: "3rem 0 5rem",
      }}
    >
      <header style={{ marginBottom: "2rem" }}>
        <h1
          style={{
            margin: 0,
            fontSize: "clamp(2rem, 5vw, 4.5rem)",
            fontWeight: 400,
          }}
        >
          {t("indexTitle")}
        </h1>
        <p style={{ maxWidth: "60ch", opacity: 0.75 }}>
          {t("indexDescription")}
        </p>
      </header>

      <form
        method="get"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.75rem",
          marginBottom: "2rem",
        }}
      >
        <label>
          <span className="sr-only">{t("search")}</span>
          <input
            name="q"
            defaultValue={query.q ?? ""}
            placeholder={t("searchPlaceholder")}
            style={{ minHeight: 44, padding: "0.5rem 0.75rem" }}
          />
        </label>
        <label>
          <span className="sr-only">{t("season")}</span>
          <input
            name="season"
            defaultValue={query.season ?? ""}
            placeholder={t("seasonPlaceholder")}
            style={{ minHeight: 44, padding: "0.5rem 0.75rem" }}
          />
        </label>
        {archived ? <input type="hidden" name="archive" value="1" /> : null}
        <button type="submit" style={{ minHeight: 44, padding: "0.5rem 1rem" }}>
          {t("apply")}
        </button>
        <Link
          href={hrefFor({ archive: undefined, page: undefined })}
          style={{
            minHeight: 44,
            display: "inline-flex",
            alignItems: "center",
            padding: "0 0.75rem",
          }}
        >
          {t("active")}
        </Link>
        <Link
          href={hrefFor({ archive: "1", page: undefined })}
          style={{
            minHeight: 44,
            display: "inline-flex",
            alignItems: "center",
            padding: "0 0.75rem",
          }}
        >
          {t("archive")}
        </Link>
      </form>

      {docs.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <ul
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: "2rem",
            margin: 0,
            padding: 0,
            listStyle: "none",
          }}
        >
          {docs.map((entry) => (
            <li key={entry.id}>
              <Link
                href={`/${locale}/${countryCode}/lookbooks/${entry.slug}`}
                style={{ color: "inherit", textDecoration: "none" }}
              >
                {entry.cover ? (
                  <PayloadImage
                    src={entry.cover.src}
                    alt={t("coverAlt", { title: entry.title })}
                    width={entry.cover.width}
                    height={entry.cover.height}
                    sizes="(max-width: 820px) 100vw, 33vw"
                    style={{
                      width: "100%",
                      height: "auto",
                      aspectRatio: "4 / 5",
                      objectFit: "cover",
                    }}
                  />
                ) : null}
                <h2
                  style={{
                    margin: "0.8rem 0 0.25rem",
                    fontSize: "1.1rem",
                    fontWeight: 500,
                  }}
                >
                  {entry.title}
                </h2>
                {entry.season ? (
                  <p style={{ margin: 0, opacity: 0.65 }}>{entry.season}</p>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 ? (
        <nav
          aria-label={t("indexTitle")}
          style={{
            display: "flex",
            gap: "1rem",
            alignItems: "center",
            marginTop: "2rem",
          }}
        >
          {page > 1 ? (
            <Link href={hrefFor({ page: page - 1 })}>{t("previous")}</Link>
          ) : null}
          <span>{t("page", { page, total: totalPages })}</span>
          {page < totalPages ? (
            <Link href={hrefFor({ page: page + 1 })}>{t("next")}</Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}
