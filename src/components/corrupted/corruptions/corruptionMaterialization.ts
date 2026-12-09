import type { CorruptionChoreographyKind } from '../../../data/corruptionRegistry';

export interface CorruptionMaterializationProfile {
  modeIndex: number;
  baseFrequency: string;
  numOctaves: number;
  displacementScale: number;
  /** Initial clip-path geometry before spreading outward */
  clipInitial: string;
  /** Final full-bleed clip-path geometry */
  clipFinal: string;
  /** Multi-point organic reveal gradient layers */
  maskGradient: string;
  /** Unique spread origin points for multi-node organic materialization */
  spreadOrigins: Array<{ x: string; y: string; scale: number; delayMs: number }>;
  patternLabel: string;
}

/**
 * Unique supernatural materialization profiles per Corruption (§16):
 * SVG turbulence + displacement maps + multi-origin directional fractures.
 */
export const CORRUPTION_MATERIALIZATION_PROFILES: Record<
  CorruptionChoreographyKind,
  CorruptionMaterializationProfile
> = {
  clown: {
    modeIndex: 0,
    baseFrequency: '0.028 0.048',
    numOctaves: 3,
    displacementScale: 42,
    clipInitial: 'polygon(44% 18%, 68% 36%, 56% 74%, 26% 64%, 32% 28%)',
    clipFinal: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 50%)',
    maskGradient:
      'conic-gradient(from 42deg at 52% 48%, rgba(220,53,69,0.28), transparent 115deg, rgba(199,24,255,0.16) 235deg, transparent 345deg)',
    spreadOrigins: [
      { x: '34%', y: '38%', scale: 1.15, delayMs: 0 },
      { x: '68%', y: '56%', scale: 0.95, delayMs: 90 },
      { x: '52%', y: '22%', scale: 0.85, delayMs: 160 },
    ],
    patternLabel: 'Prismatic Shear',
  },
  darkness: {
    modeIndex: 1,
    baseFrequency: '0.013 0.017',
    numOctaves: 4,
    displacementScale: 52,
    clipInitial: 'polygon(12% 10%, 88% 12%, 82% 88%, 16% 86%)',
    clipFinal: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
    maskGradient:
      'radial-gradient(circle at 30% 34%, rgba(97,81,110,0.26) 0%, rgba(5,5,7,0.94) 55%, rgba(5,5,7,1) 100%)',
    spreadOrigins: [
      { x: '22%', y: '30%', scale: 1.3, delayMs: 0 },
      { x: '76%', y: '68%', scale: 1.2, delayMs: 110 },
      { x: '50%', y: '50%', scale: 1.0, delayMs: 210 },
    ],
    patternLabel: 'Expanding Shadow Veil',
  },
  ender: {
    modeIndex: 2,
    baseFrequency: '0.038 0.011',
    numOctaves: 3,
    displacementScale: 46,
    clipInitial: 'polygon(50% 10%, 56% 44%, 90% 50%, 56% 56%, 50% 90%, 44% 56%, 10% 50%, 44% 44%)',
    clipFinal: 'polygon(50% 0%, 100% 0%, 100% 50%, 100% 100%, 50% 100%, 0% 100%, 0% 50%, 0% 0%)',
    maskGradient:
      'radial-gradient(ellipse at 56% 46%, rgba(157,78,221,0.34) 0%, rgba(60,19,115,0.22) 46%, transparent 82%)',
    spreadOrigins: [
      { x: '58%', y: '44%', scale: 1.25, delayMs: 0 },
      { x: '26%', y: '64%', scale: 0.9, delayMs: 85 },
      { x: '78%', y: '26%', scale: 0.9, delayMs: 150 },
    ],
    patternLabel: 'Dimensional Fracture',
  },
  breeze: {
    modeIndex: 3,
    baseFrequency: '0.011 0.056',
    numOctaves: 3,
    displacementScale: 36,
    clipInitial: 'polygon(0% 34%, 72% 18%, 100% 48%, 28% 72%)',
    clipFinal: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
    maskGradient:
      'linear-gradient(118deg, rgba(140,217,190,0.26) 0%, transparent 48%, rgba(140,217,190,0.14) 84%, transparent 100%)',
    spreadOrigins: [
      { x: '24%', y: '52%', scale: 1.15, delayMs: 0 },
      { x: '62%', y: '34%', scale: 1.1, delayMs: 75 },
      { x: '82%', y: '62%', scale: 0.95, delayMs: 140 },
    ],
    patternLabel: 'Aerodynamic Shear',
  },
  fire: {
    modeIndex: 4,
    baseFrequency: '0.022 0.036',
    numOctaves: 4,
    displacementScale: 54,
    clipInitial: 'polygon(22% 100%, 36% 46%, 52% 28%, 68% 48%, 80% 100%)',
    clipFinal: 'polygon(0% 100%, 0% 0%, 50% 0%, 100% 0%, 100% 100%)',
    maskGradient:
      'radial-gradient(ellipse at 52% 82%, rgba(255,100,46,0.38) 0%, rgba(124,30,11,0.24) 48%, transparent 85%)',
    spreadOrigins: [
      { x: '48%', y: '78%', scale: 1.3, delayMs: 0 },
      { x: '28%', y: '64%', scale: 1.0, delayMs: 95 },
      { x: '72%', y: '58%', scale: 1.05, delayMs: 165 },
    ],
    patternLabel: 'Thermal Heat Fracture',
  },
  velocity: {
    modeIndex: 5,
    baseFrequency: '0.007 0.078',
    numOctaves: 2,
    displacementScale: 42,
    clipInitial: 'polygon(36% 0%, 74% 0%, 56% 100%, 18% 100%)',
    clipFinal: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)',
    maskGradient:
      'linear-gradient(96deg, transparent 8%, rgba(121,207,255,0.28) 46%, transparent 74%)',
    spreadOrigins: [
      { x: '18%', y: '48%', scale: 1.25, delayMs: 0 },
      { x: '56%', y: '48%', scale: 1.15, delayMs: 65 },
      { x: '84%', y: '48%', scale: 1.05, delayMs: 120 },
    ],
    patternLabel: 'Kinetic Vector Slice',
  },
  health: {
    modeIndex: 6,
    baseFrequency: '0.019 0.019',
    numOctaves: 3,
    displacementScale: 34,
    clipInitial: 'polygon(30% 24%, 70% 24%, 82% 52%, 68% 80%, 32% 80%, 18% 52%)',
    clipFinal: 'polygon(0% 0%, 100% 0%, 100% 50%, 100% 100%, 0% 100%, 0% 50%)',
    maskGradient:
      'radial-gradient(circle at 46% 52%, rgba(232,76,104,0.3) 0%, rgba(16,120,85,0.22) 52%, transparent 82%)',
    spreadOrigins: [
      { x: '44%', y: '52%', scale: 1.2, delayMs: 0 },
      { x: '66%', y: '42%', scale: 1.0, delayMs: 110 },
      { x: '30%', y: '62%', scale: 0.9, delayMs: 200 },
    ],
    patternLabel: 'Harmonic Pulse Wave',
  },
  invin: {
    modeIndex: 7,
    baseFrequency: '0.024 0.024',
    numOctaves: 2,
    displacementScale: 24,
    clipInitial: 'polygon(50% 18%, 78% 34%, 78% 66%, 50% 82%, 22% 66%, 22% 34%)',
    clipFinal: 'polygon(50% 0%, 100% 0%, 100% 100%, 50% 100%, 0% 100%, 0% 0%)',
    maskGradient:
      'radial-gradient(circle at 50% 46%, rgba(230,187,85,0.3) 0%, rgba(123,132,148,0.18) 54%, transparent 82%)',
    spreadOrigins: [
      { x: '50%', y: '48%', scale: 1.15, delayMs: 0 },
      { x: '28%', y: '34%', scale: 0.95, delayMs: 80 },
      { x: '72%', y: '66%', scale: 0.95, delayMs: 150 },
    ],
    patternLabel: 'Aegis Lattice Projection',
  },
  ocean: {
    modeIndex: 8,
    baseFrequency: '0.015 0.023',
    numOctaves: 4,
    displacementScale: 48,
    clipInitial: 'polygon(14% 62%, 44% 38%, 74% 48%, 92% 72%, 62% 90%, 24% 86%)',
    clipFinal: 'polygon(0% 0%, 50% 0%, 100% 0%, 100% 100%, 50% 100%, 0% 100%)',
    maskGradient:
      'radial-gradient(ellipse at 52% 48%, rgba(40,125,217,0.34) 0%, rgba(11,54,99,0.26) 54%, transparent 88%)',
    spreadOrigins: [
      { x: '48%', y: '62%', scale: 1.28, delayMs: 0 },
      { x: '26%', y: '42%', scale: 1.0, delayMs: 100 },
      { x: '76%', y: '46%', scale: 1.05, delayMs: 180 },
    ],
    patternLabel: 'Abyssal Caustic Swell',
  },
};
