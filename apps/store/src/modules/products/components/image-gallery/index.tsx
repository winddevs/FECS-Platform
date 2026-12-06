"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { type TouchEvent, useRef, useState } from "react";

import { PayloadImage } from "@/components/PayloadImage";

type ImageGalleryProps = {
  images: {
    id: string;
    url: string;
    alt?: string;
  }[];
  /** Product title, used for the placeholder initial and the default alt. */
  title?: string;
};

const STAGE_SIZES = "(max-width: 1023px) 100vw, 55vw";
const SWIPE_THRESHOLD_PX = 40;

const ImageGallery = ({ images, title = "" }: ImageGalleryProps) => {
  const t = useTranslations("products.images");
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const visible = images.filter((image) => !!image.url);
  const count = visible.length;
  const current = visible[index] ?? visible[0];

  const go = (next: number) => setIndex((next + count) % count);

  const altFor = (position: number) => {
    const fallback = title
      ? t("productImageAlt", { title, number: position + 1 })
      : t("productImage", { number: position + 1 });
    return visible[position]?.alt || fallback;
  };

  const galleryLabel = title ? t("galleryLabel", { title }) : t("gallery");

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null || count < 2) {
      return;
    }

    const endX = event.changedTouches[0]?.clientX;
    if (endX === undefined) {
      return;
    }

    const distance = endX - startX;
    if (Math.abs(distance) < SWIPE_THRESHOLD_PX) {
      return;
    }
    go(distance < 0 ? index + 1 : index - 1);
  };

  return (
    <div className="sf-gallery" data-testid="product-gallery">
      <div
        className="sf-stage"
        role="group"
        aria-roledescription="carousel"
        aria-label={galleryLabel}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {current ? (
          <PayloadImage
            key={current.id}
            src={current.url}
            alt={altFor(index)}
            fill
            priority
            sizes={STAGE_SIZES}
            quality={75}
            draggable={false}
          />
        ) : (
          <span className="sf-card-placeholder" aria-hidden="true">
            {title.charAt(0)}
          </span>
        )}
        {count > 1 && (
          <>
            <button
              type="button"
              className="sf-stage-arrow sf-stage-prev"
              aria-label={t("previous")}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sf-stage-arrow sf-stage-next"
              aria-label={t("next")}
              onClick={() => go(index + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </button>
            <span className="sf-stage-count" aria-hidden="true">
              {index + 1} / {count}
            </span>
            <span
              className="sf-visually-hidden"
              aria-live="polite"
              aria-atomic="true"
            >
              {t("imagePosition", { current: index + 1, total: count })}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <ul className="sf-thumbs">
          {visible.map((image, position) => (
            <li key={image.id}>
              <button
                type="button"
                className="sf-thumb"
                aria-label={t("showImage", { number: position + 1 })}
                aria-current={position === index}
                onClick={() => setIndex(position)}
              >
                <PayloadImage
                  src={image.url}
                  alt=""
                  fill
                  sizes="76px"
                  quality={50}
                  draggable={false}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ImageGallery;
