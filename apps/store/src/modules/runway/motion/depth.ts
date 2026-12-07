export type GroundAnchor = {
  /** Top of the visible subject / image height. */
  top: number;
  /** Horizontal midpoint of the supporting shoes / image width. */
  footX: number;
  /** Lowest actual shoe contact / image height. */
  footY: number;
  /** Visible subject width / image width. */
  subjectWidth: number;
};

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
  anchor.subjectWidth <= 1;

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

/**
 * Grounded runway perspective. Every depth shares a horizon/vanishing point:
 * scale = .72^depth, height = foregroundHeight * scale, and the foot follows
 * the same floor slope as the apparent body height. A rear model can therefore
 * never keep a fixed shadow several pixels away from its shoes.
 */
export const pose = (
  depth: number,
  count: number,
  mobile: boolean,
  loop: boolean
): Pose => {
  const horizon = mobile ? 0.41 : 0.405;
  const foregroundHeight = mobile ? 0.72 : 0.79;
  const foregroundFoot = mobile ? 0.89 : 0.9;
  const horizonX = mobile ? 0.17 : 0.32;
  const foregroundX = mobile ? 0.71 : 0.74;
  const scale = Math.pow(0.72, depth);
  const height = foregroundHeight * scale;
  const foot = horizon + (foregroundFoot - horizon) * scale;
  const x = horizonX + (foregroundX - horizonX) * scale;
  const rearEnd = Math.min(
    mobile ? 2.5 : 4.5,
    effectiveLoop(count, loop) ? count - 1 : Number.POSITIVE_INFINITY
  );
  const rearFade = clamp((rearEnd - depth) / 0.65, 0, 1);
  const frontFade = clamp((depth + 1) / 0.6, 0, 1);
  return {
    x,
    foot,
    height,
    blur: Math.min(5, Math.max(0, depth) * 1.15),
    opacity: Math.min(frontFade, rearFade),
  };
};

/** A backward-compatible single-pose view used by the motion controller. */
export const depthAt = (depth: number): DepthPose => {
  const result = pose(depth, 1, false, false);
  return {
    x: result.x,
    foot: result.foot,
    height: result.height,
    blur: result.blur,
    alpha: result.opacity,
  };
};

export const getLookPlacement = (
  position: number,
  index: number,
  count: number,
  loop: boolean,
  mobile = false
): LookPlacement => {
  if (count <= 0) {
    return { ...depthAt(0), depth: 0, visible: false, alpha: 0 };
  }
  const depth = depthOf(index, position, count, loop);
  const current = pose(depth, count, mobile, loop);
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

/** Bounded layer set; the active look is always included exactly once. */
export const visibleIndices = (
  active: number,
  count: number,
  loop: boolean,
  mobile: boolean
): number[] => {
  if (count <= 0) return [];
  const offsets = mobile ? [-1, 0, 1, 2] : [-1, 0, 1, 2, 3];
  return [
    ...new Set(
      offsets
        .map((offset) => active + offset)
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
