import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAudio } from '../../engine/audio/AudioContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import type { CursorState } from '../../types/brand';

export type ButtonVariant =
  | 'primary'
  | 'outlined'
  | 'textLink'
  | 'icon'
  | 'nav'
  | 'dashboard';

interface BaseButtonProps {
  variant?: ButtonVariant;
  cursor?: CursorState;
  cursorLabel?: string;
  to?: string;
  href?: string;
  external?: boolean;
  active?: boolean;
  magnetic?: boolean;
  className?: string;
  children: React.ReactNode;
}

type ButtonProps = BaseButtonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>;

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'relative overflow-hidden bg-[#8429E8] text-[#F4F2F7] hover:bg-[#7522D4] px-6 py-3 text-sm font-semibold tracking-[0.015em] border border-[#8429E8] hover:border-[#A855F7] transition-colors duration-200 min-h-[44px]',
  outlined:
    'relative overflow-hidden bg-transparent text-[#F4F2F7] border border-[#F4F2F7]/22 hover:border-[#A855F7] hover:bg-[#121017]/75 px-6 py-3 text-sm font-medium tracking-[0.015em] transition-colors duration-200 min-h-[44px]',
  textLink:
    'bg-transparent text-[#A4A0AC] hover:text-[#F4F2F7] px-1 py-1.5 text-sm font-medium transition-colors duration-200 min-h-[40px]',
  icon:
    'inline-flex items-center justify-center bg-[#121017] text-[#A4A0AC] hover:text-[#F4F2F7] hover:border-[#F4F2F7]/28 border border-[#F4F2F7]/12 w-10 h-10 transition-colors duration-200',
  nav:
    'bg-transparent text-sm font-medium transition-colors duration-200 px-2 py-2 min-h-[40px]',
  dashboard:
    'inline-flex items-center justify-center bg-[#121017] text-[#F4F2F7] hover:bg-[#191622] border border-white/12 px-3.5 py-2 text-xs font-medium rounded-md transition-colors duration-150 min-h-[38px]',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  cursor = 'clickable',
  cursorLabel,
  to,
  href,
  external,
  active = false,
  magnetic,
  className = '',
  children,
  onClick,
  onMouseEnter,
  ...rest
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { navigateWithTransition } = useRouteTransition();
  const elRef = useRef<HTMLElement>(null);

  const enableMagnetic =
    (magnetic ?? (variant === 'primary' || variant === 'outlined')) &&
    !capabilities.isTouchDevice &&
    !capabilities.reducedMotion;

  const handleMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
    playSfx('hover');
    onMouseEnter?.(e as React.MouseEvent<HTMLButtonElement>);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!enableMagnetic || !elRef.current) return;
    const rect = elRef.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2);
    const tx = Math.max(-4.5, Math.min(4.5, relX * 4.5));
    const ty = Math.max(-3.5, Math.min(3.5, relY * 3.5));
    elRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
  };

  const handlePointerLeave = () => {
    if (!elRef.current) return;
    elRef.current.style.transform = 'translate3d(0, 0, 0)';
  };

  const handleButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSfx('click');
    onClick?.(e);
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      !to ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    playSfx('click');
    navigateWithTransition(to);
  };

  const sharedClasses = `inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 select-none rivalz-focus will-change-transform ${
    capabilities.reducedMotion
      ? ''
      : 'active:scale-[0.985] transition-[transform,colors,border-color,background-color] duration-200 ease-out'
  } ${VARIANT_CLASSES[variant]} ${active ? 'text-[#F4F2F7]' : ''} ${className}`;

  const dataAttrs = {
    'data-cursor': cursor,
    ...(cursorLabel ? { 'data-cursor-label': cursorLabel } : {}),
  };

  if (to) {
    return (
      <Link
        ref={elRef as React.RefObject<HTMLAnchorElement>}
        to={to}
        className={sharedClasses}
        onMouseEnter={handleMouseEnter}
        onPointerMove={enableMagnetic ? handlePointerMove : undefined}
        onPointerLeave={enableMagnetic ? handlePointerLeave : undefined}
        onClick={handleLinkClick}
        {...dataAttrs}
      >
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        ref={elRef as React.RefObject<HTMLAnchorElement>}
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className={sharedClasses}
        onMouseEnter={handleMouseEnter}
        onPointerMove={enableMagnetic ? handlePointerMove : undefined}
        onPointerLeave={enableMagnetic ? handlePointerLeave : undefined}
        onClick={() => playSfx('click')}
        {...dataAttrs}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      ref={elRef as React.RefObject<HTMLButtonElement>}
      type={rest.type || 'button'}
      className={sharedClasses}
      onClick={handleButtonClick}
      onMouseEnter={handleMouseEnter}
      onPointerMove={enableMagnetic ? handlePointerMove : undefined}
      onPointerLeave={enableMagnetic ? handlePointerLeave : undefined}
      {...dataAttrs}
      {...rest}
    >
      {children}
    </button>
  );
};
