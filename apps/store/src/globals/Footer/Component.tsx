import type { Footer } from "@payload-types";
import { getTranslations } from "next-intl/server";
import type { TypedLocale } from "payload";
import React from "react";

import { CMSLink } from "@/components/Link";
import { PayloadImage } from "@/components/PayloadImage";
import { ThemeSelector } from "@/providers/Theme/ThemeSelector";
import { getCachedGlobal } from "@/utilities/getGlobals";

export async function Footer({ locale }: { locale: TypedLocale }) {
  const t = await getTranslations({ locale, namespace: "components.footer" });
  const footerData: Footer = await getCachedGlobal("footer", 1, locale);
  const footerLogo = footerData?.logo;
  const footerLogoMedia =
    footerLogo && typeof footerLogo === "object" ? footerLogo : null;
  const footerColumns = footerData?.columns || [];

  return (
    <footer className="w-full bg-background">
      <div className="w-full flex flex-col justify-between">
        <div className="flex flex-col content-container">
          {footerLogoMedia?.url && (
            <div className="h-20 sm:h-32 md:h-38 lg:h-48 xl:h-56 relative overflow-hidden">
              <PayloadImage
                src={footerLogoMedia.url}
                alt={footerLogoMedia.alt || t("logoAlt")}
                width={footerLogoMedia.width || 200}
                height={footerLogoMedia.height || 30}
                className="object-contain w-full h-auto max-w-full absolute left-0 top-[25%] sm:top-[30%] md:top-[40%] lg:top-[15%] xl:top-[5%]"
                style={{
                  aspectRatio: `${footerLogoMedia.width}/${footerLogoMedia.height}`,
                }}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between content-container w-full flex-wrap">
          <p className="text-sm text-gray-500">© BIBAE STUDIOS</p>
          <div className="flex gap-4">
            <a href="#" className="text-gray-500 hover:text-primary">
              instagram
            </a>
            <a href="#" className="text-gray-500 hover:text-primary">
              facebook
            </a>
            <a href="#" className="text-gray-500 hover:text-primary">
              twitter
            </a>
            <a href="#" className="text-gray-500 hover:text-primary">
              linkedin
            </a>
          </div>
        </div>
      </div>

      <div className="w-full content-container border-t">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="flex justify-end w-full">
            <ThemeSelector />
          </div>
          {footerColumns.map((col, i) => (
            <div key={i} className="flex flex-col">
              <h3 className="py-[0.3rem]">{col?.label}</h3>
              <nav className="flex flex-col gap-2">
                {col?.navItems?.map(({ link }, i) => (
                  <CMSLink key={i} {...link} />
                ))}
              </nav>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}
