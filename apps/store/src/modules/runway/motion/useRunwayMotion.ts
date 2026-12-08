"use client";

import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { RunwayController } from "./controller";
import { clamp, mod } from "./depth";

type MotionOptions = {
  count: number;
  loop: boolean;
  reducedMotion: boolean;
  stageRef: RefObject<HTMLElement | null>;
  /** `page` keeps the vertical-wheel runway; `horizontal` leaves page scroll alone. */
  wheelMode?: "page" | "horizontal";
  onFrame: (position: number) => void;
};

type Gesture = {
  pointerId: number;
  startX: number;
  startY: number;
  startTarget: number;
  distance: number;
};

const INTERACTIVE_SELECTOR =
  "button, a, input, select, textarea, [role='button']";

export const useRunwayMotion = ({
  count,
  loop,
  reducedMotion,
  stageRef,
  wheelMode = "page",
  onFrame,
}: MotionOptions) => {
  const controllerRef = useRef<RunwayController>(
    new RunwayController({ count, loop })
  );
  const frameRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const activeIndexRef = useRef(0);
  const onFrameRef = useRef(onFrame);
  const reducedMotionRef = useRef(reducedMotion);
  const wheelModeRef = useRef(wheelMode);
  const visibleRef = useRef(true);
  const gestureRef = useRef<Gesture | null>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef<() => void>(() => undefined);
  const tickRef = useRef<(time: number) => void>(() => undefined);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSettling, setIsSettling] = useState(false);

  onFrameRef.current = onFrame;
  reducedMotionRef.current = reducedMotion;
  wheelModeRef.current = wheelMode;

  const publishFrame = useCallback(() => {
    const controller = controllerRef.current;
    onFrameRef.current(controller.position);
    const nextActive = controller.activeIndex();
    if (nextActive !== activeIndexRef.current) {
      activeIndexRef.current = nextActive;
      setActiveIndex(nextActive);
    }
  }, []);

  const finishImmediately = useCallback(() => {
    const controller = controllerRef.current;
    controller.position = controller.target;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    lastFrameTimeRef.current = null;
    publishFrame();
    setIsSettling(false);
  }, [publishFrame]);

  const tick = useCallback(
    (time: number) => {
      frameRef.current = null;
      if (
        typeof document !== "undefined" &&
        (document.hidden || !visibleRef.current)
      ) {
        lastFrameTimeRef.current = null;
        return;
      }

      const previousTime = lastFrameTimeRef.current;
      lastFrameTimeRef.current = time;
      const delta = previousTime === null ? 16 : time - previousTime;
      const settled = controllerRef.current.step(delta);
      publishFrame();

      if (settled) {
        lastFrameTimeRef.current = null;
        setIsSettling(false);
        return;
      }
      frameRef.current = requestAnimationFrame(tickRef.current);
    },
    [publishFrame]
  );
  tickRef.current = tick;

  const start = useCallback(() => {
    if (reducedMotionRef.current) {
      finishImmediately();
      return;
    }
    if (frameRef.current === null) {
      lastFrameTimeRef.current = null;
      setIsSettling(true);
      frameRef.current = requestAnimationFrame(tickRef.current);
    }
  }, [finishImmediately]);
  startRef.current = start;

  const setTarget = useCallback(
    (target: number, settle = false) => {
      const controller = controllerRef.current;
      controller.setTarget(target);
      if (settle) {
        controller.setTarget(Math.round(controller.target));
      }
      start();
    },
    [start]
  );

  const next = useCallback(() => {
    controllerRef.current.next();
    start();
  }, [start]);

  const previous = useCallback(() => {
    controllerRef.current.previous();
    start();
  }, [start]);

  const jumpTo = useCallback(
    (index: number) => {
      controllerRef.current.jumpTo(index, reducedMotionRef.current);
      start();
    },
    [start]
  );

  useEffect(() => {
    const controller = controllerRef.current;
    controller.count = Math.max(0, count);
    controller.loop = loop;
    if (count === 0) {
      controller.position = 0;
      controller.target = 0;
      activeIndexRef.current = 0;
      setActiveIndex(0);
    } else if (controller.activeIndex() !== activeIndexRef.current) {
      activeIndexRef.current = controller.activeIndex();
      setActiveIndex(activeIndexRef.current);
    }
    publishFrame();
  }, [count, loop, publishFrame]);

  useEffect(() => {
    if (reducedMotion) finishImmediately();
  }, [reducedMotion, finishImmediately]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visibleRef.current = entry?.isIntersecting ?? true;
        if (visibleRef.current) startRef.current();
      },
      { threshold: 0.01 }
    );
    observer.observe(stage);

    const onVisibility = () => {
      if (!document.hidden) startRef.current();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            onFrameRef.current(controllerRef.current.position);
          });
    resizeObserver?.observe(stage);

    return () => {
      observer.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stageRef]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
      if (wheelTimerRef.current !== null) {
        clearTimeout(wheelTimerRef.current);
      }
      gestureRef.current = null;
    },
    []
  );

  const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTarget: controllerRef.current.target,
      distance: 0,
    };
  }, []);

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      const dx = event.clientX - gesture.startX;
      gesture.distance = Math.max(
        gesture.distance,
        Math.abs(dx),
        Math.abs(event.clientY - gesture.startY)
      );
      event.preventDefault();
      const width = event.currentTarget.clientWidth || 1;
      const dragStep = Math.max(150, width * 0.2);
      // Match the prototype: dragging right advances to the next look.
      setTarget(gesture.startTarget + dx / dragStep);
    },
    [setTarget]
  );

  const endPointer = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const controller = controllerRef.current;
      const current = Math.round(controller.target);

      if (event.type === "pointerup" && gesture.distance < 6 && count > 0) {
        // A click on any visible model jumps forward to that model, matching
        // the prototype's clickable runway.
        const hit = document
          .elementsFromPoint(event.clientX, event.clientY)
          .map((element) => element.closest<HTMLElement>("[data-look-index]"))
          .find(Boolean);
        const index = hit ? Number(hit.dataset.lookIndex) : Number.NaN;
        if (Number.isInteger(index) && index >= 0 && index < count) {
          const delta = mod(index - mod(current, count), count);
          setTarget(current + delta);
        } else {
          setTarget(current);
        }
      } else {
        setTarget(current);
      }

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      gestureRef.current = null;
    },
    [count, setTarget]
  );

  const handleWheel = useCallback(
    (event: WheelEvent, source: "stage" | "rail") => {
      if (event.ctrlKey) return;
      const horizontal =
        wheelModeRef.current === "horizontal" &&
        source === "stage" &&
        Math.abs(event.deltaX) >= Math.max(22, Math.abs(event.deltaY)) &&
        document.activeElement === event.currentTarget;
      if (wheelModeRef.current === "horizontal" && !horizontal) return;
      if (event.deltaX === 0 && event.deltaY === 0) return;

      event.preventDefault();
      const deltaValue = horizontal
        ? event.deltaX
        : event.deltaY + event.deltaX;
      const delta = clamp(deltaValue, -120, 120) / 420;
      setTarget(controllerRef.current.target + delta);
      if (wheelTimerRef.current !== null) {
        clearTimeout(wheelTimerRef.current);
      }
      wheelTimerRef.current = setTimeout(() => {
        wheelTimerRef.current = null;
        const controller = controllerRef.current;
        controller.setTarget(Math.round(controller.target));
        startRef.current();
      }, 150);
    },
    [setTarget]
  );

  const handleStageWheel = useCallback(
    (event: WheelEvent) => handleWheel(event, "stage"),
    [handleWheel]
  );
  const handleRailWheel = useCallback(
    (event: WheelEvent) => handleWheel(event, "rail"),
    [handleWheel]
  );

  useEffect(() => {
    const stage = stageRef.current;
    stage?.addEventListener("wheel", handleStageWheel, { passive: false });
    return () => {
      stage?.removeEventListener("wheel", handleStageWheel);
    };
  }, [handleStageWheel, stageRef]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        previous();
      } else if (event.key === "Home" && count > 0) {
        event.preventDefault();
        jumpTo(0);
      } else if (event.key === "End" && count > 0) {
        event.preventDefault();
        jumpTo(count - 1);
      }
    },
    [count, jumpTo, next, previous]
  );

  const getPosition = useCallback(() => controllerRef.current.position, []);

  return {
    activeIndex,
    position: controllerRef.current.position,
    getPosition,
    isSettling,
    next,
    previous,
    jumpTo,
    setTarget,
    finishImmediately,
    railWheel: handleRailWheel,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
      onLostPointerCapture: endPointer,
      onKeyDown,
    },
  };
};
