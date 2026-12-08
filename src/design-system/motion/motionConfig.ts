import type { MotionPersonality } from '../../types/brand';

export interface MotionSpec {
  id: MotionPersonality;
  label: string;
  description: string;
  ease: readonly [number, number, number, number];
  gsapEase: string;
  duration: {
    fast: number;
    base: number;
    slow: number;
  };
  stagger: number;
  spring: {
    stiffness: number;
    damping: number;
    mass: number;
  };
}

export const MOTION_PERSONALITIES: Record<MotionPersonality, MotionSpec> = {
  luxury: {
    id: 'luxury',
    label: 'Luxury Motion',
    description: 'Slow, smooth, controlled architectural pacing for editorial statements.',
    ease: [0.16, 1, 0.3, 1],
    gsapEase: 'power3.out',
    duration: {
      fast: 0.45,
      base: 0.85,
      slow: 1.35,
    },
    stagger: 0.08,
    spring: {
      stiffness: 110,
      damping: 22,
      mass: 1.1,
    },
  },
  competitive: {
    id: 'competitive',
    label: 'Competitive Motion',
    description: 'Fast, responsive, directional settles for actions and interactive controls.',
    ease: [0.22, 1, 0.36, 1],
    gsapEase: 'power4.out',
    duration: {
      fast: 0.14,
      base: 0.24,
      slow: 0.42,
    },
    stagger: 0.035,
    spring: {
      stiffness: 340,
      damping: 28,
      mass: 0.75,
    },
  },
  experimental: {
    id: 'experimental',
    label: 'Experimental Motion',
    description: 'Physics-inspired material transformations, distortion, and spatial depth.',
    ease: [0.65, 0, 0.35, 1],
    gsapEase: 'expo.inOut',
    duration: {
      fast: 0.32,
      base: 0.7,
      slow: 1.15,
    },
    stagger: 0.055,
    spring: {
      stiffness: 180,
      damping: 18,
      mass: 1.0,
    },
  },
};

export function getMotionTransition(
  personality: MotionPersonality,
  speed: 'fast' | 'base' | 'slow' = 'base',
  reducedMotion = false,
) {
  if (reducedMotion) {
    return { duration: 0.01 };
  }
  const spec = MOTION_PERSONALITIES[personality];
  return {
    duration: spec.duration[speed],
    ease: spec.ease,
  };
}
