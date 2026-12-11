import { DRAGON_EGG_SPEC } from '../../../data/rankedSmpRegistry';

export const DRAGON_EGG_TRACKING_RULES = {
  transmitRangeBlocks: DRAGON_EGG_SPEC.transmitRangeBlocks,
  receiveRangeBlocks: DRAGON_EGG_SPEC.receiveRangeBlocks,
  carrierSlots: DRAGON_EGG_SPEC.carrierSlots,
  locatorFovHalfDeg: 60,
} as const;

export interface DragonEggLocatorFrame {
  observerYawDeg: number;
  eggBearingDeg: number;
  relativeBearingDeg: number;
  /** Position along the Minecraft Locator Bar (3..97%) */
  barPercent: number;
  /** True when within the ±60° forward Locator Bar span */
  inForwardFov: boolean;
  /** -1 = clamped left, 0 = within FOV, +1 = clamped right */
  clampedSide: -1 | 0 | 1;
  /** True when aligned within ±4° of center tick */
  alignedCenter: boolean;
  /** 0..1 cinematic reveals driven by authored Chapter 05 sequence */
  titleReveal: number;
  eggEmergence: number;
  locatorReveal: number;
  indicatorReveal: number;
  interactiveReady: boolean;
}

export function wrapAngleDeg(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

/**
 * Computes authentic Minecraft Locator Bar indicator placement from the observer's
 * current horizontal viewing direction and the simulated Dragon Egg carrier bearing.
 */
export function computeDragonEggLocatorState(
  observerYawDeg: number,
  eggBearingDeg = 0,
): Omit<
  DragonEggLocatorFrame,
  'titleReveal' | 'eggEmergence' | 'locatorReveal' | 'indicatorReveal' | 'interactiveReady'
> {
  const halfFov = DRAGON_EGG_TRACKING_RULES.locatorFovHalfDeg;
  const wrappedYaw = wrapAngleDeg(observerYawDeg);
  const delta = wrapAngleDeg(eggBearingDeg - wrappedYaw);

  const clampedSide: -1 | 0 | 1 =
    delta < -halfFov ? -1 : delta > halfFov ? 1 : 0;
  const inForwardFov = clampedSide === 0;
  const clampedDelta = Math.max(-halfFov, Math.min(halfFov, delta));
  const barPercent = 50 + (clampedDelta / halfFov) * 46;

  return {
    observerYawDeg: wrappedYaw,
    eggBearingDeg,
    relativeBearingDeg: delta,
    barPercent,
    inForwardFov,
    clampedSide,
    alignedCenter: Math.abs(delta) <= 4,
  };
}
