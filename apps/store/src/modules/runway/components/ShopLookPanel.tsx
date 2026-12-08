"use client";

import { addToCart } from "@lib/data/cart";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayProduct, RunwayVariant } from "../contracts";
import { useSmoothRailScroll } from "../motion/useSmoothRailScroll";

import styles from "../runway.module.css";

export type RailProduct = {
  key: string;
  lookIndex: number;
  railIndex: number;
  product: RunwayProduct;
};

type ProductCardProps = {
  item: RailProduct;
  countryCode: string;
  commerceDisabled: boolean;
};

const optionStateFor = (variant: RunwayVariant | undefined) =>
  Object.fromEntries(
    (variant?.options ?? []).map((option) => [option.optionId, option.value])
  );

const findVariant = (
  product: RunwayProduct,
  selected: Record<string, string>
): RunwayVariant | undefined => {
  if (product.variants.length === 1) return product.variants[0];
  if (product.options.length === 0) return undefined;
  if (
    product.options.some(
      (option) => !selected[option.id] || selected[option.id] === ""
    )
  ) {
    return undefined;
  }

  return product.variants.find((variant) =>
    product.options.every((option) =>
      variant.options.some(
        (variantOption) =>
          variantOption.optionId === option.id &&
          variantOption.value === selected[option.id]
      )
    )
  );
};

export const RunwayProductCard = ({
  item,
  countryCode,
  commerceDisabled,
}: ProductCardProps) => {
  const t = useTranslations("lookbook");
  const { product } = item;
  const hintedVariant = product.variants.find(
    (variant) => variant.id === product.variantHint
  );
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    optionStateFor(hintedVariant)
  );
  const [isAdding, setIsAdding] = useState(false);
  const [status, setStatus] = useState<"idle" | "added" | "error">("idle");

  const selectedVariant = useMemo(
    () => findVariant(product, selected),
    [product, selected]
  );
  const availability = selectedVariant?.availability ?? product.availability;
  const priceLabel = selectedVariant?.priceLabel ?? product.priceLabel;
  const canAdd =
    !commerceDisabled &&
    Boolean(selectedVariant) &&
    availability === "available" &&
    !isAdding;

  const changeOption = (optionId: string, value: string) => {
    setStatus("idle");
    setSelected((current) => ({ ...current, [optionId]: value }));
  };

  const handleAdd = async () => {
    if (!selectedVariant || !canAdd) return;
    setIsAdding(true);
    setStatus("idle");
    try {
      await addToCart({
        variantId: selectedVariant.id,
        quantity: 1,
        countryCode,
      });
      setStatus("added");
    } catch {
      setStatus("error");
    } finally {
      setIsAdding(false);
    }
  };

  const buttonLabel = (() => {
    if (isAdding) return t("adding");
    if (!selectedVariant) return t("selectVariant");
    if (availability === "unavailable") return t("outOfStock");
    if (availability === "unknown") return t("availabilityUnknown");
    return t("addToCart");
  })();

  const needsChoice = product.variants.length > 1;

  const valueUnavailable = (optionId: string, value: string): boolean => {
    const matching = product.variants.filter((variant) =>
      variant.options.some(
        (option) => option.optionId === optionId && option.value === value
      )
    );
    return (
      matching.length > 0 &&
      matching.every((variant) => variant.availability === "unavailable")
    );
  };

  return (
    <article
      className={styles.product}
      data-card-index={item.railIndex}
      data-look-index={item.lookIndex}
      style={{ transform: "translate3d(0, 0, 0)" }}
    >
      <div className={styles.productMedia}>
        {product.image ? (
          <PayloadImage
            src={product.image.src}
            alt={product.image.alt}
            width={product.image.width}
            height={product.image.height}
            sizes="(max-width: 820px) 60vw, 22vw"
            className={styles.productImage}
          />
        ) : (
          <div className={styles.productImageEmpty} aria-hidden="true" />
        )}
      </div>
      <div className={styles.productMeta}>
        <div className={styles.productText}>
          <a className={styles.productLink} href={product.href}>
            {product.title}
          </a>
          {priceLabel ? <p className={styles.price}>{priceLabel}</p> : null}
          {needsChoice && product.options.length > 0 ? (
            <div className={styles.options}>
              {product.options.map((option) => (
                <div
                  className={styles.chips}
                  key={option.id}
                  role="group"
                  aria-label={t("chooseOption", { option: option.title })}
                >
                  {option.values.map((value) => (
                    <button
                      type="button"
                      aria-pressed={selected[option.id] === value}
                      className={styles.chip}
                      key={value}
                      onClick={() => changeOption(option.id, value)}
                      disabled={
                        isAdding ||
                        commerceDisabled ||
                        valueUnavailable(option.id, value)
                      }
                    >
                      {value}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {commerceDisabled ? null : (
          <button
            type="button"
            className={styles.addButton}
            onClick={handleAdd}
            disabled={!canAdd}
            aria-busy={isAdding}
            aria-label={buttonLabel}
            title={buttonLabel}
          >
            {isAdding ? "…" : "+"}
          </button>
        )}
        {commerceDisabled ? (
          <p className={styles.status}>{t("commerceUnavailable")}</p>
        ) : (
          <p
            className={`${styles.status} ${
              status === "error" ? styles.statusError : ""
            }`}
            role={status === "error" ? "alert" : "status"}
            aria-live="polite"
          >
            {status === "error" ? t("addError") : ""}
          </p>
        )}
      </div>
    </article>
  );
};

export const ShopLookPanel = ({
  id,
  items,
  lookLabel,
  lookIndex,
  lookPosition,
  countryCode,
  commerceDisabled,
  position,
  reducedMotion,
  onRailWheel,
}: {
  id?: string;
  items: RailProduct[];
  lookLabel: string;
  lookIndex: number;
  lookPosition: string;
  countryCode: string;
  commerceDisabled: boolean;
  position: number;
  reducedMotion: boolean;
  onRailWheel?: (event: WheelEvent) => void;
}) => {
  const t = useTranslations("lookbook");
  const listRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const previousPositionRef = useRef(position);
  const previousLookRef = useRef(lookIndex);
  useSmoothRailScroll(listRef, lookIndex, onRailWheel);

  useEffect(() => {
    const direction = position >= previousPositionRef.current ? 1 : -1;
    previousPositionRef.current = position;
    if (previousLookRef.current === lookIndex) return;

    previousLookRef.current = lookIndex;
    if (reducedMotion || !listRef.current?.animate) return;

    animationRef.current?.cancel();
    animationRef.current = listRef.current.animate(
      [
        {
          opacity: 0.45,
          transform: `translate3d(0, ${direction * 28}px, 0)`,
        },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    );
  }, [lookIndex, position, reducedMotion]);

  useEffect(() => () => animationRef.current?.cancel(), []);

  return (
    <aside
      id={id}
      className={styles.rail}
      aria-label={`${t("shopThisLook")} — ${lookLabel}`}
      tabIndex={-1}
    >
      <div className={styles.railHeading}>
        <h2 className={styles.railTitle}>{t("shopThisLook")}</h2>
        <span className={styles.railCount}>{lookPosition}</span>
      </div>
      {items.length === 0 ? (
        <p className={styles.empty}>{t("editorialLook")}</p>
      ) : (
        <div
          ref={listRef}
          className={styles.productList}
          data-count={items.length}
        >
          {items.map((item) => (
            <RunwayProductCard
              key={item.key}
              item={item}
              countryCode={countryCode}
              commerceDisabled={commerceDisabled}
            />
          ))}
        </div>
      )}
    </aside>
  );
};

export default ShopLookPanel;
