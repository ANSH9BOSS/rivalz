import React, { useEffect, useRef, useState } from 'react';
import type { CursorState } from '../../types/brand';
import { usePerformance } from '../performance/PerformanceContext';
import { useCursor } from './CursorContext';

const CURSOR_STATE_SELECTOR = '[data-cursor]';

export const ExperimentalCursor: React.FC = () => {
  const { capabilities } = usePerformance();
  const { cursorState, setCursorState } = useCursor();
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  const enabled = !capabilities.isTouchDevice && !capabilities.reducedMotion;

  useEffect(() => {
    if (!enabled) {
      document.documentElement.classList.remove('rivalz-custom-cursor');
      return;
    }

    document.documentElement.classList.add('rivalz-custom-cursor');

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.5;
    let currentX = targetX;
    let currentY = targetY;
    let rafId = 0;

    const resolveCursorFromTarget = (el: EventTarget | null) => {
      if (!(el instanceof Element)) return;
      const customTarget = el.closest(CURSOR_STATE_SELECTOR);
      if (customTarget) {
        const stateAttr = customTarget.getAttribute('data-cursor') as CursorState | null;
        if (stateAttr) {
          setCursorState(stateAttr, null);
          return;
        }
      }
      const interactive = el.closest('a, button, [role="button"]');
      if (interactive) {
        setCursorState(interactive.tagName === 'A' ? 'textLink' : 'clickable', null);
        return;
      }
      setCursorState('default', null);
    };

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      setVisible(true);
      resolveCursorFromTarget(e.target);
    };

    const onPointerLeave = () => setVisible(false);

    const tick = () => {
      currentX += (targetX - currentX) * 0.22;
      currentY += (targetY - currentY) * 0.22;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.documentElement.classList.remove('rivalz-custom-cursor');
    };
  }, [enabled, setCursorState]);

  if (!enabled) return null;

  const isExpanded = cursorState !== 'default';
  const isArtwork = cursorState === 'artwork3d';
  const isDraggable = cursorState === 'draggable';
  const isCopy = cursorState === 'copy';
  const isMenuNav = cursorState === 'navigation';

  const size = isArtwork
    ? 44
    : isDraggable || isCopy || isMenuNav
      ? 38
      : isExpanded
        ? 34
        : 22;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[90]"
      aria-hidden="true"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 160ms ease' }}
    >
      <div
        ref={ringRef}
        className="fixed top-0 left-0 flex items-center justify-center rounded-full border transition-[width,height,margin,border-color,background-color] duration-150 ease-out"
        style={{
          width: size,
          height: size,
          marginLeft: -size / 2,
          marginTop: -size / 2,
          borderColor:
            isArtwork || isCopy
              ? '#9B1DF5'
              : isExpanded
                ? 'rgba(245, 245, 245, 0.58)'
                : 'rgba(245, 245, 245, 0.22)',
          backgroundColor: isCopy ? 'rgba(155, 29, 245, 0.12)' : 'transparent',
        }}
      >
        {isCopy && (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <rect x="4" y="4" width="6.5" height="6.5" stroke="#F5F5F5" strokeWidth="1.2" />
            <path d="M8 2H2V8" stroke="#DEB0FA" strokeWidth="1.2" />
          </svg>
        )}
        {isMenuNav && (
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M3 9L9 3M9 3H4.5M9 3V7.5" stroke="#F5F5F5" strokeWidth="1.25" />
          </svg>
        )}
        {isDraggable && (
          <svg width="14" height="10" viewBox="0 0 14 10" fill="none">
            <path d="M4 2L1 5L4 8M10 2L13 5L10 8" stroke="#F5F5F5" strokeWidth="1.2" />
          </svg>
        )}
      </div>
      <div
        ref={dotRef}
        className="fixed top-0 left-0 -ml-[2px] -mt-[2px] h-[4px] w-[4px] rounded-full bg-[#F5F5F5]"
      />
    </div>
  );
};
