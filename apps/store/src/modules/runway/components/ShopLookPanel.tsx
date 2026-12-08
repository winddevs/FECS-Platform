"use client";

import { useTranslations } from "next-intl";
import type { RefObject } from "react";

import type { RunwayProduct } from "../contracts";
import { type RailEntry, padNumber } from "../rail-strip";
import { RunwayProductCard } from "./RunwayProductCard";

import styles from "../runway.module.css";

export type RailItem = RailEntry<RunwayProduct>;

type ShopLookPanelProps = {
  id?: string;
  /** Strip entries currently worth keeping in the DOM. */
  entries: RailItem[];
  label: string;
  countryCode: string;
  commerceDisabled: boolean;
  /** The runway moves the cards; this is the element that holds them. */
  listRef: RefObject<HTMLDivElement | null>;
  /** Load every rail image now (after the page settles) instead of on view. */
  preload: boolean;
};

const toneFor = (index: number): "odd" | "even" =>
  index % 2 === 0 ? "odd" : "even";

/**
 * The rail is one strip of every product, slid by the runway position. The
 * position (`--offset`) and `inert` of each card are written by the runway
 * frame loop, so React only decides which cards exist.
 */
export const ShopLookPanel = ({
  id,
  entries,
  label,
  countryCode,
  commerceDisabled,
  listRef,
  preload,
}: ShopLookPanelProps) => {
  const t = useTranslations("lookbook");

  return (
    <aside id={id} className={styles.rail} aria-label={label} tabIndex={-1}>
      <h2 className={styles.srOnly}>{t("shopThisLook")}</h2>
      <div ref={listRef} className={styles.railList}>
        {entries.map((entry) => {
          const lookLabel = `Look ${padNumber(entry.lookIndex + 1)}`;
          if (!entry.product) {
            return (
              <article
                className={styles.product}
                aria-label={lookLabel}
                data-card-index={entry.index}
                data-tone={toneFor(entry.index)}
                key={entry.key}
              >
                <p className={styles.editorialNote}>{t("editorialLook")}</p>
              </article>
            );
          }
          return (
            <RunwayProductCard
              key={entry.key}
              product={entry.product}
              lookLabel={lookLabel}
              countryCode={countryCode}
              commerceDisabled={commerceDisabled}
              railIndex={entry.index}
              tone={toneFor(entry.index)}
              preload={preload}
            />
          );
        })}
      </div>
    </aside>
  );
};

export default ShopLookPanel;
