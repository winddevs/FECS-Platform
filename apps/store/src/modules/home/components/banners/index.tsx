import { getLookbookIndexHref } from "@lib/data/lookbooks";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import { getTranslations } from "next-intl/server";
import { Fragment } from "react";

import { PayloadImage } from "@/components/PayloadImage";

/** Single 60:40 editorial story from the COS/TOTEME reference. */
export type EditorialContent = {
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
};

export default async function Banners({
  image,
  content,
  locale,
}: {
  image: string | null;
  content?: EditorialContent;
  locale: string;
}) {
  const t = await getTranslations("home.editorial");
  const title = content?.title ?? t("title");
  const ctaHref = await getLookbookIndexHref({
    href: content?.ctaHref ?? "/lookbooks",
    locale,
  });

  return (
    <section
      className="sf-reference-editorial"
      aria-label={content?.eyebrow ?? t("eyebrow")}
      data-landing-section="editorial"
    >
      <figure className="sf-reference-editorial-media">
        {image ? (
          <PayloadImage
            src={image}
            alt=""
            fill
            sizes="(max-width: 767px) 100vw, 60vw"
            quality={80}
          />
        ) : null}
      </figure>
      <div className="sf-reference-editorial-copy">
        <span className="sf-ref-eyebrow">
          {content?.eyebrow ?? t("eyebrow")}
        </span>
        <h2>
          {title.split("\n").map((line, index, lines) => (
            <Fragment key={line}>
              {line}
              {index < lines.length - 1 ? <br /> : null}
            </Fragment>
          ))}
        </h2>
        <p>{content?.description ?? t("description")}</p>
        <LocalizedClientLink href={ctaHref} className="sf-ref-button">
          {content?.ctaLabel ?? t("cta")}
        </LocalizedClientLink>
      </div>
    </section>
  );
}
