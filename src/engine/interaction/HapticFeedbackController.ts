import { globalMotionDirector } from '../motion/GlobalMotionDirector';
import type { ClickFeedbackKind, ClickPulseEvent } from './InteractionTypes';

export type HapticPattern =
  | 'tap'
  | 'select'
  | 'copy'
  | 'fracture'
  | 'nav';

const HAPTIC_DURATIONS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  select: [12, 18, 12],
  copy: [10, 24, 16],
  fracture: [14, 16, 10],
  nav: 12,
};

type ClickPulseSubscriber = (event: ClickPulseEvent) => void;

class HapticFeedbackController {
  private pulseSubscribers = new Set<ClickPulseSubscriber>();
  private nextPulseId = 1;

  /**
   * Safely triggers short haptic tactile feedback ONLY when supported, touch-active,
   * and reduced motion is off. Never throws or errors on unsupported desktop browsers.
   */
  public triggerHaptic(pattern: HapticPattern = 'tap'): void {
    const budget = globalMotionDirector.getAdaptiveBudget();
    if (!budget.isTouchDevice || budget.reducedMotion) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    try {
      navigator.vibrate(HAPTIC_DURATIONS[pattern]);
    } catch {
      // Ignore permission or UA vibration blocks silently
    }
  }

  public emitClickPulse(opts: {
    kind: ClickFeedbackKind;
    x?: number;
    y?: number;
    accentHex?: string;
    directionX?: number;
    directionY?: number;
    label?: string | null;
  }): void {
    const ptr = globalMotionDirector.getPointer();
    const x =
      typeof opts.x === 'number'
        ? opts.x
        : ptr.insideViewport
          ? ptr.clientX
          : typeof window !== 'undefined'
            ? window.innerWidth * 0.5
            : 0;
    const y =
      typeof opts.y === 'number'
        ? opts.y
        : ptr.insideViewport
          ? ptr.clientY
          : typeof window !== 'undefined'
            ? window.innerHeight * 0.5
            : 0;

    const event: ClickPulseEvent = {
      id: this.nextPulseId++,
      kind: opts.kind,
      x,
      y,
      accentHex: opts.accentHex || globalMotionDirector.getActiveAccent(),
      directionX: opts.directionX,
      directionY: opts.directionY,
      label: opts.label,
      timestamp: typeof performance !== 'undefined' ? performance.now() : 0,
    };

    this.pulseSubscribers.forEach((fn) => fn(event));
  }

  public subscribeClickPulses(fn: ClickPulseSubscriber): () => void {
    this.pulseSubscribers.add(fn);
    return () => {
      this.pulseSubscribers.delete(fn);
    };
  }
}

export const hapticFeedbackController = new HapticFeedbackController();
