import { getTranslations } from "next-intl/server";

export type QuoteContent = {
  eyebrow: string;
  title: string;
  text: string;
};

export default async function Quote({ content }: { content?: QuoteContent }) {
  const t = await getTranslations("home.quote");

  return (
    <section className="sf-reference-closing" data-landing-section="closing">
      <span className="sf-ref-eyebrow">{content?.eyebrow ?? t("eyebrow")}</span>
      <h2>{content?.title ?? t("title")}</h2>
      <p>{content?.text ?? t("text")}</p>
    </section>
  );
}
