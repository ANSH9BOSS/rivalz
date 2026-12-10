import { clamp, MotionSpring1D } from '../motion/MotionQualityMath';
import { globalMotionDirector } from '../motion/GlobalMotionDirector';

export interface MagneticConfig {
  maxPullX?: number;
  maxPullY?: number;
  maxTiltDeg?: number;
  approachRadiusPx?: number;
  omega?: number;
}

const DEFAULT_CONFIG: Required<MagneticConfig> = {
  maxPullX: 5.5,
  maxPullY: 4.0,
  maxTiltDeg: 2.2,
  approachRadiusPx: 26,
  omega: 18,
};

/**
 * MagneticInteractionEngine — Phase 15 Tunable Critically-Damped Magnetic Controller.
 *
 * Provides clamped attraction, subtle perspective tilt, optional inner sheen tracking,
 * and velocity-preserving critically damped release without destabilizing hit-boxes.
 */
export class MagneticElementController {
  private readonly el: HTMLElement;
  private readonly sheenEl: HTMLElement | null;
  private readonly cfg: Required<MagneticConfig>;
  private readonly springX: MotionSpring1D;
  private readonly springY: MotionSpring1D;
  private readonly springRot: MotionSpring1D;
  private unsubTick: (() => void) | null = null;
  private hovered = false;

  constructor(
    el: HTMLElement,
    config: MagneticConfig = {},
    sheenEl: HTMLElement | null = null,
  ) {
    this.el = el;
    this.sheenEl = sheenEl;
    this.cfg = { ...DEFAULT_CONFIG, ...config };
    this.springX = new MotionSpring1D(0, this.cfg.omega);
    this.springY = new MotionSpring1D(0, this.cfg.omega);
    this.springRot = new MotionSpring1D(0, this.cfg.omega * 0.9);
  }

  public updateAtPointer(clientX: number, clientY: number): void {
    const budget = globalMotionDirector.getAdaptiveBudget();
    if (budget.magneticStrengthScale <= 0 || budget.reducedMotion || budget.isTouchDevice) {
      this.release();
      return;
    }

    const rect = this.el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;

    // Measure distance outside border box for gentle approach radius falloff
    const outsideX = Math.max(0, Math.abs(dx) - rect.width * 0.5);
    const outsideY = Math.max(0, Math.abs(dy) - rect.height * 0.5);
    const edgeDist = Math.hypot(outsideX, outsideY);

    if (edgeDist > this.cfg.approachRadiusPx) {
      if (this.hovered) this.release();
      return;
    }

    this.hovered = true;
    const approachWeight =
      edgeDist <= 0
        ? 1
        : clamp(1 - edgeDist / Math.max(1, this.cfg.approachRadiusPx), 0, 1);

    const normX = clamp(dx / Math.max(1, rect.width * 0.5), -1, 1);
    const normY = clamp(dy / Math.max(1, rect.height * 0.5), -1, 1);

    this.springX.setTarget(normX * this.cfg.maxPullX * approachWeight * budget.magneticStrengthScale);
    this.springY.setTarget(normY * this.cfg.maxPullY * approachWeight * budget.magneticStrengthScale);
    this.springRot.setTarget(normX * this.cfg.maxTiltDeg * approachWeight * budget.magneticStrengthScale);

    if (this.sheenEl) {
      const pctX = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
      const pctY = clamp(((clientY - rect.top) / rect.height) * 100, 0, 100);
      this.sheenEl.style.opacity = approachWeight.toFixed(2);
      this.sheenEl.style.background = `radial-gradient(115px circle at ${pctX.toFixed(1)}% ${pctY.toFixed(1)}%, rgba(255,255,255,0.16), transparent 72%)`;
    }

    this.ensureTick();
  }

  public release(): void {
    this.hovered = false;
    this.springX.setTarget(0);
    this.springY.setTarget(0);
    this.springRot.setTarget(0);
    if (this.sheenEl) {
      this.sheenEl.style.opacity = '0';
    }
    this.ensureTick();
  }

  public destroy(): void {
    if (this.unsubTick) {
      this.unsubTick();
      this.unsubTick = null;
    }
    this.el.style.transform = '';
    if (this.sheenEl) {
      this.sheenEl.style.opacity = '0';
    }
  }

  private ensureTick(): void {
    if (this.unsubTick) return;
    this.unsubTick = globalMotionDirector.subscribeTick((dt) => {
      const x = this.springX.step(dt);
      const y = this.springY.step(dt);
      const rot = this.springRot.step(dt);

      const settled =
        !this.hovered &&
        this.springX.isSettled() &&
        this.springY.isSettled() &&
        this.springRot.isSettled();

      if (settled) {
        this.el.style.transform = '';
        if (this.unsubTick) {
          this.unsubTick();
          this.unsubTick = null;
        }
        return;
      }

      this.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    });
  }
}

export function attachMagneticTarget(
  el: HTMLElement,
  config: MagneticConfig = {},
  sheenEl: HTMLElement | null = null,
): MagneticElementController {
  return new MagneticElementController(el, config, sheenEl);
}
