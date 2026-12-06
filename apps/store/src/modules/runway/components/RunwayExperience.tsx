"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayDTO } from "../contracts";
import { effectiveLoop, getLookPlacement } from "../motion/depth";
import { useRunwayMotion } from "../motion/useRunwayMotion";
import { RunwayStatic } from "./RunwayStatic";
import { ShopLookPanel } from "./ShopLookPanel";

import styles from "../runway.module.css";

type RunwayExperienceProps = {
  data: RunwayDTO;
  showHeader?: boolean;
};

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

const InteractiveRunway = ({ data, showHeader }: RunwayExperienceProps) => {
  const t = useTranslations("lookbook");
  const stageRef = useRef<HTMLDivElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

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
    },
    [data.looks.length, data.loop]
  );

  const motion = useRunwayMotion({
    count: data.looks.length,
    loop: data.loop,
    reducedMotion,
    stageRef,
    onFrame: renderFrame,
  });

  const activeLook = data.looks[motion.activeIndex] ?? data.looks[0];
  const indexes = useMemo(
    () => renderedIndexes(motion.activeIndex, data.looks.length, data.loop),
    [motion.activeIndex, data.looks.length, data.loop]
  );

  if (!activeLook) {
    return <RunwayStatic data={data} />;
  }

  return (
    <>
      {showHeader ? (
        <header className={styles.header}>
          <div>
            <p className={styles.eyebrow}>{t("lookbook")}</p>
            <h1 className={styles.title}>{data.title}</h1>
            {data.description ? (
              <p className={styles.description}>{data.description}</p>
            ) : null}
          </div>
          <div className={styles.counter} aria-live="polite">
            <span>
              {String(motion.activeIndex + 1).padStart(2, "0")} /{" "}
              {String(data.looks.length).padStart(2, "0")}
            </span>
          </div>
        </header>
      ) : null}

      <div className={styles.experience}>
        <div className={styles.stageColumn}>
          <div
            ref={stageRef}
            className={styles.stage}
            role="region"
            aria-roledescription={t("carousel")}
            aria-label={t("runwayLabel", { title: data.title })}
            aria-describedby="runway-instructions"
            tabIndex={0}
            data-active-look={activeLook.key}
            {...motion.handlers}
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
            <div className={styles.lookCaption}>
              <h2 className={styles.lookTitle}>{activeLook.title}</h2>
              {activeLook.caption ? (
                <p className={styles.lookText}>{activeLook.caption}</p>
              ) : null}
            </div>
          </div>
          <p id="runway-instructions" className={styles.srOnly}>
            {t("instructions")}
          </p>
          <div className={styles.stageControls}>
            <p className={styles.hint}>{t("dragHint")}</p>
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
        </div>

        <ShopLookPanel
          key={activeLook.key}
          products={activeLook.products}
          countryCode={data.countryCode}
          commerceDisabled={data.commerceState !== "ready"}
        />
      </div>
      <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {activeLook.title}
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
    <div className={styles.root} data-theme={props.data.theme}>
      {enhanced ? (
        <InteractiveRunway {...props} />
      ) : (
        <RunwayStatic data={props.data} />
      )}
    </div>
  );
};

export default RunwayExperience;
