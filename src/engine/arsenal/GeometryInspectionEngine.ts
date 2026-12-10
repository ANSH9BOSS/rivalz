import type { ArsenalWeaponInstance } from './WeaponAssetManager';

export function applyExplodedInspectionState(
  instance: ArsenalWeaponInstance | null,
  explosionAmount: number,
  maxOffset?: number,
): void {
  if (!instance) return;
  instance.setExplosion(explosionAmount, maxOffset);
}

/**
 * Computes exact normalized inspection camera distance bounds so any weapon
 * class (from Monarch Crown to Trident/Tidebreaker) cleanly frames within ~55-62% viewport height.
 */
export function resolveInspectionDistance(
  inspectCameraDist: number,
  isMobile: boolean,
): number {
  return isMobile ? inspectCameraDist * 1.24 : inspectCameraDist * 0.94;
}
