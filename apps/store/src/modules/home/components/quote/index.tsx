import { getTranslations } from "next-intl/server";

export default async function Quote() {
  const t = await getTranslations("home.quote");

  return (
    <section className="sf-reference-closing" data-landing-section="closing">
      <span className="sf-ref-eyebrow">{t("eyebrow")}</span>
      <h2>{t("title")}</h2>
      <p>{t("text")}</p>
    </section>
  );
}
