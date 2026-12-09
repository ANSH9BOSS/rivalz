import React, { useEffect, useRef, useState } from 'react';
import type { CursorState } from '../../types/brand';
import { usePerformance } from '../performance/PerformanceContext';
import { useCursor } from './CursorContext';

const CURSOR_STATE_SELECTOR = '[data-cursor]';

type NormalizedCursorState =
  | 'default'
  | 'navigation'
  | 'explore'
  | 'drag'
  | 'inspect'
  | 'copy'
  | 'close';

function normalizeCursorState(raw: CursorState): NormalizedCursorState {
  switch (raw) {
    case 'clickable':
    case 'textLink':
    case 'navigation':
      return 'navigation';
    case 'explore':
      return 'explore';
    case 'draggable':
    case 'drag':
      return 'drag';
    case 'artwork3d':
    case 'inspect':
      return 'inspect';
    case 'copy':
      return 'copy';
    case 'close':
      return 'close';
    default:
      return 'default';
  }
}

export const ExperimentalCursor: React.FC = () => {
  const { capabilities } = usePerformance();
  const { cursorState, cursorLabel, setCursorState } = useCursor();
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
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
        const stateAttr = customTarget.getAttribute(
          'data-cursor',
        ) as CursorState | null;
        const labelAttr = customTarget.getAttribute('data-cursor-label');
        if (stateAttr) {
          setCursorState(stateAttr, labelAttr || null);
          return;
        }
      }

      const interactive = el.closest('a, button, [role="button"]');
      if (interactive) {
        const labelAttr = interactive.getAttribute('data-cursor-label');
        setCursorState('navigation', labelAttr || null);
        return;
      }

      setCursorState('default', null);
    };

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      const inArchiveZone =
        e.target instanceof Element &&
        Boolean(e.target.closest('[data-archive-cursor-zone="true"]'));
      setVisible(!inArchiveZone);
      if (!inArchiveZone) {
        resolveCursorFromTarget(e.target);
      }
    };

    const onPointerLeave = () => setVisible(false);

    const tick = () => {
      currentX += (targetX - currentX) * 0.24;
      currentY += (targetY - currentY) * 0.24;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetX.toFixed(1)}px, ${targetY.toFixed(1)}px, 0)`;
      }
      if (labelRef.current) {
        labelRef.current.style.transform = `translate3d(${(currentX + 20).toFixed(1)}px, ${(currentY + 14).toFixed(1)}px, 0)`;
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

  const mode = normalizeCursorState(cursorState);
  const isExpanded = mode !== 'default';

  const size =
    mode === 'inspect'
      ? 38
      : mode === 'explore' || mode === 'drag' || mode === 'copy'
        ? 34
        : mode === 'navigation' || mode === 'close'
          ? 30
          : 20;

  const borderColor =
    mode === 'inspect' || mode === 'copy'
      ? '#9B1DF5'
      : mode === 'explore'
        ? '#C084FC'
        : mode === 'close'
          ? '#F4F2F7'
          : isExpanded
            ? 'rgba(244, 242, 247, 0.58)'
            : 'rgba(244, 242, 247, 0.22)';

  const compactLabel =
    cursorLabel ||
    (mode === 'inspect'
      ? 'Inspect'
      : mode === 'explore'
        ? 'Explore'
        : mode === 'drag'
          ? 'Drag'
          : mode === 'close'
            ? 'Close'
            : null);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[105]"
      aria-hidden="true"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 150ms ease' }}
    >
      <div
        ref={ringRef}
        className="fixed top-0 left-0 flex items-center justify-center rounded-full border transition-[width,height,margin,border-color,background-color] duration-150 ease-out will-change-transform"
        style={{
          width: size,
          height: size,
          marginLeft: -size / 2,
          marginTop: -size / 2,
          borderColor,
          backgroundColor:
            mode === 'copy'
              ? 'rgba(155, 29, 245, 0.14)'
              : mode === 'inspect'
                ? 'rgba(155, 29, 245, 0.08)'
                : 'transparent',
        }}
      >
        {mode === 'copy' && (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <rect x="4" y="4" width="6.5" height="6.5" stroke="#F5F5F5" strokeWidth="1.2" />
            <path d="M8 2H2V8" stroke="#DEB0FA" strokeWidth="1.2" />
          </svg>
        )}
        {mode === 'navigation' && (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M3 9L9 3M9 3H4.5M9 3V7.5" stroke="#F5F5F5" strokeWidth="1.25" />
          </svg>
        )}
        {mode === 'drag' && (
          <svg width="12" height="9" viewBox="0 0 14 10" fill="none">
            <path d="M4 2L1 5L4 8M10 2L13 5L10 8" stroke="#F5F5F5" strokeWidth="1.2" />
          </svg>
        )}
        {mode === 'close' && (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="#F5F5F5" strokeWidth="1.25" />
          </svg>
        )}
        {(mode === 'inspect' || mode === 'explore') && (
          <span className="h-1 w-1 rounded-full bg-[#C084FC]" />
        )}
      </div>

      <div
        ref={dotRef}
        className="fixed top-0 left-0 -ml-[1.5px] -mt-[1.5px] h-[3px] w-[3px] rounded-full bg-[#F5F5F5] will-change-transform"
      />

      {compactLabel && (
        <div
          ref={labelRef}
          className="fixed top-0 left-0 border border-white/[0.16] bg-[#08070B]/92 px-2 py-0.5 font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[#F4F2F7] whitespace-nowrap will-change-transform"
        >
          {compactLabel}
        </div>
      )}
    </div>
  );
};
