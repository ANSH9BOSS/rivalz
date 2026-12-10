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

interface ContentRevealSpec {
  initial: Record<string, string | number>;
  animate: Record<string, string | number>;
  duration: number;
  ease: readonly [number, number, number, number];
}

const CONTENT_REVEALS: Record<TransitionKind, ContentRevealSpec> = {
  home: {
    initial: { opacity: 0, scale: 0.992 },
    animate: { opacity: 1, scale: 1 },
    duration: 0.36,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  concepts: {
    initial: {
      opacity: 0,
      y: 12,
      clipPath: 'polygon(0 0, 100% 0, 100% 92%, 0 92%)',
    },
    animate: {
      opacity: 1,
      y: 0,
      clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
    },
    duration: 0.38,
    ease: MOTION_PERSONALITIES.experimental.ease,
  },
  corrupted: {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    duration: 0.36,
    ease: MOTION_PERSONALITIES.experimental.ease,
  },
  ranked: {
    initial: { opacity: 0, x: 14 },
    animate: { opacity: 1, x: 0 },
    duration: 0.3,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  weapons: {
    initial: { opacity: 0, scale: 0.995 },
    animate: { opacity: 1, scale: 1 },
    duration: 0.32,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  rules: {
    initial: {
      opacity: 0,
      y: 10,
      clipPath: 'inset(0 0 8% 0)',
    },
    animate: {
      opacity: 1,
      y: 0,
      clipPath: 'inset(0 0 0% 0)',
    },
    duration: 0.36,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  'kit-rules': {
    initial: {
      opacity: 0,
      x: 14,
      clipPath: 'inset(0 6% 0 0)',
    },
    animate: {
      opacity: 1,
      x: 0,
      clipPath: 'inset(0 0% 0 0)',
    },
    duration: 0.34,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  recipes: {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    duration: 0.34,
    ease: MOTION_PERSONALITIES.experimental.ease,
  },
  status: {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    duration: 0.22,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  support: {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    duration: 0.3,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  luxury: {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    duration: 0.32,
    ease: MOTION_PERSONALITIES.luxury.ease,
  },
  competitive: {
    initial: { opacity: 0, x: 12 },
    animate: { opacity: 1, x: 0 },
    duration: 0.26,
    ease: MOTION_PERSONALITIES.competitive.ease,
  },
  experimental: {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    duration: 0.32,
    ease: MOTION_PERSONALITIES.experimental.ease,
  },
  dashboard: {
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    duration: 0.16,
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

  const recipe = CONTENT_REVEALS[transitionKind] || CONTENT_REVEALS.luxury;

  return (
    <motion.div
      key={routeKey}
      initial={recipe.initial}
      animate={recipe.animate}
      transition={{
        duration: recipe.duration,
        ease: recipe.ease,
      }}
      className="relative"
    >
      {children}
    </motion.div>
  );
};
