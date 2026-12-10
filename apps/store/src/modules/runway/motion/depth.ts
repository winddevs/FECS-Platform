export type GroundAnchor = {
  /** Top of the visible subject / image height. */
  top: number;
  /** Horizontal midpoint of the supporting shoes / image width. */
  footX: number;
  /** Lowest actual shoe contact / image height. */
  footY: number;
  /** Visible subject width / image width. */
  subjectWidth: number;
  /** Width of the foot band (both shoes) / image width. Optional: older caches omit it. */
  footSpan?: number;
  /** Centre of the foot band minus `footX`, / image width. Optional. */
  footOffset?: number;
};

/** Used for the contact shadow when an anchor was measured before feet were tracked. */
export const DEFAULT_FOOT_SPAN = 0.3;

export type DepthPose = {
  x: number;
  foot: number;
  height: number;
  blur: number;
  alpha: number;
};

export type Pose = {
  x: number;
  foot: number;
  height: number;
  blur: number;
  opacity: number;
};

export type LookPlacement = DepthPose & {
  depth: number;
  visible: boolean;
};

/**
 * Geometry is normalized to the delivered image, not the stage. Keeping the
 * shoe anchor and the shadow on this same coordinate is what prevents the
 * model from appearing to float above the floor.
 */
export const TIGHT_CUTOUT: GroundAnchor = {
  top: 0,
  footX: 0.5,
  footY: 1,
  subjectWidth: 0.8,
};

export const validAnchor = (anchor: GroundAnchor): boolean =>
  [anchor.top, anchor.footX, anchor.footY, anchor.subjectWidth].every(
    Number.isFinite
  ) &&
  anchor.top >= 0 &&
  anchor.footY <= 1 &&
  anchor.footY - anchor.top >= 0.2 &&
  anchor.footX >= 0 &&
  anchor.footX <= 1 &&
  anchor.subjectWidth > 0 &&
  anchor.subjectWidth <= 1 &&
  (anchor.footSpan === undefined ||
    (Number.isFinite(anchor.footSpan) &&
      anchor.footSpan > 0 &&
      anchor.footSpan <= 1)) &&
  (anchor.footOffset === undefined ||
    (Number.isFinite(anchor.footOffset) && Math.abs(anchor.footOffset) <= 1));

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Positive modulo. A zero divisor has no meaningful carousel position. */
export const mod = (value: number, divisor: number): number =>
  divisor <= 0 ? 0 : ((value % divisor) + divisor) % divisor;

/** One/two-look experiences are intentionally finite; three or more may loop. */
export const effectiveLoop = (count: number, loop: boolean): boolean =>
  loop && count >= 3;

export const activeIndex = (
  position: number,
  count: number,
  loop: boolean
): number => {
  if (count <= 0) return 0;
  return effectiveLoop(count, loop)
    ? mod(Math.round(position), count)
    : clamp(Math.round(position), 0, count - 1);
};

export const activeIndexFor = activeIndex;

export const depthOf = (
  index: number,
  position: number,
  count: number,
  loop: boolean
): number =>
  effectiveLoop(count, loop)
    ? mod(index - position + 1, count) - 1
    : index - position;

type Stop = {
  x: number;
  foot: number;
  height: number;
  blur: number;
  alpha: number;
};

/**
 * Hand-tuned perspective from the reference runway. Index 0 is depth -1 (the
 * model that just walked past the camera), index 1 is the foreground model and
 * every following stop is one model further back. `x` is the horizontal centre
 * and `foot` the floor contact as a fraction of the stage, `height` is the
 * head-to-toe height as a fraction of the stage height and `blur` is in px.
 */
const STOPS: readonly Stop[] = [
  { x: 1.2, foot: 1.14, height: 1.18, blur: 0, alpha: 1 },
  { x: 0.744, foot: 0.89, height: 0.832, blur: 0, alpha: 1 },
  { x: 0.496, foot: 0.777, height: 0.574, blur: 1.5, alpha: 1 },
  { x: 0.346, foot: 0.704, height: 0.436, blur: 4, alpha: 1 },
  { x: 0.235, foot: 0.651, height: 0.334, blur: 8, alpha: 0.86 },
  { x: 0.15, foot: 0.616, height: 0.258, blur: 12, alpha: 0.5 },
  { x: 0.085, foot: 0.59, height: 0.19, blur: 17, alpha: 0 },
];

