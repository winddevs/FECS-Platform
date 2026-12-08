"use client";

import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import type { RunwayDTO, RunwayProduct } from "../contracts";
import { RunwayProductCard } from "./RunwayProductCard";

import styles from "../runway.module.css";

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ShopLookDrawerProps = {
  open: boolean;
  /** The runway theme, so the portal keeps the same colour variables. */
  theme: RunwayDTO["theme"];
  title: string;
  lookLabel: string;
  products: RunwayProduct[];
  countryCode: string;
  commerceDisabled: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

export const ShopLookDrawer = ({
  open,
  theme,
  title,
  lookLabel,
  products,
  countryCode,
  commerceDisabled,
  onClose,
  returnFocusRef,
}: ShopLookDrawerProps) => {
  const t = useTranslations("lookbook");
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = [
        ...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!(first && last)) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (returnFocusRef?.current) {
        returnFocusRef.current.focus();
      } else {
        previouslyFocused?.focus();
      }
    };
  }, [open, onClose, returnFocusRef]);

  if (!open || typeof document === "undefined") return null;

  // Rendered under <body>: inside the runway it would sit below the sticky
  // site header and hide its own title and close button. The wrapper carries
  // the runway root class so the colour variables still apply.
  return createPortal(
    <div className={`${styles.root} ${styles.drawerPortal}`} data-theme={theme}>
      <div className={styles.drawerLayer}>
        <button
          type="button"
          tabIndex={-1}
          className={styles.drawerBackdrop}
          aria-label={t("closePanel")}
          onClick={onClose}
        />
        <section
          ref={panelRef}
          className={styles.drawer}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <header className={styles.drawerHeader}>
            <h2 className={styles.drawerTitle}>{title}</h2>
            <button
              ref={closeRef}
              type="button"
              className={styles.drawerClose}
              onClick={onClose}
              aria-label={t("closePanel")}
            >
              ✕
            </button>
          </header>
          <div className={styles.drawerBody}>
            {products.length === 0 ? (
              <p className={styles.empty}>{t("editorialLook")}</p>
            ) : (
              products.map((product, index) => (
                <div
                  className={styles.drawerCard}
                  key={`${product.id}:${index}`}
                >
                  <RunwayProductCard
                    product={product}
                    lookLabel={lookLabel}
                    countryCode={countryCode}
                    commerceDisabled={commerceDisabled}
                    tone={index % 2 === 0 ? "odd" : "even"}
                    placement="drawer"
                  />
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>,
    document.body
  );
};

export default ShopLookDrawer;
