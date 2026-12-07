"use client";

import { useTranslations } from "next-intl";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayDTO, RunwayLook } from "../contracts";
import { useGroundAnchor } from "../media/ground-anchor";
import {
  type GroundAnchor,
  effectiveLoop,
  getLookPlacement,
  visibleIndices,
} from "../motion/depth";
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

const MOBILE_QUERY = "(max-width: 820px)";
const MODEL_SIZES = "(max-width: 820px) 50vw, 430px";

const pad = (value: number): string => String(value).padStart(2, "0");

const contactRatioFor = (
  model: RunwayLook["model"],
  anchor: GroundAnchor
): number =>
  Math.min(
    0.32,
    (model.width / model.height) *
      anchor.subjectWidth *
      0.65 *
      (1 / (anchor.footY - anchor.top))
  );

type ModelLayerProps = {
  look: RunwayLook;
  index: number;
  active: boolean;
  position: number;
  count: number;
  loop: boolean;
  mobile: boolean;
  eager: boolean;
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
  mobile,
  eager,
}: ModelLayerProps) => {
  const anchor = useGroundAnchor(look.model);
  const placement = getLookPlacement(position, index, count, loop, mobile);
  const footSpan = anchor.footY - anchor.top;
  const contactRatio = contactRatioFor(look.model, anchor);
  const style = {
    "--anchor-x": `${-anchor.footX * 100}%`,
    "--anchor-y": `${-anchor.footY * 100}%`,
    "--image-factor": 1 / footSpan,
    "--image-ratio": look.model.width / look.model.height,
    "--contact-ratio": contactRatio,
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
      className={styles.model}
      style={style}
      aria-hidden={!active}
    >
      <div className={styles.castShadow} aria-hidden="true" />
      <div className={styles.contactShadow} aria-hidden="true" />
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
  const shopTriggerRef = useRef<HTMLButtonElement>(null);
  const [mobile, setMobile] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const closeShop = useCallback(() => setShopOpen(false), []);

  const railProducts = useMemo<RailProduct[]>(() => {
    let railIndex = 0;
    return data.looks.flatMap((look, lookIndex) =>
      look.products.map((product, productIndex) => ({
        key: `${look.key}:${product.id}:${productIndex}`,
        lookIndex,
        railIndex: railIndex++,
        product,
      }))
    );
  }, [data.looks]);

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
      nodes.forEach((node) => {
        const index = Number(node.dataset.lookIndex);
        const placement = getLookPlacement(
          position,
          index,
          data.looks.length,
          data.loop,
          mobile
        );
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
      });
    },
    [data.looks.length, data.loop, mobile]
  );

  const motion = useRunwayMotion({
    count: data.looks.length,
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
          total: data.looks.length,
          title: activeLook.title,
        })
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [activeLook, data.looks.length, motion.activeIndex, motion.isSettling, t]);

  useEffect(() => {
    renderFrame(motion.position);
  }, [mobile, motion.position, renderFrame]);

  const indexes = useMemo(
    () =>
      visibleIndices(motion.activeIndex, data.looks.length, data.loop, mobile),
    [motion.activeIndex, data.looks.length, data.loop, mobile]
  );

  const activeRailProducts = useMemo(
    () => railProducts.filter((item) => item.lookIndex === motion.activeIndex),
    [motion.activeIndex, railProducts]
  );

  if (!activeLook) {
    return <RunwayStatic data={data} showIntro={variant === "page"} />;
  }

  const loop = effectiveLoop(data.looks.length, data.loop);
  const lookNumber = pad(motion.activeIndex + 1);
  const lookCount = pad(data.looks.length);
  const generatedLookTitle = `look ${lookNumber}`;
  const hasDistinctLookTitle =
    activeLook.title.trim().toLowerCase() !== generatedLookTitle;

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
                  count={data.looks.length}
                  loop={data.loop}
                  mobile={mobile}
                  eager={index === motion.activeIndex}
                />
              );
            })}
          </div>

          <div className={styles.editorial} data-editorial>
            {variant === "page" ? (
              <h1 className={styles.eyebrow}>
                {data.title}
                <span aria-hidden="true"> · RUNWAY</span>
              </h1>
            ) : (
              <p className={styles.eyebrow}>{data.title} · RUNWAY</p>
            )}
            <h2 className={styles.lookHeading}>Look {lookNumber}</h2>
            {hasDistinctLookTitle ? (
              <p className={styles.lookName}>{activeLook.title}</p>
            ) : null}
            {activeLook.caption ? (
              <p className={styles.caption}>{activeLook.caption}</p>
            ) : null}
            {activeLook.products.length > 0 ? (
              <button
                ref={shopTriggerRef}
                type="button"
                className={styles.primary}
                onClick={() => setShopOpen(true)}
              >
                {t("shopThisLook")}
                <span aria-hidden="true">→</span>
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
              disabled={
                data.looks.length < 2 || (!loop && motion.activeIndex === 0)
              }
            >
              ←
            </button>
            <span className={styles.counter} aria-hidden="true">
              {lookNumber} / {lookCount}
            </span>
            <button
              type="button"
              className={styles.controlButton}
              onClick={motion.next}
              aria-label={t("nextLook")}
              disabled={
                data.looks.length < 2 ||
                (!loop && motion.activeIndex === data.looks.length - 1)
              }
            >
              →
            </button>
          </div>
        </div>
        <p id={`${railId}-help`} className={styles.srOnly}>
          {t("instructions")}
        </p>
        <ShopLookPanel
          key={activeLook.key}
          id={railId}
          items={activeRailProducts}
          lookLabel={`Look ${lookNumber}`}
          lookPosition={`${lookNumber} / ${lookCount}`}
          countryCode={data.countryCode}
          commerceDisabled={data.commerceState !== "ready"}
        />
      </div>
      <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <ShopLookDrawer
        open={shopOpen}
        title={`Look ${lookNumber}`}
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