const LAST_STOP = STOPS.length - 1;

const sampleStops = (depth: number): Stop => {
  const k = clamp(depth + 1, 0, LAST_STOP);
  const lower = Math.floor(k);
  const upper = Math.min(LAST_STOP, lower + 1);
  const t = k - lower;
  const from = STOPS[lower] as Stop;
  const to = STOPS[upper] as Stop;
  const mix = (a: number, b: number): number => a + (b - a) * t;
  return {
    x: mix(from.x, to.x),
    foot: mix(from.foot, to.foot),
    height: mix(from.height, to.height),
    blur: mix(from.blur, to.blur),
    alpha: mix(from.alpha, to.alpha),
  };
};

/**
 * Pose of the model at `depth`. A model that is leaving (depth near -1) and a
 * looping model that is about to wrap to the back (depth near count - 1) both
 * fade out, so the seam never shows a model teleporting across the stage.
 */
export const pose = (depth: number, count: number, loop: boolean): Pose => {
  const stop = sampleStops(depth);
  const frontFade = clamp((depth + 1) / 0.6, 0, 1);
  const rearFade = effectiveLoop(count, loop)
    ? clamp((count - 1 - depth) / 0.65, 0, 1)
    : 1;
  return {
    x: stop.x,
    foot: stop.foot,
    height: stop.height,
    blur: stop.blur,
    opacity: stop.alpha * Math.min(frontFade, rearFade),
  };
};

/** The pose of a model in front of an unbounded runway (no seam fades). */
export const depthAt = (depth: number): DepthPose => {
  const stop = sampleStops(depth);
  return {
    x: stop.x,
    foot: stop.foot,
    height: stop.height,
    blur: stop.blur,
    alpha: stop.alpha,
  };
};

export const getLookPlacement = (
  position: number,
  index: number,
  count: number,
  loop: boolean
): LookPlacement => {
  if (count <= 0) {
    return { ...depthAt(0), depth: 0, visible: false, alpha: 0 };
  }
  const depth = depthOf(index, position, count, loop);
  const current = pose(depth, count, loop);
  return {
    x: current.x,
    foot: current.foot,
    height: current.height,
    blur: current.blur,
    alpha: current.opacity,
    depth,
    visible: current.opacity > 0.001,
  };
};

/**
 * Fractional look number for the rolling counter: 0 is the first look and
 * `count` wraps back to it. A finite runway clamps instead of wrapping.
 */
export const lookShift = (
  position: number,
  count: number,
  loop: boolean
): number => {
  if (count <= 0) return 0;
  return effectiveLoop(count, loop)
    ? mod(position, count)
    : clamp(position, 0, count - 1);
};

/** Deepest layer the stops can still show (the last stop fades to nothing). */
export const MAX_LAYER_DEPTH = 5;

/**
 * Bounded layer set. The reference stops end at depth 5, so seven layers cover
 * everything that can be visible. `maxDepth` limits how far back to look: the
 * first paint only needs the nearest models, the rest can follow once the page
 * has loaded. The active look is always included once.
 */
export const visibleIndices = (
  active: number,
  count: number,
  loop: boolean,
  maxDepth: number = MAX_LAYER_DEPTH
): number[] => {
  if (count <= 0) return [];
  const depth = clamp(Math.floor(maxDepth), 0, MAX_LAYER_DEPTH);
  return [
    ...new Set(
      Array.from({ length: depth + 2 }, (_, step) => active + step - 1)
        .filter(
          (index) => effectiveLoop(count, loop) || (index >= 0 && index < count)
        )
        .map((index) => mod(index, count))
    ),
  ];
};

/** Frame-rate independent exponential smoothing with a 50ms simulation cap. */
export const smoothPosition = (
  position: number,
  target: number,
  deltaMs: number
): number => {
  if (deltaMs <= 0) {
    return position;
  }
  const dt = Math.min(deltaMs, 50);
  const next = position + (target - position) * (1 - Math.exp(-dt * 0.0072));
  return Math.abs(target - next) < 0.001 ? target : next;
};
