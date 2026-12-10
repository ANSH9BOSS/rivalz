import { clamp, MotionSpring1D } from '../motion/MotionQualityMath';
import { globalMotionDirector } from '../motion/GlobalMotionDirector';

export interface InteractiveTypographyOptions {
  /** Maximum horizontal tracking expansion in pixels (restrained architectural feel). */
  maxTrackingShiftPx?: number;
  /** Maximum subtle depth / glyph shift in pixels. */
  maxDisplacementPx?: number;
  /** Maximum subtle scale factor expansion near cursor. */
  maxScaleBoost?: number;
  /** Influence radius around heading bounding box in pixels. */
  influenceRadiusPx?: number;
}

const DEFAULT_OPTS: Required<InteractiveTypographyOptions> = {
  maxTrackingShiftPx: 1.8,
  maxDisplacementPx: 3.5,
  maxScaleBoost: 0.025,
  influenceRadiusPx: 260,
};

/**
 * InteractiveTypographyController — Phase 15 Display Heading Responsiveness.
 *
 * Strictly reserved for large display headings & concept titles (`[data-interactive-typo]`).
 * Never touches paragraphs, rules prose, or technical specifications.
 * Drives DOM transforms directly via GlobalMotionDirector with zero React re-renders.
 */
export function bindInteractiveDisplayHeading(
  el: HTMLElement,
  opts: InteractiveTypographyOptions = {},
): () => void {
  const cfg = { ...DEFAULT_OPTS, ...opts };
  const shiftX = new MotionSpring1D(0, 14);
  const shiftY = new MotionSpring1D(0, 14);
  const tracking = new MotionSpring1D(0, 12);
  const scale = new MotionSpring1D(1, 14);

  const glyphs = Array.from(
    el.querySelectorAll<HTMLElement>('[data-motion-glyph="true"]'),
  );

  const unsub = globalMotionDirector.subscribeTick((dt, _t, pointer, scroll) => {
    const budget = globalMotionDirector.getAdaptiveBudget();
    if (budget.reducedMotion || budget.isTouchDevice) {
      if (el.style.transform) {
        el.style.transform = '';
        el.style.letterSpacing = '';
      }
      return;
    }

    const rect = el.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.bottom < -40 ||
      rect.top > window.innerHeight + 40
    ) {
      return;
    }

    let proximity = 0;
    let dxNorm = 0;
    let dyNorm = 0;

    if (pointer.insideViewport) {
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = pointer.clientX - cx;
      const dy = pointer.clientY - cy;
      const edgeX = Math.max(0, Math.abs(dx) - rect.width * 0.5);
      const edgeY = Math.max(0, Math.abs(dy) - rect.height * 0.5);
      const edgeDist = Math.hypot(edgeX, edgeY);

      if (edgeDist < cfg.influenceRadiusPx) {
        proximity = clamp(1 - edgeDist / cfg.influenceRadiusPx, 0, 1);
        dxNorm = clamp(dx / Math.max(120, rect.width * 0.65), -1, 1);
        dyNorm = clamp(dy / Math.max(60, rect.height * 0.8), -1, 1);
      }
    }

    const velBoost = clamp(pointer.speed * 0.28 + Math.abs(scroll.normalizedVelocity) * 0.65, 0, 1);

    shiftX.setTarget(dxNorm * cfg.maxDisplacementPx * proximity);
    shiftY.setTarget(dyNorm * (cfg.maxDisplacementPx * 0.55) * proximity);
    tracking.setTarget(
      (proximity * 0.6 + velBoost * 0.4) * cfg.maxTrackingShiftPx,
    );
    scale.setTarget(1 + proximity * cfg.maxScaleBoost);

    const x = shiftX.step(dt);
    const y = shiftY.step(dt);
    const track = tracking.step(dt);
    const sc = scale.step(dt);

    if (
      proximity === 0 &&
      velBoost < 0.01 &&
      shiftX.isSettled() &&
      shiftY.isSettled() &&
      tracking.isSettled() &&
      scale.isSettled()
    ) {
      if (el.style.transform !== '' || el.style.letterSpacing !== '') {
        el.style.transform = '';
        el.style.letterSpacing = '';
      }
      if (glyphs.length > 0) {
        for (const g of glyphs) {
          if (g.style.transform) g.style.transform = '';
        }
      }
      return;
    }

    const skewDeg = clamp(scroll.normalizedVelocity * 1.4, -1.6, 1.6);
    el.style.letterSpacing = track > 0.02 ? `${track.toFixed(2)}px` : '';
    el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sc.toFixed(4)}) skewY(${skewDeg.toFixed(2)}deg)`;

    // Subtle localized per-word/glyph spatial wave near cursor when glyphs exist
    if (glyphs.length > 0 && pointer.insideViewport && proximity > 0.05) {
      const len = glyphs.length;
      for (let i = 0; i < len; i++) {
        const g = glyphs[i];
        const gFrac = len > 1 ? i / (len - 1) : 0.5;
        const gPointerFrac = clamp(
          (pointer.clientX - rect.left) / Math.max(1, rect.width),
          0,
          1,
        );
        const gProx = Math.exp(-Math.pow((gFrac - gPointerFrac) * 4.2, 2));
        const localY = -gProx * proximity * 2.2;
        g.style.transform =
          Math.abs(localY) > 0.05 ? `translate3d(0, ${localY.toFixed(2)}px, 0)` : '';
      }
    }
  });

  return () => {
    unsub();
    el.style.transform = '';
    el.style.letterSpacing = '';
    for (const g of glyphs) {
      g.style.transform = '';
    }
  };
}
