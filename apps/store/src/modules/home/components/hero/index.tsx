import LocalizedClientLink from "@modules/common/components/localized-client-link";
import { getTranslations } from "next-intl/server";

import { PayloadImage } from "@/components/PayloadImage";

export type HeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta: string;
  href: string;
  image: string | null;
};

/**
 * Static campaign opener. Two art-directed images sit side by side on desktop;
 * mobile keeps the primary crop so the campaign never becomes a carousel.
 */
export default async function Hero({ slides }: { slides: HeroSlide[] }) {
  const t = await getTranslations("home.hero");
  const primary = slides[0];

  if (!primary) {
    return null;
  }

  return (
    <section
      className="sf-campaign"
      aria-label={t("label")}
      data-landing-section="campaign"
    >
      <div className="sf-campaign-media">
        {slides.slice(0, 2).map((slide, index) => (
          <figure key={slide.id} className="sf-campaign-panel">
            {slide.image ? (
              <PayloadImage
                src={slide.image}
                alt={slide.title}
                fill
                sizes="(max-width: 767px) 100vw, 50vw"
                quality={80}
                priority={index === 0}
                draggable={false}
              />
            ) : (
              <span className="sf-campaign-placeholder" aria-hidden="true">
                {slide.title}
              </span>
            )}
          </figure>
        ))}
      </div>

      <div className="sf-campaign-copy">
        <p className="sf-eyebrow">{primary.eyebrow}</p>
        <h1>{primary.title}</h1>
        <p className="sf-campaign-subtitle">{primary.subtitle}</p>
        <LocalizedClientLink
          href={primary.href}
          className="sf-ref-under"
          data-testid="hero-cta"
        >
          {primary.cta}
        </LocalizedClientLink>
      </div>
    </section>
  );
}
