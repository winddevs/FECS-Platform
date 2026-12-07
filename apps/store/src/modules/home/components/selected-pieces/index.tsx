import LocalizedClientLink from "@modules/common/components/localized-client-link";
import ProductPreview from "@modules/products/components/product-preview";
import { getTranslations } from "next-intl/server";

import type { StoreProductWithPayload } from "../../../../types/global";

/** Two large editorial product stories, matching the reference lookbook teaser. */
export default async function SelectedPieces({
  products,
}: {
  products: StoreProductWithPayload[];
}) {
  const t = await getTranslations("home.selectedPieces");

  if (products.length === 0) {
    return null;
  }

  return (
    <section
      className="sf-reference-section"
      aria-labelledby="selected-pieces-title"
      data-landing-section="selected-pieces"
    >
      <div className="sf-reference-section-head">
        <h2 id="selected-pieces-title">{t("title")}</h2>
        <LocalizedClientLink href="/lookbooks" className="sf-ref-under">
          {t("cta")}
        </LocalizedClientLink>
      </div>
      <ul className="sf-reference-story-grid">
        {products.map((product) => (
          <li key={product.id}>
            <ProductPreview product={product} variant="story" />
          </li>
        ))}
      </ul>
    </section>
  );
}
