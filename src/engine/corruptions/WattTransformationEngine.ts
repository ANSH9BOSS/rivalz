import * as THREE from 'three';
import {
  getWattState,
  type CorruptionEntry,
  type WattLevel,
  type WattStateSpec,
} from '../../data/corruptionRegistry';

export interface WattVisualTarget {
  level: WattLevel;
  spec: WattStateSpec;
  /** 0.0 at -3 .. 1.0 at +5 */
  normalizedEnergy: number;
  /** Non-zero at negative levels (-3: 1.0, -2: 0.7, -1: 0.36, 0+: 0) */
  negativeDistortion: number;
  /** Passive enabled at -2 and above */
  passiveEnabled: boolean;
  /** Active /ability1 unlocked at +2 and above */
  activeUnlocked: boolean;
  /** Beam channeling strength between Watt reactor and Corruption sculpture (0..1) */
  beamIntensity: number;
  /** Sculpture breathing & scale gain */
  corruptionScaleGain: number;
  /** Reactor rotation speed multiplier */
  reactorSpinRate: number;
  /** Selective emissive intensity multiplier on corruption core */
  emissiveStrength: number;
  /** Negative instability jitter amplitude (strongest at -3) */
  instabilityAmplitude: number;
  /** Environmental dynamic reaction boost */
  environmentEnergy: number;
  /** Polarity accent color hex for reactor telemetry */
  polarityHex: string;
}

export interface WattDampedRuntime {
  normalizedEnergy: number;
  negativeDistortion: number;
  beamIntensity: number;
  corruptionScaleGain: number;
  reactorSpinRate: number;
  emissiveStrength: number;
  instabilityAmplitude: number;
  environmentEnergy: number;
  /** Transient shockwave/pulse decayed per frame on Kill/Death/Unlock */
  killBurst: number;
  deathDrop: number;
  unlockShock: number;
}

export function createInitialWattRuntime(level: WattLevel): WattDampedRuntime {
  const target = computeWattVisualTarget(level, '#873CFF');
  return {
    normalizedEnergy: target.normalizedEnergy,
    negativeDistortion: target.negativeDistortion,
    beamIntensity: target.beamIntensity,
    corruptionScaleGain: target.corruptionScaleGain,
    reactorSpinRate: target.reactorSpinRate,
    emissiveStrength: target.emissiveStrength,
    instabilityAmplitude: target.instabilityAmplitude,
    environmentEnergy: target.environmentEnergy,
    killBurst: 0,
    deathDrop: 0,
    unlockShock: 0,
  };
}

/**
 * Pure verified mapping between the 9 documented Watt states (-3..+5)
 * and physical WebGL visual intensity parameters.
 * No invented gameplay stats — solely reflects WattStateSpec mechanics.
 */
export function computeWattVisualTarget(
  level: WattLevel,
  corruptionAccentHex: string,
): WattVisualTarget {
  const spec = getWattState(level);
  const normalizedEnergy = (spec.level + 3) / 8; // 0.0 (-3) .. 1.0 (+5)

  const negativeDistortion =
    spec.level === -3
      ? 1.0
      : spec.level === -2
        ? 0.72
        : spec.level === -1
          ? 0.38
          : 0.0;

  const beamIntensity = !spec.activeUnlocked
    ? spec.level === 1
      ? 0.16 // Neutral buildup warning just below +2 threshold
      : 0.0
    : 0.56 + ((spec.level - 2) / 3) * 0.44; // 0.56 at +2 -> 1.0 at +5

  const corruptionScaleGain =
    spec.level === -3
      ? 0.91
      : 0.95 + normalizedEnergy * 0.14;

  const reactorSpinRate =
    spec.level === -3
      ? 0.25
      : 0.45 + normalizedEnergy * 1.45;

  const emissiveStrength =
    spec.level === -3
      ? 0.18
      : spec.level === -2
        ? 0.34
        : spec.level === -1
          ? 0.52
          : spec.level < 2
            ? 0.72 + normalizedEnergy * 0.25
            : 1.05 + ((spec.level - 2) / 3) * 0.55;

  const instabilityAmplitude =
    spec.level === -3
      ? 1.0
      : spec.level === -2
        ? 0.55
        : spec.level === -1
          ? 0.22
          : 0.0;

  const environmentEnergy = 0.22 + normalizedEnergy * 0.78;

  const polarityHex =
    spec.tone === 'negative'
      ? spec.level === -3
        ? '#EF4444'
        : '#F97316'
      : spec.tone === 'neutral'
        ? '#E2E8F0'
        : corruptionAccentHex;

  return {
    level: spec.level,
    spec,
    normalizedEnergy,
    negativeDistortion,
    passiveEnabled: spec.passiveEnabled,
    activeUnlocked: spec.activeUnlocked,
    beamIntensity,
    corruptionScaleGain,
    reactorSpinRate,
    emissiveStrength,
    instabilityAmplitude,
    environmentEnergy,
    polarityHex,
  };
}

