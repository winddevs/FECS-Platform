import { getLookbookIndexHref } from "@lib/data/lookbooks";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import ProductPreview from "@modules/products/components/product-preview";
import { getTranslations } from "next-intl/server";

import type { StoreProductWithPayload } from "../../../../types/global";

/** Two large editorial product stories, matching the reference lookbook teaser. */
export type SelectedPiecesContent = {
  title: string;
  ctaLabel: string;
  ctaHref: string;
  exploreLabel: string;
};

export default async function SelectedPieces({
  products,
  content,
  locale,
}: {
  products: StoreProductWithPayload[];
  content?: SelectedPiecesContent;
  locale: string;
}) {
  const t = await getTranslations("home.selectedPieces");

  if (products.length === 0) {
    return null;
  }

  const ctaHref = await getLookbookIndexHref({
    href: content?.ctaHref ?? "/lookbooks",
    locale,
  });

  return (
    <section
      className="sf-reference-section"
      aria-labelledby="selected-pieces-title"
      data-landing-section="selected-pieces"
    >
      <div className="sf-reference-section-head">
        <h2 id="selected-pieces-title">{content?.title ?? t("title")}</h2>
        <LocalizedClientLink href={ctaHref} className="sf-ref-under">
          {content?.ctaLabel ?? t("cta")}
        </LocalizedClientLink>
      </div>
      <ul className="sf-reference-story-grid">
        {products.map((product) => (
          <li key={product.id}>
            <ProductPreview
              product={product}
              variant="story"
              storyLabel={content?.exploreLabel}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
