export type DepthPose = {
  x: number;
  foot: number;
  height: number;
  blur: number;
  alpha: number;
};

export type LookPlacement = DepthPose & {
  depth: number;
  visible: boolean;
};

const DEPTH_STOPS: readonly ({ depth: number } & DepthPose)[] = [
  { depth: -1, x: 1.2, foot: 1.14, height: 1.18, blur: 0, alpha: 1 },
  { depth: 0, x: 0.744, foot: 0.89, height: 0.832, blur: 0, alpha: 1 },
  { depth: 1, x: 0.496, foot: 0.777, height: 0.574, blur: 1.5, alpha: 1 },
  { depth: 2, x: 0.346, foot: 0.704, height: 0.436, blur: 4, alpha: 1 },
  { depth: 3, x: 0.235, foot: 0.651, height: 0.334, blur: 8, alpha: 0.86 },
  { depth: 4, x: 0.15, foot: 0.616, height: 0.258, blur: 12, alpha: 0.5 },
  { depth: 5, x: 0.085, foot: 0.59, height: 0.19, blur: 17, alpha: 0 },
];

const ACTIVE_POSE = DEPTH_STOPS[1];
const LAST_POSE = DEPTH_STOPS.at(-1)!;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Positive modulo. A zero divisor has no meaningful carousel position. */
export const mod = (value: number, divisor: number): number =>
  divisor <= 0 ? 0 : ((value % divisor) + divisor) % divisor;

/** One/two-look experiences are intentionally finite; three or more may loop. */
export const effectiveLoop = (count: number, loop: boolean): boolean =>
  loop && count >= 3;

export const activeIndexFor = (
  position: number,
  count: number,
  loop: boolean
): number => {
  if (count <= 0) {
    return 0;
  }
  const rounded = Math.round(position);
  if (!effectiveLoop(count, loop)) {
    return clamp(rounded, 0, count - 1);
  }
  return mod(rounded, count);
};

const interpolate = (from: number, to: number, amount: number): number =>
  from + (to - from) * amount;

/** Resolve the visual depth for any fractional offset from the active look. */
export const depthAt = (depth: number): DepthPose => {
  if (depth < -1) {
    const exitDistance = -depth - 1;
    return {
      x: 1.2 + exitDistance * 0.2,
      foot: 1.14,
      height: 1.18,
      blur: 0,
      alpha: clamp(1 - exitDistance, 0, 1),
    };
  }
  if (depth >= 5) {
    return { ...LAST_POSE };
  }

  const upperIndex = DEPTH_STOPS.findIndex((stop) => stop.depth >= depth);
  const upper = DEPTH_STOPS[upperIndex] ?? LAST_POSE;
  const lower = DEPTH_STOPS[Math.max(0, upperIndex - 1)] ?? ACTIVE_POSE;
  if (upper.depth === lower.depth) {
    const { depth: _depth, ...pose } = upper;
    return pose;
  }
  const amount = (depth - lower.depth) / (upper.depth - lower.depth);
  return {
    x: interpolate(lower.x, upper.x, amount),
    foot: interpolate(lower.foot, upper.foot, amount),
    height: interpolate(lower.height, upper.height, amount),
    blur: interpolate(lower.blur, upper.blur, amount),
    alpha: interpolate(lower.alpha, upper.alpha, amount),
  };
};

/**
 * Place a look relative to the continuous position. For 3–5 looks the wrap
 * seam is faded in a short band because there are fewer depth slots available.
 */
export const getLookPlacement = (
  position: number,
  index: number,
  count: number,
  loop: boolean
): LookPlacement => {
  if (count <= 0) {
    return { ...depthAt(0), depth: 0, visible: false, alpha: 0 };
  }

  const looping = effectiveLoop(count, loop);
  let depth = index - position;
  if (looping && count >= 6) {
    // Reference prototype: active at depth 0, the previous look exits at -1
    // and every following look recedes to the left (1..N-1).
    depth = mod(index - position + 1, count) - 1;
  } else if (looping) {
    // With fewer than six slots there is no invisible depth stop for the
    // wrap seam. Keep the centered layout and fade the seam so no model
    // teleports in front of the viewer.
    depth = mod(depth + count / 2, count) - count / 2;
  }

  const pose = depthAt(depth);
  let alpha = pose.alpha;
  if (looping && count < 6) {
    const seamDistance = count / 2 - Math.abs(depth);
    alpha *= clamp(seamDistance / 0.5, 0, 1);
  }

  return {
    ...pose,
    alpha,
    depth,
    visible: alpha > 0.01 && depth > -2.01 && depth <= 5,
  };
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
