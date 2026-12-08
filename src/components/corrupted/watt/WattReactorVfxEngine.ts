import gsap from 'gsap';
import * as THREE from 'three';
import type { WattLevel } from '../../../data/corruptionRegistry';

export interface WattArchitectureProfile {
  level: WattLevel;
  primaryHex: string;
  secondaryHex: string;
  crystalHex: string;
  plateRadialExpand: number;
  plateTiltRad: number;
  plateChaosJitter: number;
  upperRibsDeploy: number;
  conduitActiveCount: number;
  conduitSpeed: number;
  crystalOrbitRadius: number;
  crystalOrderliness: number;
  arcIntensity: number;
  coreScale: number;
  emissiveIntensity: number;
}

export interface WattReactorRuntime {
  inwardPull: number;
  retractBurst: number;
  symbolSurge: number;
  floorShockwave: number;
  coreFlash: number;
  drainFlicker: number;
  chaosTremor: number;
  pulseBoost: number;
}

export function createInitialWattRuntime(): WattReactorRuntime {
  return {
    inwardPull: 0,
    retractBurst: 0,
    symbolSurge: 0,
    floorShockwave: 0,
    coreFlash: 0,
    drainFlicker: 0,
    chaosTremor: 0,
    pulseBoost: 0,
  };
}

/**
 * Computes physical 3D architectural transforms & energy channel profiles for every
 * verified Watt level (-3 through +5). Geometry physically transforms rather than just swapping tint.
 */
export function getWattArchitectureProfile(
  level: WattLevel,
): WattArchitectureProfile {
  switch (level) {
    case -3:
      return {
        level,
        primaryHex: '#EF4444',
        secondaryHex: '#7F1D1D',
        crystalHex: '#DC2626',
        plateRadialExpand: 0.34,
        plateTiltRad: 0.56, // fractured splayed collapse
        plateChaosJitter: 1.0,
        upperRibsDeploy: 0,
        conduitActiveCount: 2,
        conduitSpeed: 0.65,
        crystalOrbitRadius: 1.48,
        crystalOrderliness: 0.08,
        arcIntensity: 0.9,
        coreScale: 0.78,
        emissiveIntensity: 0.85,
      };
    case -2:
      return {
        level,
        primaryHex: '#F97316',
        secondaryHex: '#7C2D12',
        crystalHex: '#EF4444',
        plateRadialExpand: 0.2,
        plateTiltRad: 0.34,
        plateChaosJitter: 0.55,
        upperRibsDeploy: 0,
        conduitActiveCount: 3,
        conduitSpeed: 0.9,
        crystalOrbitRadius: 1.38,
        crystalOrderliness: 0.25,
        arcIntensity: 0.45,
        coreScale: 0.86,
        emissiveIntensity: 0.68,
      };
    case -1:
      return {
        level,
        primaryHex: '#F87171',
        secondaryHex: '#991B1B',
        crystalHex: '#A855F7',
        plateRadialExpand: 0.1,
        plateTiltRad: 0.18,
        plateChaosJitter: 0.22,
        upperRibsDeploy: 0,
        conduitActiveCount: 4,
        conduitSpeed: 1.05,
        crystalOrbitRadius: 1.28,
        crystalOrderliness: 0.45,
        arcIntensity: 0.24,
        coreScale: 0.94,
        emissiveIntensity: 0.6,
      };
    case 0:
      return {
        level,
        primaryHex: '#E2E8F0',
        secondaryHex: '#64748B',
        crystalHex: '#CBD5E1',
        plateRadialExpand: 0,
        plateTiltRad: 0, // clean neutral lock
        plateChaosJitter: 0,
        upperRibsDeploy: 0.12,
        conduitActiveCount: 4,
        conduitSpeed: 1.25,
        crystalOrbitRadius: 1.22,
        crystalOrderliness: 0.85,
        arcIntensity: 0.15,
        coreScale: 1.0,
        emissiveIntensity: 0.72,
      };
    case 1:
      return {
        level,
        primaryHex: '#38BDF8',
        secondaryHex: '#0284C7',
        crystalHex: '#67E8F9',
        plateRadialExpand: 0.08,
        plateTiltRad: -0.1, // initial pre-awakening piston flare
        plateChaosJitter: 0,
        upperRibsDeploy: 0.35,
        conduitActiveCount: 5,
        conduitSpeed: 1.5,
        crystalOrbitRadius: 1.26,
        crystalOrderliness: 0.92,
        arcIntensity: 0.3,
        coreScale: 1.04,
        emissiveIntensity: 0.84,
      };
    case 2:
      return {
        level,
        primaryHex: '#22C55E',
        secondaryHex: '#873CFF',
        crystalHex: '#4ADE80',
        plateRadialExpand: 0.22,
        plateTiltRad: -0.28, // retracted unlocked containment stance
        plateChaosJitter: 0,
        upperRibsDeploy: 0.68,
        conduitActiveCount: 6,
        conduitSpeed: 1.85,
        crystalOrbitRadius: 1.32,
        crystalOrderliness: 1.0,
        arcIntensity: 0.68,
        coreScale: 1.12,
        emissiveIntensity: 1.08,
      };
    case 3:
      return {
        level,
        primaryHex: '#22C55E',
        secondaryHex: '#9333EA',
        crystalHex: '#86EFAC',
        plateRadialExpand: 0.28,
        plateTiltRad: -0.36,
        plateChaosJitter: 0,
        upperRibsDeploy: 0.84,
        conduitActiveCount: 6,
        conduitSpeed: 2.05,
        crystalOrbitRadius: 1.38,
        crystalOrderliness: 1.0,
        arcIntensity: 0.78,
        coreScale: 1.16,
        emissiveIntensity: 1.16,
      };
    case 4:
      return {
        level,
        primaryHex: '#10B981',
        secondaryHex: '#A855F7',
        crystalHex: '#A855F7',
        plateRadialExpand: 0.34,
        plateTiltRad: -0.44,
        plateChaosJitter: 0,
        upperRibsDeploy: 0.95,
        conduitActiveCount: 6,
        conduitSpeed: 2.25,
        crystalOrbitRadius: 1.44,
        crystalOrderliness: 1.0,
        arcIntensity: 0.88,
        coreScale: 1.2,
        emissiveIntensity: 1.24,
      };
    case 5:
      return {
        level,
        primaryHex: '#4ADE80',
        secondaryHex: '#C084FC',
        crystalHex: '#C084FC',
        plateRadialExpand: 0.42,
        plateTiltRad: -0.52, // full awakened orbital halo expansion
        plateChaosJitter: 0,
        upperRibsDeploy: 1.0,
        conduitActiveCount: 6,
        conduitSpeed: 2.55,
        crystalOrbitRadius: 1.52,
        crystalOrderliness: 1.0,
        arcIntensity: 1.0,
        coreScale: 1.26,
        emissiveIntensity: 1.38,
      };
  }
}

