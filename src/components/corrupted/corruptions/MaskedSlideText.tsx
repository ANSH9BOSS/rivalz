import React, { useEffect, useRef, useState } from 'react';

interface MaskedSlideTextProps {
  textKey: string | number;
  direction: 1 | -1;
  reducedMotion?: boolean;
  className?: string;
  children: React.ReactNode;
}

const MASK_DURATION_MS = 220;
const MASK_EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

interface SlideSlot {
  key: string | number;
  node: React.ReactNode;
  phase: 'settled' | 'entering' | 'exiting';
  direction: 1 | -1;
}

/**
 * Masked editorial typography transition (§13):
 * - Overflow-hidden mask
 * - Previous text moves out in navigation direction
 * - New text moves into position from opposite side
 * - Old text removed after animation completion
 */
export const MaskedSlideText: React.FC<MaskedSlideTextProps> = ({
  textKey,
  direction,
  reducedMotion = false,
  className = '',
  children,
}) => {
  const [slots, setSlots] = useState<SlideSlot[]>([
    { key: textKey, node: children, phase: 'settled', direction },
  ]);

  const containerRef = useRef<HTMLDivElement>(null);
  const prevKeyRef = useRef<string | number>(textKey);
  const latestChildrenRef = useRef<React.ReactNode>(children);
  const timerRef = useRef<number | null>(null);
  const raf1Ref = useRef<number | null>(null);

  latestChildrenRef.current = children;

  const cancelScheduled = () => {
    if (raf1Ref.current !== null) {
      cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  // Trigger directional masked transition strictly when textKey changes
  useEffect(() => {
    if (prevKeyRef.current === textKey) return;
    prevKeyRef.current = textKey;

    cancelScheduled();

    const nextNode = latestChildrenRef.current;

    if (reducedMotion) {
      setSlots([{ key: textKey, node: nextNode, phase: 'settled', direction }]);
      return;
    }

    setSlots((prev) => {
      const currentVisible =
        prev.find((s) => s.phase !== 'exiting') ?? prev[0];
      if (!currentVisible) {
        return [{ key: textKey, node: nextNode, phase: 'settled', direction }];
      }
      // Put active entering slot first so assistive tech & selectors match active text immediately
      return [
        {
          key: textKey,
          node: nextNode,
          phase: 'entering',
          direction,
        },
        {
          ...currentVisible,
          phase: 'exiting',
          direction,
        },
      ];
    });

    raf1Ref.current = requestAnimationFrame(() => {
      raf1Ref.current = null;
      // Flush initial entering transform layout synchronously so single-rAF transition triggers smoothly
      void containerRef.current?.offsetHeight;
      setSlots((prev) =>
        prev.map((slot) =>
          slot.phase === 'entering' ? { ...slot, phase: 'settled' } : slot,
        ),
      );
    });

    timerRef.current = window.setTimeout(() => {
      setSlots((prev) => prev.filter((s) => s.phase !== 'exiting'));
      timerRef.current = null;
    }, MASK_DURATION_MS + 40);
  }, [textKey, direction, reducedMotion]);

  // Keep active slot's React node fresh without interrupting any active rAF slide
  useEffect(() => {
    setSlots((prev) =>
      prev.map((slot) =>
        slot.key === textKey && slot.phase !== 'exiting'
          ? { ...slot, node: children }
          : slot,
      ),
    );
  }, [children, textKey]);

  useEffect(() => {
    return () => {
      cancelScheduled();
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative overflow-hidden py-1 -my-1 px-1 -mx-1 ${className}`}>
      {slots.map((slot) => {
        const isExiting = slot.phase === 'exiting';
        const isEntering = slot.phase === 'entering';

        // direction +1 (advancing right): old exits left (-108%), new enters from right (+108%)
        // direction -1 (moving left): old exits right (+108%), new enters from left (-108%)
        const translatePercent = isExiting
          ? slot.direction * -108
          : isEntering
            ? slot.direction * 108
            : 0;

        return (
          <div
            key={`${slot.key}-${isExiting ? 'out' : 'in'}`}
            aria-hidden={isExiting || undefined}
            data-slot-phase={slot.phase}
            className={isExiting ? 'absolute inset-0 pointer-events-none' : 'relative'}
            style={{
              transform: `translate3d(${translatePercent}%, 0, 0)`,
              transition: isEntering
                ? 'none'
                : `transform ${MASK_DURATION_MS}ms ${MASK_EASING}`,
              willChange: 'transform',
            }}
          >
            {slot.node}
          </div>
        );
      })}
    </div>
  );
};
