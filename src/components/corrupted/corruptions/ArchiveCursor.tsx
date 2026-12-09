import React, { useEffect, useRef } from 'react';

export type ArchiveCursorMode = 'default' | 'drag' | 'select' | 'inspect';

interface ArchiveCursorProps {
  active: boolean;
  mode: ArchiveCursorMode;
  targetName?: string | null;
  accentHex: string;
  disabled: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Archive-scoped custom cursor (§09):
 * States: default, drag, select, inspect ("OPEN CORRUPTION").
 * Automatically disabled on touch devices and reduced-motion mode.
 */
export const ArchiveCursor: React.FC<ArchiveCursorProps> = ({
  active,
  mode,
  targetName,
  accentHex,
  disabled,
  containerRef,
}) => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const posRef = useRef({ x: -200, y: -200, tx: -200, ty: -200 });

  useEffect(() => {
    if (disabled) return;
    const container = containerRef.current;
    if (!container) return;

    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      posRef.current.tx = e.clientX - rect.left;
      posRef.current.ty = e.clientY - rect.top;
      if (posRef.current.x < -100) {
        posRef.current.x = posRef.current.tx;
        posRef.current.y = posRef.current.ty;
      }
    };

    let rafId = 0;
    const tick = () => {
      const p = posRef.current;
      p.x += (p.tx - p.x) * 0.28;
      p.y += (p.ty - p.y) * 0.28;
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    container.addEventListener('pointermove', onMove, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      container.removeEventListener('pointermove', onMove);
    };
  }, [disabled, containerRef]);

  if (disabled || !active) return null;

  const isInspect = mode === 'inspect';
  const isSelect = mode === 'select';
  const isDrag = mode === 'drag';

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-40 -translate-x-1/2 -translate-y-1/2 will-change-transform"
    >
      <div className="-translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5">
        <div
          className="flex items-center justify-center border transition-[width,height,border-color,background-color] duration-150 ease-out"
          style={{
            width: isInspect ? 142 : isSelect ? 114 : isDrag ? 76 : 26,
            height: isInspect || isSelect ? 28 : isDrag ? 26 : 26,
            borderRadius: isInspect || isSelect || isDrag ? 2 : 999,
            borderColor: isInspect ? accentHex : 'rgba(241, 238, 245, 0.55)',
            backgroundColor: isInspect
              ? 'rgba(5, 5, 7, 0.92)'
              : isSelect || isDrag
                ? 'rgba(11, 9, 16, 0.88)'
                : 'transparent',
            boxShadow: isInspect ? `0 0 18px ${accentHex}44` : 'none',
          }}
        >
          {isInspect && (
            <span
              className="font-tight text-[10px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap"
              style={{ color: '#F1EEF5' }}
            >
              OPEN CORRUPTION
            </span>
          )}
          {isSelect && (
            <span className="font-tight text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F1EEF5] whitespace-nowrap px-2 truncate max-w-[110px]">
              {targetName ? `VIEW ${targetName}` : 'SELECT'}
            </span>
          )}
          {isDrag && (
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#F1EEF5]">
              &lt; DRAG &gt;
            </span>
          )}
          {!isInspect && !isSelect && !isDrag && (
            <span
              className="h-1 w-1 rounded-full"
              style={{ backgroundColor: accentHex }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
