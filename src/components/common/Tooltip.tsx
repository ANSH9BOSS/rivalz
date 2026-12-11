import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * Accessible dark obsidian tooltip with hover/focus triggers, Escape dismissal,
 * and automatic viewport boundary collision clamping.
 */
export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = 'top',
  className = '',
}) => {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const triggerRef = useRef<HTMLSpanElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !popupRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const popupRect = popupRef.current.getBoundingClientRect();
    const margin = 8;

    let left = triggerRect.left + triggerRect.width / 2 - popupRect.width / 2;
    left = Math.max(
      margin,
      Math.min(window.innerWidth - popupRect.width - margin, left),
    );

    let top =
      side === 'bottom'
        ? triggerRect.bottom + 8
        : triggerRect.top - popupRect.height - 8;

    if (side === 'top' && top < margin) {
      top = triggerRect.bottom + 8;
    } else if (
      side === 'bottom' &&
      top + popupRect.height > window.innerHeight - margin
    ) {
      top = Math.max(margin, triggerRect.top - popupRect.height - 8);
    }

    setCoords({ left: Math.round(left), top: Math.round(top) });
  }, [open, side, content]);

  if (!content) {
    return <>{children}</>;
  }

  return (
    <span
      ref={triggerRef}
      className={`relative inline-flex items-center ${className}`}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <div
          ref={popupRef}
          id={tooltipId}
          role="tooltip"
          style={{
            left: `${coords.left}px`,
            top: `${coords.top}px`,
          }}
          className="pointer-events-none fixed z-[110] max-w-[260px] border border-white/15 bg-[#0A090F] px-2.5 py-1.5 font-mono text-[10px] leading-snug text-[#EAE6F2] shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
        >
          {content}
        </div>
      )}
    </span>
  );
};
