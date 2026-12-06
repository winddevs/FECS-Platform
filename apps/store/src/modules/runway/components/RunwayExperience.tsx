"use client";

import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayDTO } from "../contracts";
import { effectiveLoop, getLookPlacement, mod } from "../motion/depth";
import { useRunwayMotion } from "../motion/useRunwayMotion";
import { RunwayStatic } from "./RunwayStatic";
import { ShopLookDrawer } from "./ShopLookDrawer";
import { ShopLookPanel, type RailProduct } from "./ShopLookPanel";

import styles from "../runway.module.css";

type RunwayExperienceProps = {
  data: RunwayDTO;
  /**
   * `page` fills the viewport under the site header and owns the page `h1`.
   * `embedded` sits inside a Pages block that already renders its own heading.
   */
  variant?: "page" | "embedded";
};

/** Matches the prototype's horizontal rail; wide enough for a readable card. */
const MOBILE_CARD_WIDTH = 190;

const pad = (value: number): string => String(value).padStart(2, "0");

const renderedIndexes = (
  active: number,
  count: number,
  loop: boolean
): number[] => {
  if (count <= 0) return [];
  const looping = effectiveLoop(count, loop);
  const indexes: number[] = [];
  for (const offset of [-1, 0, 1, 2, 3, 4]) {
    let index = active + offset;
    if (looping) {
      index = ((index % count) + count) % count;
    } else if (index < 0 || index >= count) {
      continue;
    }
    if (!indexes.includes(index)) indexes.push(index);
  }
  return indexes;
};

