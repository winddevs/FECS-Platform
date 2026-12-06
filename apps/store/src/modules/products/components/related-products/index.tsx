import { listProducts } from "@lib/data/products";
import { getRegion } from "@lib/data/regions";
import { HttpTypes } from "@medusajs/types";
import { getTranslations } from "next-intl/server";

import Product from "../product-preview";

type RelatedProductsProps = {
  product: HttpTypes.StoreProduct;
  countryCode: string;
};

const RELATED_PRODUCTS_LIMIT = 4;

type RelatedProductQuery = HttpTypes.StoreProductParams & {
  collection_id?: string[];
  tag_id?: string[];
  is_giftcard?: boolean;
  limit?: number;
};

export default async function RelatedProducts({
  product,
  countryCode,
}: RelatedProductsProps) {
  const t = await getTranslations("products.related");
  const region = await getRegion(countryCode);

  if (!region) {
    return null;
  }

  // edit this function to define your related products logic
  const queryParams: RelatedProductQuery = {};
  if (region?.id) {
    queryParams.region_id = region.id;
  }
  if (product.collection_id) {
    queryParams.collection_id = [product.collection_id];
  }
  if (product.tags) {
    queryParams.tag_id = product.tags
      .map((t) => t.id)
      .filter(Boolean) as string[];
  }
  queryParams.is_giftcard = false;
  // One extra row covers the current product being present in the response.
  queryParams.limit = RELATED_PRODUCTS_LIMIT + 1;

  const products = await listProducts({
    queryParams,
    countryCode,
  }).then(({ response }) => {
    return response.products
      .filter((responseProduct) => responseProduct.id !== product.id)
      .slice(0, RELATED_PRODUCTS_LIMIT);
  });

  if (!products.length) {
    return null;
  }

  return (
    <div>
      <div className="sf-section-head">
        <p className="sf-eyebrow">{t("title")}</p>
        <h2 className="sf-section-title">{t("subtitle")}</h2>
      </div>

      <ul className="sf-grid">
        {products.map((product) => (
          <li key={product.id}>
            <Product region={region} product={product} />
          </li>
        ))}
      </ul>
    </div>
  );
}
