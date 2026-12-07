import { getProductPrice } from "@lib/util/get-product-price";
import { HttpTypes } from "@medusajs/types";
import LocalizedClientLink from "@modules/common/components/localized-client-link";
import { getLocale, getTranslations } from "next-intl/server";

import { PayloadImage } from "@/components/PayloadImage";

import {
  getProductImages,
  getProductThumbnail,
} from "../../../../lib/util/payload-images";
import { StoreProductWithPayload } from "../../../../types/global";
import PreviewPrice from "./price";

const CARD_IMAGE_SIZES =
  "(max-width: 640px) 46vw, (max-width: 1180px) 30vw, 400px";

export default async function ProductPreview({
  product,
  isFeatured,
  label,
  variant = "default",
  storyLabel,
}: {
  product: StoreProductWithPayload;
  isFeatured?: boolean;
  /** Small caps line above the title, e.g. the collection name. */
  label?: string;
  region?: HttpTypes.StoreRegion;
  /** Landing-page presentations from the COS/TOTEME reference. */
  variant?: "default" | "compact" | "story";
  /** Localized label for the story-card link. */
  storyLabel?: string;
}) {
  const locale = await getLocale();
  const { cheapestPrice } = getProductPrice({ locale, product });
  const exploreLabel =
    storyLabel ??
    (variant === "story"
      ? (await getTranslations("home.selectedPieces"))("explore")
      : null);

  const title = product.payload_product?.title || product.title;
  const thumbnailData = getProductThumbnail(product);
  const primaryUrl = thumbnailData?.url || product.thumbnail || null;
  const hoverUrl =
    getProductImages(product).find((image) => image.url !== primaryUrl)?.url ??
    null;
  const isSale = cheapestPrice?.price_type === "sale";
  const cardLabel = label ?? product.collection?.title;
  const imageSizes =
    variant === "story" ? "(max-width: 767px) 100vw, 50vw" : CARD_IMAGE_SIZES;

  return (
    <LocalizedClientLink
      href={`/products/${product.handle}`}
      className={`sf-card${variant === "default" ? "" : ` sf-card-${variant}`}`}
      data-testid="product-wrapper"
    >
      <div className="sf-card-media">
        {primaryUrl ? (
          <PayloadImage
            src={primaryUrl}
            alt={title}
            fill
            sizes={imageSizes}
            quality={75}
            draggable={false}
            priority={isFeatured}
          />
        ) : (
          <span className="sf-card-placeholder" aria-hidden="true">
            {title.charAt(0)}
          </span>
        )}
        {primaryUrl && hoverUrl && (
          <PayloadImage
            className="sf-card-img-hover"
            src={hoverUrl}
            alt=""
            fill
            sizes={imageSizes}
            quality={75}
            draggable={false}
          />
        )}
        {variant === "default" && isSale && cheapestPrice && (
          <span className="sf-card-badge">
            -{cheapestPrice.percentage_diff}%
          </span>
        )}
      </div>
      {variant === "default" ? (
        <div className="sf-card-info">
          {cardLabel && <p className="sf-card-cat">{cardLabel}</p>}
          <h3 className="sf-card-title" data-testid="product-title">
            {title}
          </h3>
          {cheapestPrice && <PreviewPrice price={cheapestPrice} />}
        </div>
      ) : variant === "compact" ? (
        <div className="sf-reference-product-meta">
          <h3
            className="sf-reference-product-title"
            data-testid="product-title"
          >
            {title}
          </h3>
          {cheapestPrice && (
            <div className="sf-reference-product-price">
              <PreviewPrice price={cheapestPrice} />
            </div>
          )}
        </div>
      ) : (
        <div className="sf-reference-story-meta">
          <span>{title}</span>
          <span className="sf-ref-under">{exploreLabel}</span>
        </div>
      )}
    </LocalizedClientLink>
  );
}
