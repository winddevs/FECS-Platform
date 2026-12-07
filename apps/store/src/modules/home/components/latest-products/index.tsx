import type { HomeData } from "@lib/data/home";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import ProductPreview from "@modules/products/components/product-preview";
import { getTranslations } from "next-intl/server";

export default async function LatestProducts({ data }: { data: HomeData }) {
  const t = await getTranslations("home.bestSellers");
  const products = data.latest.slice(0, 4);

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
        <h2 id="new-arrivals-title">{t("title")}</h2>
        <LocalizedClientLink href="/store" className="sf-ref-under">
          {t("viewAll")}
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
