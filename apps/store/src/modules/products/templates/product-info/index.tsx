import LocalizedClientLink from "@modules/common/components/localized-client-link";
// @ts-ignore
import { RichText } from "@payloadcms/richtext-lexical/react";
import { useTranslations } from "next-intl";

import { StoreProductWithPayload } from "../../../../types/global";

type ProductInfoProps = {
  product: StoreProductWithPayload;
};

/** Collection link and title, shown above the price and options. */
const ProductInfo = ({ product }: ProductInfoProps) => {
  return (
    <div id="product-info">
      {product.collection && (
        <LocalizedClientLink
          href={`/collections/${product.collection.handle}`}
          className="sf-pdp-collection"
        >
          {product.collection.title}
        </LocalizedClientLink>
      )}
      <h1 className="sf-pdp-title" data-testid="product-title">
        {product?.payload_product?.title || product.title}
      </h1>
    </div>
  );
};

/** Long description, rendered from the CMS rich text when present. */
export const ProductDescription = ({ product }: ProductInfoProps) => {
  const t = useTranslations("products.detail");
  const richDescription = product?.payload_product?.description;

  if (richDescription !== undefined) {
    return (
      <section
        className="sf-pdp-description"
        aria-labelledby="product-description-title"
      >
        <h2 id="product-description-title" className="sf-pdp-section-title">
          {t("description")}
        </h2>
        <div className="sf-pdp-desc">
          <RichText data={richDescription} />
        </div>
      </section>
    );
  }

  if (!product.description) {
    return null;
  }

  return (
    <section
      className="sf-pdp-description"
      aria-labelledby="product-description-title"
    >
      <h2 id="product-description-title" className="sf-pdp-section-title">
        {t("description")}
      </h2>
      <p
        className="sf-pdp-desc whitespace-pre-line"
        data-testid="product-description"
      >
        {product.description}
      </p>
    </section>
  );
};

export default ProductInfo;