export function stepWattRuntime(
  runtime: WattDampedRuntime,
  target: WattVisualTarget,
  dt: number,
  reducedMotion: boolean,
): void {
  if (reducedMotion) {
    runtime.normalizedEnergy = target.normalizedEnergy;
    runtime.negativeDistortion = target.negativeDistortion;
    runtime.beamIntensity = target.beamIntensity;
    runtime.corruptionScaleGain = target.corruptionScaleGain;
    runtime.reactorSpinRate = target.reactorSpinRate;
    runtime.emissiveStrength = target.emissiveStrength;
    runtime.instabilityAmplitude = target.instabilityAmplitude;
    runtime.environmentEnergy = target.environmentEnergy;
    runtime.killBurst = 0;
    runtime.deathDrop = 0;
    runtime.unlockShock = 0;
    return;
  }

  const alpha = 1 - Math.exp(-Math.min(0.05, dt) * 8.5);
  runtime.normalizedEnergy = THREE.MathUtils.lerp(runtime.normalizedEnergy, target.normalizedEnergy, alpha);
  runtime.negativeDistortion = THREE.MathUtils.lerp(runtime.negativeDistortion, target.negativeDistortion, alpha);
  runtime.beamIntensity = THREE.MathUtils.lerp(runtime.beamIntensity, target.beamIntensity, alpha);
  runtime.corruptionScaleGain = THREE.MathUtils.lerp(runtime.corruptionScaleGain, target.corruptionScaleGain, alpha);
  runtime.reactorSpinRate = THREE.MathUtils.lerp(runtime.reactorSpinRate, target.reactorSpinRate, alpha);
  runtime.emissiveStrength = THREE.MathUtils.lerp(runtime.emissiveStrength, target.emissiveStrength, alpha);
  runtime.instabilityAmplitude = THREE.MathUtils.lerp(runtime.instabilityAmplitude, target.instabilityAmplitude, alpha);
  runtime.environmentEnergy = THREE.MathUtils.lerp(runtime.environmentEnergy, target.environmentEnergy, alpha);

  const decay = Math.exp(-Math.min(0.05, dt) * 4.5);
  runtime.killBurst *= decay;
  runtime.deathDrop *= decay;
  runtime.unlockShock *= Math.exp(-Math.min(0.05, dt) * 2.8);
}

export function getCorruptionAbilitySummaryForWatt(
  corruption: CorruptionEntry,
  wattLevel: WattLevel,
): {
  spec: WattStateSpec;
  passiveStatus: 'Active' | 'Disabled (-3 Watts)';
  activeStatus: 'Unlocked' | 'Locked (< +2 Watts)';
  negativesStatus: string;
} {
  const spec = getWattState(wattLevel);
  return {
    spec,
    passiveStatus: spec.passiveEnabled ? 'Active' : 'Disabled (-3 Watts)',
    activeStatus: spec.activeUnlocked ? 'Unlocked' : 'Locked (< +2 Watts)',
    negativesStatus:
      spec.negativeCount === 2
        ? '2 Negative Effects Active'
        : spec.negativeCount === 1
          ? '1 Negative Effect Active'
          : 'No Negative Effects Active',
  };
}
