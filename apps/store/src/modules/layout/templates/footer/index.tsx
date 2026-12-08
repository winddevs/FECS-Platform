import { listCollections } from "@lib/data/collections";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import MedusaCTA from "@modules/layout/components/medusa-cta";
import { getTranslations } from "next-intl/server";

import { ThemeSelector } from "@/providers/Theme/ThemeSelector";

const FOOTER_COLLECTION_LIMIT = 3;
const SOCIAL_LINKS = [
  { label: "Instagram", href: "https://www.instagram.com/bibae.studios/" },
  { label: "TikTok", href: "https://www.tiktok.com/@bibaestudios" },
  { label: "Shopee", href: "https://vn.shp.ee/Wm7Ecw6z" },
] as const;

export default async function Footer() {
  const t = await getTranslations("layout.footer");
  const tLookbook = await getTranslations("lookbook");
  const { collections } = await listCollections({
    fields: "*products",
  });

  return (
    <footer className="sf-footer">
      <div className="sf-footer-main">
        <div>
          <LocalizedClientLink href="/" className="sf-footer-brand">
            BIBAE STUDIOS
          </LocalizedClientLink>
          <p className="sf-footer-about">{t("about")}</p>
          <nav
            className="sf-footer-nav sf-footer-socials"
            aria-label={t("socials")}
          >
            {SOCIAL_LINKS.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>

        <nav className="sf-footer-nav" aria-label={t("shop")}>
          <LocalizedClientLink href="/store">
            {t("allProducts")}
          </LocalizedClientLink>
          <LocalizedClientLink href="/lookbooks">
            {tLookbook("indexTitle")}
          </LocalizedClientLink>
          {collections?.slice(0, FOOTER_COLLECTION_LIMIT).map((collection) => (
            <LocalizedClientLink
              key={collection.id}
              href={`/collections/${collection.handle}`}
            >
              {collection.title}
            </LocalizedClientLink>
          ))}
          <LocalizedClientLink href="/posts">{t("blog")}</LocalizedClientLink>
        </nav>
      </div>

      <div className="sf-footer-bottom">
        <p>{t("copyright")}</p>
        <div className="sf-footer-utilities">
          <ThemeSelector />
          <MedusaCTA />
        </div>
      </div>
    </footer>
  );
}
