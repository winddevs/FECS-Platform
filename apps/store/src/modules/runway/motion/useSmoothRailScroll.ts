"use client";

import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

import { clamp } from "./depth";

const MAX_WHEEL_DELTA = 180;
const SMOOTHING = 0.0072;

/**
 * Wheel scrolling for the shopping rail uses the same frame-rate-independent
 * smoothing as the runway. At either edge the event is returned to the page so
 * the user never gets trapped inside the rail.
 */
export const useSmoothRailScroll = (
  ref: RefObject<HTMLElement | null>,
  resetKey: string | number,
  onEdgeWheel?: (event: WheelEvent) => void
) => {
  const targetRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    lastFrameRef.current = 0;
    targetRef.current = 0;
    element.scrollTop = 0;
  }, [ref, resetKey]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const stop = () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      lastFrameRef.current = 0;
    };

    const tick = (time: number) => {
      frameRef.current = null;
      const max = Math.max(0, element.scrollHeight - element.clientHeight);
      const target = clamp(targetRef.current, 0, max);
      targetRef.current = target;
      const delta = lastFrameRef.current
        ? Math.min(50, time - lastFrameRef.current)
        : 16;
      lastFrameRef.current = time;
      const next =
        element.scrollTop +
        (target - element.scrollTop) * (1 - Math.exp(-delta * SMOOTHING));

      if (Math.abs(target - next) < 0.5) {
        element.scrollTop = target;
        lastFrameRef.current = 0;
        return;
      }
      element.scrollTop = next;
      frameRef.current = requestAnimationFrame(tick);
    };

    const start = () => {
      if (frameRef.current !== null) return;
      lastFrameRef.current = 0;
      frameRef.current = requestAnimationFrame(tick);
    };

    const onWheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.deltaY === 0 ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        !window.matchMedia("(min-width: 821px)").matches
      ) {
        return;
      }

      const max = Math.max(0, element.scrollHeight - element.clientHeight);
      if (max <= 1) {
        onEdgeWheel?.(event);
        return;
      }
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? element.clientHeight
            : 1;
      const delta = clamp(
        event.deltaY * unit,
        -MAX_WHEEL_DELTA,
        MAX_WHEEL_DELTA
      );
      const currentTarget = clamp(targetRef.current, 0, max);
      const nextTarget = clamp(currentTarget + delta, 0, max);
      const leavingAtTop = currentTarget <= 0 && delta < 0;
      const leavingAtBottom = currentTarget >= max - 1 && delta > 0;
      if (leavingAtTop || leavingAtBottom) {
        stop();
        onEdgeWheel?.(event);
        return;
      }

      event.preventDefault();
      targetRef.current = nextTarget;
      start();
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      stop();
      element.removeEventListener("wheel", onWheel);
    };
  }, [onEdgeWheel, ref]);
};
