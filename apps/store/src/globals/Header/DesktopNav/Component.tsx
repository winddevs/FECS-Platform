import { listCollections } from "@lib/data/collections";
import CartButton from "@modules/layout/components/cart-button";
import type { Header as MedusaHeader } from "@payload-types";
import { getTranslations } from "next-intl/server";
import type { TypedLocale } from "payload";
import { Suspense } from "react";

import LocaleSwitcher from "@/components/ui/locale-switcher";
import { getCachedGlobal } from "@/utilities/getGlobals";

import { HeaderClient, type HeaderFallbackLink } from "./Component.client";
import { HeaderShell } from "./HeaderShell";

export async function Header({ locale }: { locale: TypedLocale }) {
  const t = await getTranslations({ locale, namespace: "components.header" });
  const [headerData, collectionsResult] = await Promise.all([
    getCachedGlobal("header", 1, locale) as Promise<MedusaHeader>,
    listCollections({ limit: "1" }).catch(() => ({ collections: [] })),
  ]);
  const firstCollection = collectionsResult.collections[0];
  const fallbackLinks: HeaderFallbackLink[] = [
    {
      key: "new-arrivals",
      label: t("newArrivals"),
      href: "/store?sortBy=created_at",
    },
    {
      key: "collections",
      label: t("collections"),
      href: firstCollection
        ? `/collections/${firstCollection.handle}`
        : "/store",
    },
    {
      key: "lookbook",
      label: t("lookbook"),
      href: "/lookbooks",
    },
  ];

  return (
    <HeaderShell>
      <HeaderClient
        data={headerData}
        fallbackLinks={fallbackLinks}
        localeSlot={<LocaleSwitcher />}
        cartSlot={
          <Suspense
            fallback={
              <span
                className="sf-icon-btn"
                aria-label={t("cart", { count: 0 })}
              />
            }
          >
            <CartButton />
          </Suspense>
        }
      />
    </HeaderShell>
  );
}
