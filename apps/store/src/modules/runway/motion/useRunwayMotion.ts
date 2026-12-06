"use client";

import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  type WheelEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { RunwayController } from "./controller";

type MotionOptions = {
  count: number;
  loop: boolean;
  reducedMotion: boolean;
  stageRef: RefObject<HTMLElement | null>;
  onFrame: (position: number) => void;
};

type Gesture = {
  pointerId: number;
  startX: number;
  startY: number;
  startTarget: number;
  dragging: boolean;
};

const INTERACTIVE_SELECTOR =
  "button, a, input, select, textarea, [role='button']";

export const useRunwayMotion = ({
  count,
  loop,
  reducedMotion,
  stageRef,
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
  const visibleRef = useRef(true);
  const activatedRef = useRef(false);
  const gestureRef = useRef<Gesture | null>(null);
  const startRef = useRef<() => void>(() => undefined);
  const tickRef = useRef<(time: number) => void>(() => undefined);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSettling, setIsSettling] = useState(false);

  onFrameRef.current = onFrame;
  reducedMotionRef.current = reducedMotion;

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

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stageRef]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
      gestureRef.current = null;
    },
    []
  );

  const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) return;
    activatedRef.current = true;
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTarget: controllerRef.current.target,
      dragging: false,
    };
  }, []);

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (!gesture.dragging) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          gesture.dragging = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        } else if (Math.abs(dy) > Math.abs(dx)) {
          gestureRef.current = null;
          return;
        } else {
          return;
        }
      }

      event.preventDefault();
      const width = event.currentTarget.clientWidth || 1;
      const dragStep = Math.max(150, width * 0.2);
      setTarget(gesture.startTarget - dx / dragStep);
    },
    [setTarget]
  );

  const endPointer = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      if (gesture.dragging) {
        setTarget(Math.round(controllerRef.current.target), false);
      }
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      gestureRef.current = null;
    },
    [setTarget]
  );

  const onWheel = useCallback(
    (event: WheelEvent<HTMLElement>) => {
      if (!activatedRef.current) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      setTarget(controllerRef.current.target + event.deltaX / 250);
    },
    [setTarget]
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      activatedRef.current = true;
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

  const onFocus = useCallback(() => {
    activatedRef.current = true;
  }, []);

  const onBlur = useCallback((event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      activatedRef.current = false;
    }
  }, []);

  return {
    activeIndex,
    isSettling,
    next,
    previous,
    jumpTo,
    setTarget,
    finishImmediately,
    activate: onFocus,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
      onLostPointerCapture: endPointer,
      onWheel,
      onKeyDown,
      onFocus,
      onBlur,
    },
  };
};
