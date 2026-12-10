import * as THREE from 'three';
import type { WeaponDynamicLightingSpec } from '../../data/arsenalProfilesRegistry';

const TARGET_KEY_COL = new THREE.Color();
const TARGET_FILL_COL = new THREE.Color();
const TARGET_RIM_COL = new THREE.Color();
const TARGET_ACCENT_COL = new THREE.Color();

export interface LightingRigRefs {
  keyLight: THREE.DirectionalLight | null;
  fillLight: THREE.DirectionalLight | null;
  rimLight: THREE.DirectionalLight | null;
  accentLight: THREE.PointLight | null;
  arrivalSpot: THREE.SpotLight | null;
  ambientLight: THREE.AmbientLight | null;
}

/**
 * Smoothly damps studio directional, rim, fill, and arrival spotlight rigs
 * toward each active weapon's authored lighting profile without allocating objects.
 */
export function stepDynamicLightingDirector(
  refs: LightingRigRefs,
  spec: WeaponDynamicLightingSpec,
  deltaSec: number,
  opts: {
    inArrival: boolean;
    arrivalProgress: number;
    pointerX: number;
    pointerY: number;
    elapsedSec: number;
  },
): void {
  const dt = Math.min(Math.max(deltaSec, 0), 0.05);
  const alpha = 1 - Math.exp(-5.5 * dt);

  TARGET_KEY_COL.set(spec.keyColor);
  TARGET_FILL_COL.set(spec.fillColor);
  TARGET_RIM_COL.set(spec.rimColor);
  TARGET_ACCENT_COL.set(spec.accentColor);

  const archiveWeight = opts.inArrival
    ? THREE.MathUtils.smoothstep(opts.arrivalProgress, 0.55, 0.98)
    : 1;

  if (refs.keyLight) {
    refs.keyLight.color.lerp(TARGET_KEY_COL, alpha);
    const targetI = spec.keyIntensity * (0.2 + 0.8 * archiveWeight);
    refs.keyLight.intensity += (targetI - refs.keyLight.intensity) * alpha;
  }

  if (refs.fillLight) {
    refs.fillLight.color.lerp(TARGET_FILL_COL, alpha);
    const targetI = spec.fillIntensity * archiveWeight;
    refs.fillLight.intensity += (targetI - refs.fillLight.intensity) * alpha;
  }

  if (refs.rimLight) {
    refs.rimLight.color.lerp(TARGET_RIM_COL, alpha);
    const targetI = spec.rimIntensity * (0.35 + 0.65 * archiveWeight);
    refs.rimLight.intensity += (targetI - refs.rimLight.intensity) * alpha;
  }

  if (refs.accentLight) {
    refs.accentLight.color.lerp(TARGET_ACCENT_COL, alpha);
    const targetI = spec.accentIntensity * archiveWeight;
    refs.accentLight.intensity += (targetI - refs.accentLight.intensity) * alpha;
  }

  if (refs.ambientLight) {
    const targetAmb = opts.inArrival ? 0.06 + 0.12 * archiveWeight : 0.18;
    refs.ambientLight.intensity +=
      (targetAmb - refs.ambientLight.intensity) * alpha;
  }

  if (refs.arrivalSpot) {
    // Sweeping directional beam across logo/center during arrival
    const sweepAngle = opts.elapsedSec * 0.85;
    const targetX = opts.inArrival
      ? Math.sin(sweepAngle) * 2.1 + opts.pointerX * 1.4
      : 1.5;
    const targetY = opts.inArrival ? 3.8 + opts.pointerY * 0.7 : 4.2;
    refs.arrivalSpot.position.x += (targetX - refs.arrivalSpot.position.x) * alpha;
    refs.arrivalSpot.position.y += (targetY - refs.arrivalSpot.position.y) * alpha;

    const spotFadeOut = opts.inArrival
      ? Math.sin(Math.min(1, opts.arrivalProgress) * Math.PI) * 34 + 6
      : 0;
    refs.arrivalSpot.intensity +=
      (spotFadeOut - refs.arrivalSpot.intensity) * alpha;
  }
}
