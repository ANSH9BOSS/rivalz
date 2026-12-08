import React from 'react';
import { motion } from 'motion/react';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { usePerformance } from '../../engine/performance/PerformanceContext';

interface RivalzWordmarkProps {
  animated?: boolean;
  className?: string;
  size?: 'hero' | 'section' | 'loader';
}

const LETTERS = ['R', 'I', 'V', 'A', 'L', 'Z'] as const;

export const RivalzWordmark: React.FC<RivalzWordmarkProps> = ({
  animated = true,
  className = '',
  size = 'hero',
}) => {
  const { capabilities } = usePerformance();
  const shouldAnimate = animated && !capabilities.reducedMotion;
  const spec = MOTION_PERSONALITIES.experimental;

  const sizeClass =
    size === 'hero'
      ? 'text-[clamp(4.5rem,17vw,14.5rem)] leading-[0.84] tracking-[-0.03em]'
      : size === 'loader'
        ? 'text-[clamp(3rem,10vw,6.5rem)] leading-[0.9] tracking-[0.04em]'
        : 'text-[clamp(2.5rem,6vw,5rem)] leading-[0.9] tracking-[-0.02em]';

  return (
    <span
      className={`inline-flex items-baseline font-display font-extrabold uppercase select-none ${sizeClass} ${className}`}
      aria-label="RIVALZ"
    >
      {LETTERS.map((char, idx) => {
        const isAccent = idx === LETTERS.length - 1;
        if (!shouldAnimate) {
          return (
            <span
              key={char + idx}
              className="inline-block"
              style={{
                color: isAccent ? 'var(--theme-accent-soft)' : '#F5F5F5',
              }}
            >
              {char}
            </span>
          );
        }

        return (
          <span key={char + idx} className="inline-block overflow-hidden align-bottom">
            <motion.span
              className="inline-block will-change-transform"
              initial={{ y: '108%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{
                duration: spec.duration.base,
                ease: spec.ease,
                delay: idx * spec.stagger,
              }}
              style={{
                color: isAccent ? 'var(--theme-accent-soft)' : '#F5F5F5',
              }}
            >
              {char}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
};
