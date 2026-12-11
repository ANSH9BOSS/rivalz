import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { bindInteractiveDisplayHeading } from '../../engine/interaction/InteractiveTypographyController';
import { globalMotionDirector } from '../../engine/motion/GlobalMotionDirector';
import { clamp } from '../../engine/motion/MotionQualityMath';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import type { MotionPersonality } from '../../types/brand';

interface EditorialRevealProps {
  children: React.ReactNode;
  personality?: MotionPersonality;
  delay?: number;
  className?: string;
  /** Enables automatic staggered fragmentation when leaving the route. */
  fragmentOnExit?: boolean;
}

export const EditorialReveal: React.FC<EditorialRevealProps> = ({
  children,
  personality = 'luxury',
  delay = 0,
  className = '',
  fragmentOnExit = false,
}) => {
  const { capabilities } = usePerformance();
  const spec = MOTION_PERSONALITIES[personality];

  if (capabilities.reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      className={`overflow-hidden ${className}`}
      {...(fragmentOnExit ? { 'data-motion-fragment-text': 'true' } : {})}
    >
      <motion.div
        initial={{ y: '28px', opacity: 0, clipPath: 'inset(0 0 100% 0)' }}
        whileInView={{ y: '0px', opacity: 1, clipPath: 'inset(0 0 0% 0)' }}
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

interface CharacterRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  personality?: MotionPersonality;
  splitBy?: 'char' | 'word';
  delay?: number;
  staggerSec?: number;
  className?: string;
  fragmentOnExit?: boolean;
  interactiveDisplay?: boolean;
}

/**
 * CharacterReveal — Staggered character-level / word-level editorial display reveal.
 * Separates cleanly into fragments on route exit when `fragmentOnExit` is enabled.
 * Strictly designed for display headings & short labels (never long body paragraphs).
 */
export const CharacterReveal: React.FC<CharacterRevealProps> = ({
  text,
  as = 'h1',
  personality = 'luxury',
  splitBy = 'word',
  delay = 0,
  staggerSec = 0.028,
  className = '',
  fragmentOnExit = true,
  interactiveDisplay = true,
}) => {
  const { capabilities } = usePerformance();
  const spec = MOTION_PERSONALITIES[personality];
  const headingRef = useRef<HTMLElement>(null);
  const Tag = as;

  const isHeadingTag = as === 'h1' || as === 'h2' || as === 'h3';

  useEffect(() => {
    if (!interactiveDisplay || !isHeadingTag || !headingRef.current) return;
    if (capabilities.reducedMotion || capabilities.isTouchDevice) return;
    return bindInteractiveDisplayHeading(headingRef.current);
  }, [
    interactiveDisplay,
    isHeadingTag,
    capabilities.reducedMotion,
    capabilities.isTouchDevice,
  ]);

  const tokens = useMemo(() => {
    if (splitBy === 'char') {
      return text.split('').map((ch) => (ch === ' ' ? '\u00A0' : ch));
    }
    return text.split(' ');
  }, [text, splitBy]);

  if (capabilities.reducedMotion) {
    return <Tag className={className}>{text}</Tag>;
  }

  return (
    <Tag
      ref={headingRef as React.RefObject<HTMLHeadingElement>}
      className={className}
      aria-label={text}
      {...(fragmentOnExit ? { 'data-motion-fragment-text': 'true' } : {})}
      {...(interactiveDisplay && isHeadingTag
        ? { 'data-interactive-typo': 'true' }
        : {})}
    >
      {tokens.map((tok, idx) => (
        <span
          key={`${idx}-${tok}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-top py-[0.08em] -my-[0.08em] px-[0.04em] -mx-[0.04em]"
          style={
            splitBy === 'word' && idx < tokens.length - 1
              ? { marginRight: '0.28em' }
              : undefined
          }
        >
          <motion.span
            data-motion-glyph="true"
            className="inline-block will-change-transform"
            initial={{ y: '108%', opacity: 0, letterSpacing: '0.06em' }}
            whileInView={{ y: '0%', opacity: 1, letterSpacing: 'inherit' }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{
              duration: spec.duration.base,
              delay: delay + idx * staggerSec,
              ease: spec.ease,
            }}
          >
            {tok}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
};

interface KineticDisplayHeadingProps {
  children: React.ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
  maxTrackingShiftPx?: number;
  fragmentOnExit?: boolean;
}

/**
 * KineticDisplayHeading — Pointer-proximity, tracking & scroll-velocity responsive
 * display heading driven through GlobalMotionDirector with zero React re-renders.
 */
export const KineticDisplayHeading: React.FC<KineticDisplayHeadingProps> = ({
  children,
  className = '',
  as = 'h2',
  maxTrackingShiftPx = 2.0,
  fragmentOnExit = true,
}) => {
  const { capabilities } = usePerformance();
  const elRef = useRef<HTMLHeadingElement>(null);
  const Tag = as;

  useEffect(() => {
    if (capabilities.reducedMotion || capabilities.isTouchDevice) return;
    if (!elRef.current) return;
    return bindInteractiveDisplayHeading(elRef.current, {
      maxTrackingShiftPx,
    });
  }, [capabilities.reducedMotion, capabilities.isTouchDevice, maxTrackingShiftPx]);

  useEffect(() => {
    if (capabilities.reducedMotion || capabilities.isTouchDevice) return;
    let lastApplied = 0;

    return globalMotionDirector.subscribeTick((_dt, _t, _ptr, scroll) => {
      const node = elRef.current;
      if (!node) return;
      const target = clamp(Math.abs(scroll.normalizedVelocity), 0, 1);
      if (Math.abs(target - lastApplied) < 0.004 && target === 0) return;
      lastApplied = target;
      if (target < 0.02) return;
      const shiftPx = target * maxTrackingShiftPx;
      node.style.letterSpacing = shiftPx > 0.02 ? `${shiftPx.toFixed(2)}px` : '';
    });
  }, [capabilities.reducedMotion, capabilities.isTouchDevice, maxTrackingShiftPx]);

  return (
    <Tag
      ref={elRef}
      className={`will-change-transform ${className}`}
      data-interactive-typo="true"
      {...(fragmentOnExit ? { 'data-motion-fragment-text': 'true' } : {})}
    >
      {children}
    </Tag>
  );
};
