import React from 'react';
import { motion } from 'motion/react';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import type { MotionPersonality } from '../../types/brand';

interface EditorialRevealProps {
  children: React.ReactNode;
  personality?: MotionPersonality;
  delay?: number;
  className?: string;
}

export const EditorialReveal: React.FC<EditorialRevealProps> = ({
  children,
  personality = 'luxury',
  delay = 0,
  className = '',
}) => {
  const { capabilities } = usePerformance();
  const spec = MOTION_PERSONALITIES[personality];

  if (capabilities.reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: '28px', opacity: 0 }}
        whileInView={{ y: '0px', opacity: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{
          duration: spec.duration.base,
          ease: spec.ease,
          delay,
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};
