import type { HomeData } from "@lib/data/home";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import ProductPreview from "@modules/products/components/product-preview";
import { getTranslations } from "next-intl/server";

export type LatestProductsContent = {
  title: string;
  viewAllLabel: string;
  viewAllHref: string;
};

export default async function LatestProducts({
  data,
  content,
}: {
  data: HomeData;
  content?: LatestProductsContent;
}) {
  const t = await getTranslations("home.bestSellers");
  const products = data.newDesigns.slice(0, 4);

  if (products.length === 0) {
    return null;
  }

  return (
    <section
      className="sf-reference-section"
      aria-labelledby="new-arrivals-title"
      data-landing-section="new-arrivals"
    >
      <div className="sf-reference-section-head">
        <h2 id="new-arrivals-title">{content?.title ?? t("title")}</h2>
        <LocalizedClientLink
          href={content?.viewAllHref ?? "/store"}
          className="sf-ref-under"
        >
          {content?.viewAllLabel ?? t("viewAll")}
        </LocalizedClientLink>
      </div>
      <ul className="sf-reference-product-grid" data-testid="home-products">
        {products.map((product) => (
          <li key={product.id}>
            <ProductPreview product={product} variant="compact" />
          </li>
        ))}
      </ul>
    </section>
  );
}
