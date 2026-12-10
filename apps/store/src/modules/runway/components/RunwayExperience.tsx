"use client";

import { useTranslations } from "next-intl";
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayDTO, RunwayLook } from "../contracts";
import { useGroundAnchor } from "../media/ground-anchor";
import {
  DEFAULT_FOOT_SPAN,
  effectiveLoop,
  getLookPlacement,
  lookShift,
  visibleIndices,
} from "../motion/depth";
import { useRunwayMotion } from "../motion/useRunwayMotion";
import {
  buildRailLayout,
  isRailCardVisible,
  padNumber,
  railOffset,
  railTop,
  railWindow,
} from "../rail-strip";
import { RunwayStatic } from "./RunwayStatic";
import { ShopLookDrawer } from "./ShopLookDrawer";
import { ShopLookPanel } from "./ShopLookPanel";

import styles from "../runway.module.css";

type RunwayExperienceProps = {
  data: RunwayDTO;
  /**
   * `page` fills the viewport under the site header and owns the page `h1`.
   * `embedded` sits inside a Pages block that already renders its own heading.
   */
  variant?: "page" | "embedded";
};

const MOBILE_QUERY = "(max-width: 820px)";
const MODEL_SIZES = "(max-width: 820px) 60vw, 520px";
/** Desktop rail shows three equal cards, like the reference. */
const RAIL_SLOTS_DESKTOP = 3;
/** Must match `--runway-card-w` in runway.module.css (mobile card width). */
const RAIL_CARD_PX_MOBILE = 160;
/** 820px rail / 160px card, rounded up: the most cards a rail can show. */
const RAIL_MAX_SLOTS = 6;
const INTERACTIVE_SELECTOR = "button, a, input, select, textarea";
/** The first paint only needs the nearest models; the rest follow after load. */
const FIRST_PAINT_DEPTH = 2;
const SETTLE_DELAY_MS = 400;

type ModelLayerProps = {
  look: RunwayLook;
  index: number;
  active: boolean;
  position: number;
  count: number;
  loop: boolean;
  eager: boolean;
  /** Page already settled when this layer mounted: fade it in, no pop. */
  lateMount: boolean;
};

/**
 * The image's shoe anchor and both shadows all resolve to the model wrapper's
 * origin. The wrapper is translated to the floor coordinate and scaled by the
 * perspective pose, so no shadow can drift away from the actual shoe pixels.
 */
const ModelLayer = ({
  look,
  index,
  active,
  position,
  count,
  loop,
  eager,
  lateMount,
}: ModelLayerProps) => {
  const anchor = useGroundAnchor(look.model);
  // Captured once: only layers that mount after the page settled fade in.
  const [late] = useState(lateMount);
  const placement = getLookPlacement(position, index, count, loop);
  const footSpan = anchor.footY - anchor.top;
  const imageRatio = look.model.width / look.model.height;
  const imageFactor = 1 / footSpan;
  // Foot band measurements are fractions of the image width. Convert to
  // fractions of the stage height so the shadow scales with the model.
  const shadowSpan =
    (anchor.footSpan ?? DEFAULT_FOOT_SPAN) * imageFactor * imageRatio;
  const shadowShift = (anchor.footOffset ?? 0) * imageFactor * imageRatio;
  const style = {
    "--anchor-x": `${-anchor.footX * 100}%`,
    "--anchor-y": `${-anchor.footY * 100}%`,
    "--image-factor": imageFactor,
    "--image-ratio": imageRatio,
    "--foot-span": shadowSpan,
    "--foot-shift": shadowShift,
    "--initial-x": `${placement.x * 100}%`,
    "--initial-y": `${placement.foot * 100}%`,
    "--initial-scale": placement.height,
    "--depth-blur": `${placement.blur / placement.height}px`,
    opacity: placement.alpha,
    visibility: placement.visible ? "visible" : "hidden",
    zIndex: 30 - Math.round(placement.depth * 10),
  } as CSSProperties;

  return (
    <div
      data-look-index={index}
      className={late ? `${styles.model} ${styles.modelLate}` : styles.model}
      style={style}
      aria-hidden={!active}
    >
      <div className={styles.castShadow} aria-hidden="true" />
      <PayloadImage
        src={look.model.src}
        alt={active ? look.model.alt : ""}
        width={look.model.width}
        height={look.model.height}
        priority={eager}
        loading={eager ? undefined : "lazy"}
        sizes={MODEL_SIZES}
        className={styles.portrait}
      />
    </div>
  );
};

