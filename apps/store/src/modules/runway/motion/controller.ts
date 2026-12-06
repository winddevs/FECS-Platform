import {
  activeIndexFor,
  clamp,
  effectiveLoop,
  mod,
  smoothPosition,
} from "./depth";

export type RunwayControllerOptions = {
  count: number;
  loop: boolean;
  initialIndex?: number;
};

/** Pure interaction/position state. React owns only scheduling and rendering. */
export class RunwayController {
  count: number;
  loop: boolean;
  position: number;
  target: number;

  constructor({ count, loop, initialIndex = 0 }: RunwayControllerOptions) {
    this.count = Math.max(0, Math.floor(count));
    this.loop = loop;
    this.position = this.count > 0 ? clamp(initialIndex, 0, this.count - 1) : 0;
    this.target = this.position;
  }

  private get canLoop(): boolean {
    return effectiveLoop(this.count, this.loop);
  }

  activeIndex(): number {
    return activeIndexFor(this.position, this.count, this.loop);
  }

  setCount(count: number): void {
    this.count = Math.max(0, Math.floor(count));
    if (this.count === 0) {
      this.position = 0;
      this.target = 0;
      return;
    }
    this.position = clamp(this.position, 0, this.count - 1);
    this.target = clamp(this.target, 0, this.count - 1);
  }

  setTarget(value: number): void {
    if (this.count === 0) {
      this.target = 0;
      return;
    }
    this.target = this.canLoop ? value : clamp(value, 0, this.count - 1);
  }

  next(): void {
    if (this.count === 0) return;
    this.setTarget(
      this.canLoop ? this.target + 1 : Math.round(this.target) + 1
    );
  }

  previous(): void {
    if (this.count === 0) return;
    this.setTarget(
      this.canLoop ? this.target - 1 : Math.round(this.target) - 1
    );
  }

  jumpTo(index: number, immediate = false): void {
    if (this.count === 0) {
      this.position = 0;
      this.target = 0;
      return;
    }

    if (!this.canLoop) {
      this.target = clamp(index, 0, this.count - 1);
    } else {
      let delta =
        mod(index - this.target + this.count / 2, this.count) - this.count / 2;
      // At an exact half-turn either direction is equivalent. Prefer forward
      // so a reduced-motion jump keeps a conventional positive position.
      if (delta === -this.count / 2) {
        delta = this.count / 2;
      }
      this.target += delta;
    }

    if (immediate) {
      this.position = this.target;
    }
  }

  /** Advance by one frame. Returns true once the animation has settled. */
  step(deltaMs: number): boolean {
    if (this.count === 0) {
      this.position = 0;
      this.target = 0;
      return true;
    }

    if (Math.abs(this.target - this.position) < 0.001) {
      const active = this.activeIndex();
      this.position = this.canLoop ? active : this.target;
      this.target = this.canLoop ? active : this.target;
      return true;
    }

    this.position = smoothPosition(this.position, this.target, deltaMs);
    if (this.position !== this.target) {
      return false;
    }

    const active = this.activeIndex();
    if (this.canLoop) {
      this.position = active;
      this.target = active;
    }
    return true;
  }
}
