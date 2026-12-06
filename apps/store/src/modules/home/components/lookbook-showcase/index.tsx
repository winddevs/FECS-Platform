import { retrieveCollection } from "@lib/data/collections";
import { getLookbookEditorial } from "@lib/data/lookbooks";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import { getTranslations } from "next-intl/server";

import { Reveal } from "@/components/storefront/reveal";
import { isRunwayEnabled } from "@/modules/lookbook-studio/flags";
import { resolveRunwayDTO } from "@/modules/lookbook-studio/server/resolve-runway";
import { RunwayExperience } from "@/modules/runway/components/RunwayExperience";

type LookbookShowcaseProps = {
  slug: string | null;
  locale: string;
  countryCode: string;
};

/**
 * Renders the actual published runway on the landing page. The standalone
 * lookbook page and this section share the same DTO and component, so motion,
 * product data and cart behaviour cannot drift apart.
 */
export default async function LookbookShowcase({
  slug,
  locale,
  countryCode,
}: LookbookShowcaseProps) {
  if (!slug || !isRunwayEnabled()) {
    return null;
  }

  const t = await getTranslations("home.lookbooks");
  const editorial = await getLookbookEditorial(slug, locale);
  if (!editorial || editorial.looks.length === 0) {
    return null;
  }

  const data = await resolveRunwayDTO(editorial, locale, countryCode);
  const path = `/lookbooks/${editorial.slug}`;
  const collection = editorial.collectionRef
    ? await retrieveCollection(editorial.collectionRef).catch(() => null)
    : null;
  const title = collection?.title ?? editorial.title;

  return (
    <section className="sf-section" aria-labelledby="home-lookbooks-title">
      <Reveal>
        <div className="sf-section-head">
          <p className="sf-eyebrow">{t("eyebrow")}</p>
          <h2 id="home-lookbooks-title" className="sf-section-title">
            {title}
          </h2>
          {editorial.description ? (
            <p className="sf-lookbook-showcase-description">
              {editorial.description}
            </p>
          ) : null}
        </div>
      </Reveal>
      <Reveal>
        <RunwayExperience data={data} variant="embedded" />
      </Reveal>
      <div className="sf-center">
        <LocalizedClientLink href={path} className="sf-btn sf-btn-outline">
          {t("openLookbook")}
        </LocalizedClientLink>
      </div>
    </section>
  );
}
