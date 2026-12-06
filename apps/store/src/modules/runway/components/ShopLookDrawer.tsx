"use client";

import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useRef } from "react";

import type { RailProduct } from "./ShopLookPanel";
import { RunwayProductCard } from "./ShopLookPanel";

import styles from "../runway.module.css";

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const ShopLookDrawer = ({
  open,
  title,
  items,
  countryCode,
  commerceDisabled,
  onClose,
  returnFocusRef,
}: {
  open: boolean;
  title: string;
  items: RailProduct[];
  countryCode: string;
  commerceDisabled: boolean;
  onClose: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) => {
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
      const last = focusable.at(-1)!;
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

  if (!open) return null;

  return (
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
          {items.length === 0 ? (
            <p className={styles.empty}>{t("editorialLook")}</p>
          ) : (
            items.map((item, index) => (
              <div className={styles.drawerCard} key={item.key}>
                <RunwayProductCard
                  item={item}
                  index={index}
                  countryCode={countryCode}
                  commerceDisabled={commerceDisabled}
                />
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export default ShopLookDrawer;
