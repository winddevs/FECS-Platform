"use client";

import { addToCart } from "@lib/data/cart";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayProduct, RunwayVariant } from "../contracts";

import styles from "../runway.module.css";

type ProductCardProps = {
  product: RunwayProduct;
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
  product,
  countryCode,
  commerceDisabled,
}: ProductCardProps) => {
  const t = useTranslations("lookbook");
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

  return (
    <article className={styles.product}>
      {product.image ? (
        <PayloadImage
          src={product.image.src}
          alt={product.image.alt}
          width={product.image.width}
          height={product.image.height}
          sizes="72px"
          className={styles.productImage}
        />
      ) : (
        <div className={styles.productImageEmpty} aria-hidden="true" />
      )}
      <div className={styles.productBody}>
        <a className={styles.productLink} href={product.href}>
          {product.title}
        </a>
        {priceLabel ? <p className={styles.price}>{priceLabel}</p> : null}

        {product.options.length > 0 ? (
          <div className={styles.options}>
            {product.options.map((option) => (
              <label className={styles.optionLabel} key={option.id}>
                <span>{option.title}</span>
                <select
                  className={styles.select}
                  value={selected[option.id] ?? ""}
                  onChange={(event) =>
                    changeOption(option.id, event.target.value)
                  }
                  disabled={isAdding || commerceDisabled}
                  aria-label={t("chooseOption", { option: option.title })}
                >
                  <option value="">{t("selectOption")}</option>
                  {option.values.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : null}

        {commerceDisabled ? (
          <p className={styles.status}>{t("commerceUnavailable")}</p>
        ) : (
          <>
            <button
              type="button"
              className={styles.addButton}
              onClick={handleAdd}
              disabled={!canAdd}
              aria-busy={isAdding}
            >
              {buttonLabel}
            </button>
            <p
              className={`${styles.status} ${
                status === "error" ? styles.statusError : ""
              }`}
              role={status === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {status === "added"
                ? t("added")
                : status === "error"
                  ? t("addError")
                  : ""}
            </p>
          </>
        )}
      </div>
    </article>
  );
};

export const ShopLookPanel = ({
  products,
  countryCode,
  commerceDisabled,
}: {
  products: RunwayProduct[];
  countryCode: string;
  commerceDisabled: boolean;
}) => {
  const t = useTranslations("lookbook");

  return (
    <aside className={styles.rail} aria-label={t("shopThisLook")}>
      <h2 className={styles.railTitle}>{t("shopThisLook")}</h2>
      {products.length === 0 ? (
        <p className={styles.empty}>{t("editorialLook")}</p>
      ) : (
        <div className={styles.productList}>
          {products.map((product) => (
            <RunwayProductCard
              key={product.id}
              product={product}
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
