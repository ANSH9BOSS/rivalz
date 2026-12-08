import React from 'react';
import { motion } from 'motion/react';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import type { TransitionKind } from '../../types/brand';

interface RouteTransitionShellProps {
  routeKey: string;
  transitionKind: TransitionKind;
  children: React.ReactNode;
}

interface TransitionRecipe {
  initial: Record<string, string | number>;
  animate: Record<string, string | number>;
  exit: Record<string, string | number>;
  duration: number;
  ease: readonly [number, number, number, number];
  accentColor?: string;
}

const TRANSITION_RECIPES: Record<TransitionKind, TransitionRecipe> = {
  home: {
    initial: { opacity: 0, scale: 0.985 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 1.01 },
    duration: 0.38,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  concepts: {
    initial: { opacity: 0, clipPath: 'inset(6% 0% 6% 0%)', y: 12 },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', y: 0 },
    exit: { opacity: 0, y: -10 },
    duration: 0.36,
    ease: MOTION_PERSONALITIES.experimental.ease,
    accentColor: '#9B1DF5',
  },
  corrupted: {
    initial: { opacity: 0, clipPath: 'inset(8% 0% 8% 0%)', y: 12 },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', y: 0 },
    exit: { opacity: 0, y: -10 },
    duration: 0.38,
    ease: MOTION_PERSONALITIES.experimental.ease,
    accentColor: '#9B1DF5',
  },
  ranked: {
    initial: { opacity: 0, clipPath: 'inset(0% 100% 0% 0%)' },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' },
    exit: { opacity: 0, x: -16 },
    duration: 0.34,
    ease: MOTION_PERSONALITIES.competitive.ease,
    accentColor: '#D4B872',
  },
  weapons: {
    initial: { opacity: 0, clipPath: 'inset(0% 0% 100% 0%)' },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' },
    exit: { opacity: 0, y: -14 },
    duration: 0.34,
    ease: MOTION_PERSONALITIES.competitive.ease,
    accentColor: '#D94136',
  },
  rules: {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
    duration: 0.32,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  'kit-rules': {
    initial: { opacity: 0, clipPath: 'inset(0% 100% 0% 0%)', x: 18 },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', x: 0 },
    exit: { opacity: 0, x: -16 },
    duration: 0.32,
    ease: MOTION_PERSONALITIES.competitive.ease,
    accentColor: '#DF38FA',
  },
  recipes: {
    // Stepped voxel-inspired block reveal
    initial: {
      opacity: 0,
      clipPath:
        'polygon(0% 12%, 25% 12%, 25% 0%, 50% 0%, 50% 12%, 75% 12%, 75% 0%, 100% 0%, 100% 100%, 0% 100%)',
      y: 16,
    },
    animate: {
      opacity: 1,
      clipPath:
        'polygon(0% 0%, 25% 0%, 25% 0%, 50% 0%, 50% 0%, 75% 0%, 75% 0%, 100% 0%, 100% 100%, 0% 100%)',
      y: 0,
    },
    exit: { opacity: 0, y: -10 },
    duration: 0.38,
    ease: MOTION_PERSONALITIES.experimental.ease,
    accentColor: '#9B1DF5',
  },
  status: {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -6 },
    duration: 0.24,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  support: {
    initial: { opacity: 0, clipPath: 'inset(0% 0% 18% 0%)', y: 16 },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', y: 0 },
    exit: { opacity: 0, y: -10 },
    duration: 0.32,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  luxury: {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
    duration: 0.34,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  competitive: {
    initial: { opacity: 0, x: 16 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -12 },
    duration: 0.28,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  experimental: {
    initial: { opacity: 0, clipPath: 'inset(5% 0% 5% 0%)' },
    animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' },
    exit: { opacity: 0 },
    duration: 0.36,
    ease: MOTION_PERSONALITIES.experimental.ease,
  },
  dashboard: {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0 },
    duration: 0.18,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
};

export const RouteTransitionShell: React.FC<RouteTransitionShellProps> = ({
  routeKey,
  transitionKind,
  children,
}) => {
  const { capabilities } = usePerformance();

  if (capabilities.reducedMotion) {
    return <div key={routeKey}>{children}</div>;
  }

  const recipe = TRANSITION_RECIPES[transitionKind] || TRANSITION_RECIPES.luxury;

  return (
    <motion.div
      key={routeKey}
      initial={recipe.initial}
      animate={recipe.animate}
      exit={recipe.exit}
      transition={{
        duration: recipe.duration,
        ease: recipe.ease,
      }}
      className="relative"
    >
      {recipe.accentColor && (
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 1, opacity: 0.45 }}
          animate={{ scaleX: 0, opacity: 0 }}
          transition={{ duration: recipe.duration + 0.12, ease: recipe.ease }}
          className="pointer-events-none fixed inset-x-0 top-16 h-[1.5px] z-50 origin-left"
          style={{ backgroundColor: recipe.accentColor }}
        />
      )}
      {children}
    </motion.div>
  );
};
