import LocalizedClientLink from "@modules/common/components/localized-client-link";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Fragment } from "react";

/** Single 60:40 editorial story from the COS/TOTEME reference. */
export default async function Banners({ image }: { image: string | null }) {
  const t = await getTranslations("home.editorial");
  const title = t("title");

  return (
    <section
      className="sf-reference-editorial"
      aria-label={t("eyebrow")}
      data-landing-section="editorial"
    >
      <figure className="sf-reference-editorial-media">
        {image ? (
          <Image
            src={image}
            alt=""
            fill
            sizes="(max-width: 767px) 100vw, 60vw"
            quality={80}
          />
        ) : null}
      </figure>
      <div className="sf-reference-editorial-copy">
        <span className="sf-ref-eyebrow">{t("eyebrow")}</span>
        <h2>
          {title.split("\n").map((line, index, lines) => (
            <Fragment key={line}>
              {line}
              {index < lines.length - 1 ? <br /> : null}
            </Fragment>
          ))}
        </h2>
        <p>{t("description")}</p>
        <LocalizedClientLink href="/lookbooks" className="sf-ref-button">
          {t("cta")}
        </LocalizedClientLink>
      </div>
    </section>
  );
}