/**
 * Authored GSAP VFX timelines for every distinct transition in Watt Reactor Engine 2.0.
 */
export function playWattTransitionChoreography(
  prevLevel: WattLevel,
  nextLevel: WattLevel,
  rt: WattReactorRuntime,
  reducedMotion: boolean,
): { timeline: gsap.core.Timeline; eventKind: 'unlock' | 'critical' | 'max' | 'charge' | 'drain' | 'reset' } {
  const tl = gsap.timeline();

  rt.inwardPull = 0;
  rt.retractBurst = 0;
  rt.symbolSurge = 0;
  rt.floorShockwave = 0;
  rt.coreFlash = 0;
  rt.drainFlicker = 0;
  rt.chaosTremor = 0;
  rt.pulseBoost = 0;

  let eventKind: 'unlock' | 'critical' | 'max' | 'charge' | 'drain' | 'reset' =
    nextLevel > prevLevel ? 'charge' : 'drain';

  if (prevLevel < 2 && nextLevel >= 2) eventKind = 'unlock';
  else if (nextLevel === -3) eventKind = 'critical';
  else if (nextLevel === 5) eventKind = 'max';
  else if (nextLevel === -1 && Math.abs(prevLevel - nextLevel) > 1) eventKind = 'reset';

  if (reducedMotion) return { timeline: tl, eventKind };

  // Major +2 Ability Awakening 8-step cinematic sequence
  if (eventKind === 'unlock') {
    tl.to(rt, { inwardPull: 1, duration: 0.24, ease: 'power2.in' }, 0)
      .to(rt, { inwardPull: 0, retractBurst: 1, symbolSurge: 1, coreFlash: 1, duration: 0.34, ease: 'expo.out' }, 0.24)
      .to(rt, { floorShockwave: 1, pulseBoost: 1, duration: 0.72, ease: 'power3.out' }, 0.28)
      .to(rt, { retractBurst: 0.22, symbolSurge: 0.3, coreFlash: 0, floorShockwave: 0, pulseBoost: 0.25, duration: 0.65, ease: 'power2.out' }, 0.78);
    return { timeline: tl, eventKind };
  }

  // -3 Critical Collapse
  if (eventKind === 'critical') {
    tl.to(rt, { drainFlicker: 1, chaosTremor: 1, duration: 0.38, ease: 'power2.out' })
      .to(rt, { drainFlicker: 0.35, chaosTremor: 0.45, duration: 0.65, ease: 'power2.out' });
    return { timeline: tl, eventKind };
  }

  // +5 Maximum Charge Overdrive
  if (eventKind === 'max') {
    tl.to(rt, { retractBurst: 0.85, coreFlash: 1, pulseBoost: 1, symbolSurge: 1, duration: 0.48, ease: 'power3.out' })
      .to(rt, { retractBurst: 0, coreFlash: 0.15, pulseBoost: 0.4, symbolSurge: 0.2, duration: 0.62, ease: 'power2.out' });
    return { timeline: tl, eventKind };
  }

  // +1 Kill Charge / Zero Negative Suppression / Passive Restoration
  if (nextLevel > prevLevel) {
    tl.to(rt, { coreFlash: 0.75, pulseBoost: 0.75, symbolSurge: 0.45, duration: 0.28, ease: 'power2.out' })
      .to(rt, { coreFlash: 0, pulseBoost: 0, symbolSurge: 0, duration: 0.45, ease: 'power2.out' });
    return { timeline: tl, eventKind };
  }

  // -1 Death Drain
  tl.to(rt, { drainFlicker: 0.85, chaosTremor: 0.5, duration: 0.26, ease: 'power2.in' })
    .to(rt, { drainFlicker: 0, chaosTremor: 0, duration: 0.4, ease: 'power2.out' });
  return { timeline: tl, eventKind };
}

