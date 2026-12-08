import React from 'react';
import { Link } from 'react-router-dom';
import { useAudio } from '../../engine/audio/AudioContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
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
  className?: string;
  children: React.ReactNode;
}

type ButtonProps = BaseButtonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>;

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#8429E8] text-[#F4F2F7] hover:bg-[#7420CF] px-6 py-3 text-xs sm:text-[13px] font-semibold tracking-[0.14em] uppercase border border-[#8429E8] transition-colors duration-200 min-h-[44px]',
  outlined:
    'bg-transparent text-[#F4F2F7] border border-[#F4F2F7]/22 hover:border-[#A855F7] hover:bg-[#121017]/65 px-6 py-3 text-xs sm:text-[13px] font-semibold tracking-[0.14em] uppercase transition-colors duration-200 min-h-[44px]',
  textLink:
    'bg-transparent text-[#A4A0AC] hover:text-[#F4F2F7] px-1 py-1.5 text-sm font-medium transition-colors duration-200 min-h-[40px]',
  icon:
    'inline-flex items-center justify-center bg-[#121017] text-[#A4A0AC] hover:text-[#F4F2F7] hover:border-[#F4F2F7]/25 border border-[#F4F2F7]/12 w-10 h-10 transition-colors duration-200',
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
  className = '',
  children,
  onClick,
  onMouseEnter,
  ...rest
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();

  const handleMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
    playSfx('hover');
    onMouseEnter?.(e as React.MouseEvent<HTMLButtonElement>);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSfx('click');
    onClick?.(e);
  };

  const sharedClasses = `inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 select-none rivalz-focus ${
    capabilities.reducedMotion ? '' : 'active:scale-[0.985] transition-transform duration-150'
  } ${VARIANT_CLASSES[variant]} ${active ? 'text-[#F5F4F7]' : ''} ${className}`;

  const dataAttrs = {
    'data-cursor': cursor,
    ...(cursorLabel ? { 'data-cursor-label': cursorLabel } : {}),
  };

  if (to) {
    return (
      <Link
        to={to}
        className={sharedClasses}
        onMouseEnter={handleMouseEnter}
        onClick={() => playSfx('click')}
        {...dataAttrs}
      >
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className={sharedClasses}
        onMouseEnter={handleMouseEnter}
        onClick={() => playSfx('click')}
        {...dataAttrs}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      type={rest.type || 'button'}
      className={sharedClasses}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      {...dataAttrs}
      {...rest}
    >
      {children}
    </button>
  );
};
