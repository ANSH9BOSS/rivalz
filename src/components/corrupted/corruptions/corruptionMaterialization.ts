import type { CorruptionChoreographyKind } from '../../../data/corruptionRegistry';

export interface CorruptionMaterializationProfile {
  modeIndex: number;
  baseFrequency: string;
  numOctaves: number;
  displacementScale: number;
  clipOrigin: string;
  maskGradient: string;
  patternLabel: string;
}

/**
 * Unique supernatural materialization profiles per Corruption (§16) — SVG turbulence,
 * displacement intensity, directional fracture gradients, and WebGL shader index.
 */
export const CORRUPTION_MATERIALIZATION_PROFILES: Record<
  CorruptionChoreographyKind,
  CorruptionMaterializationProfile
> = {
  clown: {
    modeIndex: 0,
    baseFrequency: '0.028 0.045',
    numOctaves: 3,
    displacementScale: 38,
    clipOrigin: 'polygon(48% 5%, 94% 38%, 74% 94%, 14% 82%, 4% 34%)',
    maskGradient:
      'conic-gradient(from 42deg at 52% 48%, rgba(220,53,69,0.28), transparent 110deg, rgba(199,24,255,0.18) 230deg, transparent 340deg)',
    patternLabel: 'Prismatic Shear',
  },
  darkness: {
    modeIndex: 1,
    baseFrequency: '0.014 0.018',
    numOctaves: 4,
    displacementScale: 48,
    clipOrigin: 'circle(65% at 50% 50%)',
    maskGradient:
      'radial-gradient(circle at 28% 36%, rgba(97,81,110,0.22) 0%, rgba(5,5,7,0.92) 56%, rgba(5,5,7,1) 100%)',
    patternLabel: 'Abyssal Eclipse',
  },
  ender: {
    modeIndex: 2,
    baseFrequency: '0.036 0.012',
    numOctaves: 3,
    displacementScale: 44,
    clipOrigin: 'polygon(50% 0%, 100% 42%, 82% 100%, 18% 100%, 0% 42%)',
    maskGradient:
      'radial-gradient(ellipse at 54% 46%, rgba(157,78,221,0.3) 0%, rgba(60,19,115,0.22) 48%, transparent 82%)',
    patternLabel: 'Dimensional Fracture',
  },
  breeze: {
    modeIndex: 3,
    baseFrequency: '0.012 0.052',
    numOctaves: 3,
    displacementScale: 34,
    clipOrigin: 'polygon(0% 18%, 100% 4%, 92% 88%, 6% 96%)',
    maskGradient:
      'linear-gradient(118deg, rgba(140,217,190,0.24) 0%, transparent 48%, rgba(140,217,190,0.14) 84%, transparent 100%)',
    patternLabel: 'Aerodynamic Shear',
  },
  fire: {
    modeIndex: 4,
    baseFrequency: '0.022 0.034',
    numOctaves: 4,
    displacementScale: 52,
    clipOrigin: 'polygon(12% 100%, 28% 12%, 52% 0%, 78% 16%, 92% 100%)',
    maskGradient:
      'radial-gradient(ellipse at 52% 78%, rgba(255,100,46,0.34) 0%, rgba(124,30,11,0.24) 50%, transparent 85%)',
    patternLabel: 'Thermal Heat Fracture',
  },
  velocity: {
    modeIndex: 5,
    baseFrequency: '0.008 0.075',
    numOctaves: 2,
    displacementScale: 40,
    clipOrigin: 'polygon(18% 0%, 100% 0%, 82% 100%, 0% 100%)',
    maskGradient:
      'linear-gradient(96deg, transparent 10%, rgba(121,207,255,0.26) 44%, transparent 72%)',
    patternLabel: 'Kinetic Vector Slice',
  },
  health: {
    modeIndex: 6,
    baseFrequency: '0.019 0.019',
    numOctaves: 3,
    displacementScale: 32,
    clipOrigin: 'circle(58% at 50% 50%)',
    maskGradient:
      'radial-gradient(circle at 46% 52%, rgba(232,76,104,0.28) 0%, rgba(16,120,85,0.2) 52%, transparent 82%)',
    patternLabel: 'Harmonic Pulse Wave',
  },
  invin: {
    modeIndex: 7,
    baseFrequency: '0.024 0.024',
    numOctaves: 2,
    displacementScale: 24,
    clipOrigin: 'polygon(50% 2%, 96% 24%, 96% 76%, 50% 98%, 4% 76%, 4% 24%)',
    maskGradient:
      'radial-gradient(circle at 50% 45%, rgba(230,187,85,0.28) 0%, rgba(123,132,148,0.16) 54%, transparent 82%)',
    patternLabel: 'Aegis Lattice Projection',
  },
  ocean: {
    modeIndex: 8,
    baseFrequency: '0.016 0.022',
    numOctaves: 4,
    displacementScale: 46,
    clipOrigin: 'ellipse(62% 58% at 50% 50%)',
    maskGradient:
      'radial-gradient(ellipse at 52% 48%, rgba(40,125,217,0.32) 0%, rgba(11,54,99,0.26) 54%, transparent 88%)',
    patternLabel: 'Abyssal Caustic Swell',
  },
};
