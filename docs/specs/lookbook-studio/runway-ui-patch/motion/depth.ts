/** Pure perspective math. Coordinates normalized to the stage, not the viewport. */
export type Pose = {
  x: number;
  foot: number;
  height: number;
  blur: number;
  opacity: number;
};
export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));
export function activeIndex(position: number, count: number, loop: boolean) {
  if (count <= 0) return 0;
  return loop && count >= 3
    ? mod(Math.round(position), count)
    : clamp(Math.round(position), 0, count - 1);
}
export function depthOf(
  index: number,
  position: number,
  count: number,
  loop: boolean
) {
  return loop && count >= 3
    ? mod(index - position + 1, count) - 1
    : index - position;
}
export function pose(
  depth: number,
  count: number,
  mobile: boolean,
  loop: boolean
): Pose {
  // A shared vanishing point: footY = horizon + apparentHeight * floorSlope.
  const horizon = mobile ? 0.41 : 0.405;
  const foregroundHeight = mobile ? 0.72 : 0.79;
  const foregroundFoot = mobile ? 0.89 : 0.9;
  const horizonX = mobile ? 0.17 : 0.34;
  const foregroundX = mobile ? 0.71 : 0.78;
  const scale = Math.pow(0.72, depth);
  const height = foregroundHeight * scale;
  const foot = horizon + (foregroundFoot - horizon) * scale;
  const x = horizonX + (foregroundX - horizonX) * scale;
  const rearEnd = Math.min(
    mobile ? 2.5 : 4.5,
    loop && count >= 3 ? count - 1 : Infinity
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
}
export function visibleIndices(
  active: number,
  count: number,
  loop: boolean,
  mobile: boolean
): number[] {
  const offsets = mobile ? [-1, 0, 1, 2] : [-1, 0, 1, 2, 3, 4];
  return [
    ...new Set(
      offsets
        .map((d) => active + d)
        .filter((i) => (loop && count >= 3) || (i >= 0 && i < count))
        .map((i) => mod(i, count))
    ),
  ];
}
/** Public-safe derived geometry of the protected cutout (not the private original). */
export type GroundAnchor = {
  top: number;
  footX: number;
  footY: number;
  subjectWidth: number;
};
export const TIGHT_CUTOUT: GroundAnchor = {
  top: 0,
  footX: 0.5,
  footY: 1,
  subjectWidth: 0.8,
};
export function validAnchor(a: GroundAnchor) {
  return (
    [a.top, a.footX, a.footY, a.subjectWidth].every(Number.isFinite) &&
    a.top >= 0 &&
    a.footY <= 1 &&
    a.footY - a.top >= 0.2 &&
    a.footX >= 0 &&
    a.footX <= 1 &&
    a.subjectWidth > 0 &&
    a.subjectWidth <= 1
  );
}
