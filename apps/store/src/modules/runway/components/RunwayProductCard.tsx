"use client";

import { addToCart } from "@lib/data/cart";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayProduct, RunwayVariant } from "../contracts";

import styles from "../runway.module.css";

const ADDED_FEEDBACK_MS = 1600;
const IMAGE_SIZES = "(max-width: 820px) 160px, 25vw";
const FOCUSABLE_IN_PICKER = "button:not(:disabled)";

type CardStatus = "idle" | "added" | "error";

type RunwayProductCardProps = {
  product: RunwayProduct;
  /** Names the look this piece belongs to, e.g. "Look 02". */
  lookLabel: string;
  countryCode: string;
  commerceDisabled: boolean;
  /** Position on the rail strip. Only rail cards have one. */
  railIndex?: number;
  tone?: "odd" | "even";
  placement?: "rail" | "drawer";
  /** Rail only: load the image now rather than when the card nears the view. */
  preload?: boolean;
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

const glyphFor = (isAdding: boolean, status: CardStatus): string => {
  if (isAdding) return "…";
  if (status === "added") return "✓";
  return "+";
};

export const RunwayProductCard = ({
  product,
  lookLabel,
  countryCode,
  commerceDisabled,
  railIndex,
  tone = "odd",
  placement = "rail",
  preload = false,
}: RunwayProductCardProps) => {
  const t = useTranslations("lookbook");
  const hintedVariant = product.variants.find(
    (variant) => variant.id === product.variantHint
  );
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    optionStateFor(hintedVariant)
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [status, setStatus] = useState<CardStatus>("idle");
  const addRef = useRef<HTMLButtonElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedVariant = useMemo(
    () => findVariant(product, selected),
    [product, selected]
  );
  const needsChoice = !selectedVariant;
  const availability = selectedVariant?.availability ?? product.availability;
  const priceLabel = selectedVariant?.priceLabel ?? product.priceLabel;
  const isPurchasable = availability === "available";
  const canPress =
    !(commerceDisabled || isAdding) &&
    availability !== "unavailable" &&
    (needsChoice || isPurchasable);
  const canConfirm =
    !(commerceDisabled || isAdding) &&
    Boolean(selectedVariant) &&
    isPurchasable;

  useEffect(() => {
    if (pickerOpen) {
      pickerRef.current
        ?.querySelector<HTMLButtonElement>(FOCUSABLE_IN_PICKER)
        ?.focus();
      return;
    }
    if (restoreFocusRef.current) {
      restoreFocusRef.current = false;
      addRef.current?.focus();
    }
  }, [pickerOpen]);

  useEffect(
    () => () => {
      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current);
      }
    },
    []
  );

  const closePicker = () => {
    restoreFocusRef.current = true;
    setPickerOpen(false);
  };

  const changeOption = (optionId: string, value: string) => {
    setStatus("idle");
    setSelected((current) => ({ ...current, [optionId]: value }));
  };

  const addSelected = async () => {
    if (!(selectedVariant && canConfirm)) return;
    setIsAdding(true);
    setStatus("idle");
    try {
      await addToCart({
        variantId: selectedVariant.id,
        quantity: 1,
        countryCode,
      });
      setStatus("added");
      if (pickerOpen) closePicker();
      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = setTimeout(
        () => setStatus("idle"),
        ADDED_FEEDBACK_MS
      );
    } catch {
      setStatus("error");
    } finally {
      setIsAdding(false);
    }
  };

  const handlePrimary = () => {
    if (needsChoice) {
      setStatus("idle");
      setPickerOpen(true);
      return;
    }
    return addSelected();
  };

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

  const buttonLabel = (() => {
    if (isAdding) return t("adding");
    if (needsChoice) {
      return availability === "unavailable"
        ? t("outOfStock")
        : t("selectVariant");
    }
    if (availability === "unavailable") return t("outOfStock");
    if (availability === "unknown") return t("availabilityUnknown");
    return t("addToCart");
  })();

  return (
    <article
      className={styles.product}
      aria-label={`${lookLabel}: ${product.title}`}
      data-card-index={railIndex}
      data-placement={placement}
      data-tone={tone}
    >
      <div className={styles.shot} inert={pickerOpen}>
        {product.image ? (
          <PayloadImage
            src={product.image.src}
            alt={product.image.alt}
            width={product.image.width}
            height={product.image.height}
            sizes={IMAGE_SIZES}
            // A rail card slides into view within a frame or two, so once the
            // page has settled its image is fetched ahead of time (low
            // priority, never competing with the model image). Before that,
            // and in the drawer, the browser loads it lazily.
            loading={placement === "rail" && preload ? "eager" : "lazy"}
            fetchPriority={placement === "rail" && preload ? "low" : "auto"}
            className={styles.shotImage}
          />
        ) : (
          <div className={styles.shotEmpty} aria-hidden="true" />
        )}
      </div>
      <div className={styles.meta} inert={pickerOpen}>
        <h3 className={styles.productName}>
          <a className={styles.productLink} href={product.href}>
            {product.title}
          </a>
        </h3>
        {priceLabel ? <span className={styles.price}>{priceLabel}</span> : null}
        {commerceDisabled ? null : (
          <button
            ref={addRef}
            type="button"
            className={styles.add}
            onClick={handlePrimary}
            disabled={!canPress}
            aria-busy={isAdding}
            aria-expanded={needsChoice ? pickerOpen : undefined}
            aria-label={buttonLabel}
            title={buttonLabel}
            data-status={status}
          >
            <span aria-hidden="true">{glyphFor(isAdding, status)}</span>
          </button>
        )}
      </div>

      {pickerOpen ? (
        <div
          ref={pickerRef}
          className={styles.picker}
          role="group"
          aria-label={t("selectVariant")}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            closePicker();
          }}
        >
          <button
            type="button"
            className={styles.pickerClose}
            onClick={closePicker}
            aria-label={t("closePanel")}
          >
            <span aria-hidden="true">✕</span>
          </button>
          {product.options.map((option) => (
            <div
              className={styles.pickerGroup}
              key={option.id}
              role="group"
              aria-label={t("chooseOption", { option: option.title })}
            >
              <span className={styles.pickerLabel}>{option.title}</span>
              <div className={styles.chips}>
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
            </div>
          ))}
          <button
            type="button"
            className={styles.pickerConfirm}
            onClick={addSelected}
            disabled={!canConfirm}
            aria-busy={isAdding}
          >
            {isAdding ? t("adding") : t("addToCart")}
          </button>
        </div>
      ) : null}

      {status === "error" ? (
        <p className={styles.cardError} role="alert">
          {t("addError")}
        </p>
      ) : null}
      <p className={styles.srOnly} role="status" aria-live="polite">
        {status === "added" ? t("added") : ""}
      </p>
    </article>
  );
};

export default RunwayProductCard;
