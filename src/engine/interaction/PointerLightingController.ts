import * as THREE from 'three';
import { clamp, dampScalar } from '../motion/MotionQualityMath';

export interface PointerLightOptions {
  basePosition?: [number, number, number];
  spanX?: number;
  spanY?: number;
  baseIntensity?: number;
  hoverBoostIntensity?: number;
  targetColorHex?: string;
  reducedMotion?: boolean;
  lambdaPos?: number;
  lambdaColor?: number;
}

const _targetColor = new THREE.Color();

/**
 * PointerLightingController — Phase 15 Reusable Three.js Secondary Lighting Helper.
 *
 * Smoothly positions an accent/rim light in world space based on pointer coordinates,
 * modulates intensity by distance/focus, and interpolates exact weapon/corruption/rank colors
 * cleanly without disturbing scene geometry or world orientation.
 */
export function stepPointerAccentLight(
  light: THREE.PointLight | THREE.SpotLight | THREE.DirectionalLight | null,
  pointerX: number,
  pointerY: number,
  delta: number,
  options: PointerLightOptions = {},
): void {
  if (!light) return;

  const dt = clamp(delta, 0.001, 0.06);
  const [bx, by, bz] = options.basePosition ?? [0, 1.3, 2.5];
  const spanX = options.spanX ?? 2.2;
  const spanY = options.spanY ?? 1.2;
  const baseIntensity = options.baseIntensity ?? 1.6;
  const hoverBoost = options.hoverBoostIntensity ?? 0.9;
  const lambdaPos = options.lambdaPos ?? 7.5;
  const lambdaColor = options.lambdaColor ?? 5.5;

  if (options.targetColorHex) {
    _targetColor.set(options.targetColorHex);
    light.color.lerp(_targetColor, 1 - Math.exp(-lambdaColor * dt));
  }

  if (options.reducedMotion) {
    light.position.set(bx, by, bz);
    light.intensity = baseIntensity;
    return;
  }

  const targetX = bx + clamp(pointerX, -1, 1) * spanX;
  const targetY = by + clamp(pointerY, -1, 1) * spanY;
  const centerProx = clamp(1 - Math.hypot(pointerX, pointerY) * 0.55, 0.25, 1);

  light.position.x = dampScalar(light.position.x, targetX, lambdaPos, dt);
  light.position.y = dampScalar(light.position.y, targetY, lambdaPos, dt);
  light.position.z = dampScalar(light.position.z, bz, lambdaPos, dt);

  const desiredIntensity = baseIntensity + hoverBoost * centerProx;
  light.intensity = dampScalar(light.intensity, desiredIntensity, lambdaPos, dt);
}