const InteractiveRunway = ({
  data,
  variant = "embedded",
}: RunwayExperienceProps) => {
  const railId = useId();
  const t = useTranslations("lookbook");
  const stageRef = useRef<HTMLDivElement>(null);
  const railListRef = useRef<HTMLDivElement>(null);
  const numbersRef = useRef<HTMLSpanElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const shopRef = useRef<HTMLButtonElement>(null);
  const [mobile, setMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // False until the page has loaded, so the model image (the LCP element) and
  // the nearest layers get the network and the main thread first.
  const [settled, setSettled] = useState(false);

  const count = data.looks.length;
  const loop = effectiveLoop(count, data.loop);
  const rail = useMemo(() => buildRailLayout(data.looks), [data.looks]);
  const railTotal = rail.entries.length;

  useEffect(() => {
    const narrow = window.matchMedia(MOBILE_QUERY);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateNarrow = () => setMobile(narrow.matches);
    const updateReduced = () => setReducedMotion(reduced.matches);
    updateNarrow();
    updateReduced();
    narrow.addEventListener("change", updateNarrow);
    reduced.addEventListener("change", updateReduced);
    return () => {
      narrow.removeEventListener("change", updateNarrow);
      reduced.removeEventListener("change", updateReduced);
    };
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      timer = setTimeout(() => setSettled(true), SETTLE_DELAY_MS);
    };
    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
    }
    return () => {
      window.removeEventListener("load", start);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, []);

  const renderRail = useCallback(
    (position: number) => {
      const list = railListRef.current;
      if (!list || railTotal === 0) return;
      const slots = mobile
        ? Math.min(RAIL_MAX_SLOTS, list.clientWidth / RAIL_CARD_PX_MOBILE)
        : RAIL_SLOTS_DESKTOP;
      const top = railTop(position, rail.starts, railTotal, loop);

      for (const card of list.querySelectorAll<HTMLElement>(
        "[data-card-index]"
      )) {
        const offset = railOffset(
          Number(card.dataset.cardIndex),
          top,
          railTotal,
          loop
        );
        const visible = isRailCardVisible(offset, slots);
        card.style.setProperty("--offset", String(offset));
        // Cards outside the rail must not be reachable by Tab or a screen reader.
        if (card.inert === visible) {
          card.inert = !visible;
          if (visible) card.removeAttribute("aria-hidden");
          else card.setAttribute("aria-hidden", "true");
        }
      }
    },
    [loop, mobile, rail.starts, railTotal]
  );

  const renderFrame = useCallback(
    (position: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      if (stage.style.getPropertyValue("--stage-h") !== `${height}px`) {
        stage.style.setProperty("--stage-h", `${height}px`);
      }

      const nodes = stage.querySelectorAll<HTMLElement>("[data-look-index]");
      for (const node of nodes) {
        const index = Number(node.dataset.lookIndex);
        const placement = getLookPlacement(position, index, count, loop);
        node.style.transform = `translate3d(${placement.x * width}px, ${
          placement.foot * height
        }px, 0) scale(${placement.height})`;
        node.style.opacity = String(placement.alpha);
        node.style.visibility = placement.visible ? "visible" : "hidden";
        node.style.zIndex = String(30 - Math.round(placement.depth * 10));
        node.style.setProperty(
          "--depth-blur",
          `${placement.blur / Math.max(0.001, placement.height)}px`
        );
      }

      numbersRef.current?.style.setProperty(
        "--shift",
        String(lookShift(position, count, loop))
      );
      renderRail(position);
    },
    [count, loop, renderRail]
  );

  const motion = useRunwayMotion({
    count,
    loop: data.loop,
    reducedMotion,
    stageRef,
    wheelMode: variant === "page" ? "page" : "horizontal",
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
          total: count,
          title: activeLook.title,
        })
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [activeLook, count, motion.activeIndex, motion.isSettling, t]);

  const indexes = useMemo(
    () =>
      visibleIndices(
        motion.activeIndex,
        count,
        loop,
        settled ? undefined : FIRST_PAINT_DEPTH
      ),
    [motion.activeIndex, count, loop, settled]
  );

  const railEntries = useMemo(
    () =>
      railWindow(
        motion.activeIndex,
        rail.starts,
        railTotal,
        loop,
        RAIL_MAX_SLOTS
      ).flatMap((index) => rail.entries[index] ?? []),
    [loop, motion.activeIndex, rail.entries, rail.starts, railTotal]
  );

  // Position stage, rail and counter before the browser paints, so a freshly
  // mounted card or a resized stage never shows an unplaced frame.
  useLayoutEffect(() => {
    renderFrame(motion.getPosition());
  }, [motion.getPosition, railEntries, renderFrame]);

  // The rail drives the runway like the stage does; the page keeps its scroll.
  const railWheel = motion.railWheel;
  useEffect(() => {
    const list = railListRef.current;
    if (variant !== "page" || !list) return;
    list.addEventListener("wheel", railWheel, { passive: false });
    return () => list.removeEventListener("wheel", railWheel);
  }, [railWheel, variant]);

  const { onPointerMove } = motion.handlers;
  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      onPointerMove(event);
      if (event.pointerType !== "mouse") return;
      const ring = ringRef.current;
      if (!ring) return;
      const stage = event.currentTarget;
      const box = stage.getBoundingClientRect();
      ring.style.transform = `translate(${event.clientX - box.left}px, ${
        event.clientY - box.top
      }px)`;
      const overControl = (event.target as HTMLElement).closest(
        INTERACTIVE_SELECTOR
      );
      stage.dataset.cursor = overControl ? "native" : "ring";
    },
    [onPointerMove]
  );
  const handlePointerLeave = useCallback((event: PointerEvent<HTMLElement>) => {
    delete event.currentTarget.dataset.cursor;
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  if (!activeLook) {
    return <RunwayStatic data={data} showIntro={variant === "page"} />;
  }

  const lookNumber = padNumber(motion.activeIndex + 1);
  const lookLabel = `Look ${lookNumber}`;
  const IntroTitle = variant === "page" ? "h1" : "p";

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
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <div className={styles.floor} aria-hidden="true" />
          <div className={styles.models}>
            {indexes.map((index) => {
              const look = data.looks[index];
              if (!look) return null;
              return (
                <ModelLayer
                  key={look.key}
                  look={look}
                  index={index}
                  active={index === motion.activeIndex}
                  position={motion.position}
                  count={count}
                  loop={data.loop}
                  eager={index === motion.activeIndex}
                  lateMount={settled}
                />
              );
            })}
          </div>

          <div className={styles.intro}>
            <IntroTitle className={styles.introTitle}>{data.title}</IntroTitle>
            {data.description ? (
              <p className={styles.introText}>{data.description}</p>
            ) : null}
          </div>

          <div className={styles.lookLabel}>
            <h2 className={styles.lookHeading}>
              <span aria-hidden="true">Look</span>
              <span className={styles.numberWindow} aria-hidden="true">
                <span ref={numbersRef} className={styles.numberStrip}>
                  {Array.from({ length: count + 1 }, (_, index) => (
                    <span key={`${data.slug}:n${index}`}>
                      {padNumber((index % count) + 1)}
                    </span>
                  ))}
                </span>
              </span>
              <span className={styles.srOnly}>{lookLabel}</span>
            </h2>
            <button
              ref={shopRef}
              type="button"
              className={styles.shop}
              onClick={() => setDrawerOpen(true)}
              aria-haspopup="dialog"
            >
              {t("shopThisLook")}
            </button>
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
              disabled={count < 2 || (!loop && motion.activeIndex === 0)}
            >
              ←
            </button>
            <button
              type="button"
              className={styles.controlButton}
              onClick={motion.next}
              aria-label={t("nextLook")}
              disabled={
                count < 2 || (!loop && motion.activeIndex === count - 1)
              }
            >
              →
            </button>
          </div>
          <div ref={ringRef} className={styles.ring} aria-hidden="true">
            ‹ ›
          </div>
        </div>
        <p id={`${railId}-help`} className={styles.srOnly}>
          {t("instructions")}
        </p>
        <ShopLookPanel
          id={railId}
          entries={railEntries}
          label={`${t("shopThisLook")} — ${lookLabel}`}
          countryCode={data.countryCode}
          commerceDisabled={data.commerceState !== "ready"}
          listRef={railListRef}
          preload={settled}
        />
      </div>
      <ShopLookDrawer
        open={drawerOpen}
        theme={data.theme}
        title={`${t("shopThisLook")} — ${lookLabel}`}
        lookLabel={lookLabel}
        products={activeLook.products}
        countryCode={data.countryCode}
        commerceDisabled={data.commerceState !== "ready"}
        onClose={closeDrawer}
        returnFocusRef={shopRef}
      />
      <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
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