/**
 * Updates a 7-segment procedural jagged lightning arc BufferAttribute in-place (zero allocations).
 */
export function updateLightningArcPositions(
  positions: Float32Array,
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
  time: number,
  seed: number,
  amplitude: number,
): void {
  const segments = positions.length / 3 - 1;
  if (segments < 2) return;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const jx = Math.sin(t * 24 + time * 32 + seed * 7.1) * amplitude * envelope;
    const jy = Math.cos(t * 19 - time * 27 + seed * 4.3) * amplitude * envelope;
    const jz = Math.sin(t * 29 + time * 35 + seed * 9.7) * amplitude * envelope;

    positions[i * 3] = startX + (endX - startX) * t + jx;
    positions[i * 3 + 1] = startY + (endY - startY) * t + jy;
    positions[i * 3 + 2] = startZ + (endZ - startZ) * t + jz;
  }
}

export const REACTOR_SHOCKWAVE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const REACTOR_SHOCKWAVE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uShockwave;
uniform float uSymbolSurge;
uniform vec3 uPrimary;
uniform vec3 uSecondary;

void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float ang = atan(c.y, c.x);

  float octRing = smoothstep(0.025, 0.0, abs(r - 0.58));
  float innerRing = smoothstep(0.02, 0.0, abs(r - 0.34));
  float spokes = smoothstep(0.04, 0.0, abs(fract(ang / 1.04719) - 0.5)) * smoothstep(0.22, 0.85, r);

  float waveMask = uShockwave > 0.001
    ? smoothstep(0.09, 0.0, abs(r - uShockwave * 1.15)) * (1.0 - uShockwave * 0.85)
    : 0.0;

  float baseEnergy = max(max(octRing * 0.55, innerRing * (0.45 + uSymbolSurge * 0.65)), spokes * 0.35);
  vec3 col = mix(uSecondary, uPrimary, clamp(baseEnergy + waveMask * 1.2, 0.0, 1.0));
  float alpha = smoothstep(1.0, 0.88, r) * clamp(baseEnergy * 0.72 + waveMask * 0.95, 0.0, 0.95);

  gl_FragColor = vec4(col, alpha);
}
`;

export const REACTOR_LIGHTNING_MAT_HELPER = {
  createLine: (colorHex: string): THREE.Line => {
    const segCount = 9;
    const pts = new Float32Array((segCount + 1) * 3);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
    });
    return new THREE.Line(geom, mat);
  },
};