const InteractiveRunway = ({
  data,
  variant = "embedded",
}: RunwayExperienceProps) => {
  const railId = useId();
  const t = useTranslations("lookbook");
  const stageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const numberStripRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const shopTriggerRef = useRef<HTMLButtonElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const closeShop = useCallback(() => setShopOpen(false), []);

  const railProducts = useMemo<RailProduct[]>(
    () =>
      data.looks.flatMap((look, lookIndex) =>
        look.products.map((product, productIndex) => ({
          key: `${look.key}:${product.id}:${productIndex}`,
          lookIndex,
          product,
        }))
      ),
    [data.looks]
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const renderFrame = useCallback(
    (position: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const nodes = stage.querySelectorAll<HTMLElement>("[data-look-index]");
      nodes.forEach((node) => {
        const index = Number(node.dataset.lookIndex);
        const placement = getLookPlacement(
          position,
          index,
          data.looks.length,
          data.loop
        );
        node.style.setProperty("--x", String(placement.x));
        node.style.setProperty("--foot", String(placement.foot));
        node.style.setProperty("--height", String(placement.height));
        node.style.opacity = String(placement.alpha);
        node.style.filter = `blur(${placement.blur}px)`;
        node.style.visibility = placement.visible ? "visible" : "hidden";
        node.style.zIndex = String(1000 - Math.round(placement.depth * 20));
      });

      const count = data.looks.length;
      const strip = numberStripRef.current;
      const firstNumber = strip?.firstElementChild as HTMLElement | null;
      if (strip && firstNumber) {
        const height = firstNumber.offsetHeight;
        strip.style.transform = `translateY(${-mod(position, count) * height}px)`;
      }

      const rail = railRef.current;
      if (!rail) return;
      const cards = rail.querySelectorAll<HTMLElement>("[data-card-index]");
      if (cards.length === 0) return;
      const mobile = window.matchMedia("(max-width: 820px)").matches;
      const cardStep = mobile ? MOBILE_CARD_WIDTH : rail.clientHeight / 3;
      const total = cardStep * cards.length;
      const railSize = mobile ? rail.clientWidth : rail.clientHeight;
      // Two items per look in the reference. Scale the same continuous motion
      // to the real average so the active look's products still line up.
      const cardsPerLook = cards.length / data.looks.length;
      cards.forEach((card, index) => {
        const offset =
          mod((index - position * cardsPerLook) * cardStep + cardStep, total) -
          cardStep;
        card.style.transform = mobile
          ? `translate3d(${offset}px,0,0)`
          : `translate3d(0,${offset}px,0)`;
        card.style.height = `${mobile ? rail.clientHeight : cardStep}px`;
        card.style.width = mobile ? `${MOBILE_CARD_WIDTH}px` : "100%";
        const visible = offset + cardStep > 0.5 && offset < railSize - 0.5;
        card.inert = !visible;
        card.setAttribute("aria-hidden", String(!visible));
      });
    },
    [data.looks.length, data.loop]
  );

  const motion = useRunwayMotion({
    count: data.looks.length,
    loop: data.loop,
    reducedMotion,
    stageRef,
    railRef,
    onFrame: renderFrame,
  });

  const activeLook = data.looks[motion.activeIndex] ?? data.looks[0];
  const [announcement, setAnnouncement] = useState("");

  // Announce only a settled look, not every intermediate frame/index.
  useEffect(() => {
    if (motion.isSettling || !activeLook) return;
    const timer = setTimeout(() => {
      setAnnouncement(
        t("lookAnnouncement", {
          index: motion.activeIndex + 1,
          total: data.looks.length,
          title: activeLook.title,
        })
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [activeLook, data.looks.length, motion.activeIndex, motion.isSettling, t]);

  const indexes = useMemo(
    () => renderedIndexes(motion.activeIndex, data.looks.length, data.loop),
    [motion.activeIndex, data.looks.length, data.loop]
  );

  if (!activeLook) {
    return <RunwayStatic data={data} showIntro={variant === "page"} />;
  }

  return (
    <>
      <div className={styles.experience}>
        <div
          ref={stageRef}
          className={styles.stage}
          role="region"
          aria-roledescription={t("carousel")}
          aria-label={t("runwayLabel", { title: data.title })}
          aria-describedby={`${railId}-help`}
          tabIndex={0}
          data-active-look={activeLook.key}
          {...motion.handlers}
          onPointerMove={(event) => {
            motion.handlers.onPointerMove(event);
            if (event.pointerType !== "mouse") return;
            const stage = stageRef.current;
            const ring = ringRef.current;
            if (!stage || !ring) return;
            const target = event.target as HTMLElement | null;
            const interactive = Boolean(
              target?.closest("button, a, input, select, textarea")
            );
            const rect = stage.getBoundingClientRect();
            ring.style.left = `${event.clientX - rect.left}px`;
            ring.style.top = `${event.clientY - rect.top}px`;
            ring.classList.toggle(styles.ringVisible, !interactive);
            stage.classList.toggle(styles.customCursor, !interactive);
          }}
          onPointerLeave={() => {
            ringRef.current?.classList.remove(styles.ringVisible);
            stageRef.current?.classList.remove(styles.customCursor);
          }}
        >
          {indexes.map((index) => {
            const look = data.looks[index];
            if (!look) return null;
            const active = index === motion.activeIndex;
            return (
              <div
                key={look.key}
                data-look-index={index}
                className={styles.model}
                aria-hidden={!active}
                style={
                  {
                    "--aspect": `${look.model.width} / ${look.model.height}`,
                  } as React.CSSProperties
                }
              >
                <PayloadImage
                  src={look.model.src}
                  alt={look.model.alt}
                  width={look.model.width}
                  height={look.model.height}
                  priority={index === 0}
                  loading={index === 0 ? undefined : "lazy"}
                  sizes="(max-width: 820px) 100vw, 78vw"
                  className={styles.modelImage}
                />
              </div>
            );
          })}

          {variant === "page" ? (
            <div className={styles.intro}>
              <h1 className={styles.title}>{data.title}</h1>
              {data.description ? (
                <p className={styles.description}>{data.description}</p>
              ) : null}
            </div>
          ) : null}

          <span className={styles.ring} ref={ringRef} aria-hidden="true">
            ‹ ›
          </span>
          <div className={styles.lookLabel}>
            <h2 className={styles.lookTitle}>
              <span className={styles.lookVisual} aria-hidden="true">
                <span>Look</span>
                <span className={styles.numberWindow}>
                  <span className={styles.numberStrip} ref={numberStripRef}>
                    {Array.from(
                      { length: data.looks.length + 1 },
                      (_, index) => (
                        <span key={index}>
                          {pad((index % data.looks.length) + 1)}
                        </span>
                      )
                    )}
                  </span>
                </span>
              </span>
              <span className={styles.srOnly}>
                Look {pad(motion.activeIndex + 1)}
              </span>
            </h2>
            {activeLook.caption ? (
              <p className={styles.lookText}>{activeLook.caption}</p>
            ) : null}
            {activeLook.products.length > 0 ? (
              <button
                ref={shopTriggerRef}
                type="button"
                className={styles.shopLink}
                onClick={() => setShopOpen(true)}
              >
                {t("shopThisLook")}
              </button>
            ) : null}
          </div>

          <p className={styles.hint} aria-hidden="true">
            {t("dragHint")}
          </p>
          <div className={styles.controls}>
            <button
              type="button"
              className={styles.controlButton}
              onClick={motion.previous}
              aria-label={t("previousLook")}
            >
              ←
            </button>
            <button
              type="button"
              className={styles.controlButton}
              onClick={motion.next}
              aria-label={t("nextLook")}
            >
              →
            </button>
          </div>
        </div>
        <p id={`${railId}-help`} className={styles.srOnly}>
          {t("instructions")}
        </p>
        <ShopLookPanel
          ref={railRef}
          id={railId}
          items={railProducts}
          countryCode={data.countryCode}
          commerceDisabled={data.commerceState !== "ready"}
        />
      </div>
      <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <ShopLookDrawer
        open={shopOpen}
        title={`Look ${pad(motion.activeIndex + 1)}`}
        items={railProducts.filter(
          (item) => item.lookIndex === motion.activeIndex
        )}
        countryCode={data.countryCode}
        commerceDisabled={data.commerceState !== "ready"}
        onClose={closeShop}
        returnFocusRef={shopTriggerRef}
      />
    </>
  );
};

/**
 * The first server/client render is the static list. After hydration the same
 * data is progressively enhanced into the Runway, so accessible content is
 * never duplicated and a JS failure leaves a complete page behind.
 */
export const RunwayExperience = (props: RunwayExperienceProps) => {
  const [enhanced, setEnhanced] = useState(false);

  useEffect(() => {
    setEnhanced(true);
  }, []);

  return (
    <div
      className={styles.root}
      data-theme={props.data.theme}
      data-variant={props.variant ?? "embedded"}
    >
      {enhanced ? (
        <InteractiveRunway {...props} />
      ) : (
        <RunwayStatic data={props.data} showIntro={props.variant === "page"} />
      )}
    </div>
  );
};

export default RunwayExperience;
