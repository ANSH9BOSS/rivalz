import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAudio } from '../../engine/audio/AudioContext';
import { hapticFeedbackController } from '../../engine/interaction/HapticFeedbackController';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import {
  attachMagneticTarget,
  type MagneticElementController,
} from '../../engine/interaction/MagneticInteractionEngine';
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
    'group relative overflow-hidden bg-[#8429E8] text-[#FFFFFF] hover:bg-[#9333EA] px-6 py-3 text-[13px] font-semibold tracking-[0.02em] border border-[#9D4EDD]/60 hover:border-[#C084FC] rounded-[2px] transition-colors duration-150 min-h-[44px]',
  outlined:
    'group relative overflow-hidden bg-[#0D0B12]/70 text-[#F5F3F8] border border-white/[0.14] hover:border-white/[0.34] hover:bg-[#15121D] px-6 py-3 text-[13px] font-medium tracking-[0.02em] rounded-[2px] transition-colors duration-150 min-h-[44px]',
  textLink:
    'bg-transparent text-[#A4A0AC] hover:text-[#FFFFFF] px-1 py-1.5 text-[13px] font-medium transition-colors duration-150 min-h-[40px]',
  icon:
    'inline-flex items-center justify-center bg-[#0F0D14] text-[#A4A0AC] hover:text-[#FFFFFF] hover:border-white/[0.26] border border-white/[0.10] rounded-[2px] w-10 h-10 transition-colors duration-150',
  nav:
    'bg-transparent text-[13px] font-medium transition-colors duration-150 px-2 py-2 min-h-[40px]',
  dashboard:
    'inline-flex items-center justify-center bg-[#100E16] text-[#F5F3F8] hover:bg-[#171420] border border-white/[0.10] hover:border-white/[0.22] px-3.5 py-2 text-xs font-medium rounded-[2px] transition-colors duration-150 min-h-[38px]',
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
  const sheenRef = useRef<HTMLSpanElement>(null);
  const magneticCtrlRef = useRef<MagneticElementController | null>(null);

  const enableMagnetic =
    (magnetic ?? (variant === 'primary' || variant === 'outlined')) &&
    !capabilities.isTouchDevice &&
    !capabilities.reducedMotion &&
    !rest.disabled;

  const hasSheen =
    (variant === 'primary' || variant === 'outlined') &&
    !capabilities.reducedMotion &&
    !capabilities.isTouchDevice;

  useEffect(() => {
    const el = elRef.current;
    if (!el || !enableMagnetic) {
      magneticCtrlRef.current?.destroy();
      magneticCtrlRef.current = null;
      return;
    }
    const ctrl = attachMagneticTarget(
      el,
      {
        maxPullX: 5.0,
        maxPullY: 3.6,
        maxTiltDeg: 1.8,
        approachRadiusPx: 22,
        omega: 18,
      },
      sheenRef.current,
    );
    magneticCtrlRef.current = ctrl;
    return () => {
      ctrl.destroy();
      if (magneticCtrlRef.current === ctrl) {
        magneticCtrlRef.current = null;
      }
    };
  }, [enableMagnetic]);

  const handleMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
    playSfx('hover');
    onMouseEnter?.(e as React.MouseEvent<HTMLButtonElement>);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!enableMagnetic) return;
    magneticCtrlRef.current?.updateAtPointer(e.clientX, e.clientY);
  };

  const handlePointerLeave = () => {
    magneticCtrlRef.current?.release();
  };

  const handleButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    playSfx('click');
    hapticFeedbackController.triggerHaptic('tap');
    onClick?.(e);
  };

  const handleExternalClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    playSfx('click');
    interactionBus.emitClickFeedback({
      kind: 'discord-link',
      x: e.clientX,
      y: e.clientY,
      directionX: 0.72,
      directionY: -0.72,
    });
    hapticFeedbackController.triggerHaptic('nav');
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
    interactionBus.emitClickFeedback({
      kind: 'navigation',
      x: e.clientX,
      y: e.clientY,
      directionX: 0.72,
      directionY: -0.72,
    });
    hapticFeedbackController.triggerHaptic('nav');
    navigateWithTransition(to);
  };

  const sharedClasses = `inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 select-none rivalz-focus will-change-transform ${
    capabilities.reducedMotion
      ? ''
      : 'active:scale-[0.985] transition-[colors,border-color,background-color] duration-200 ease-out'
  } ${VARIANT_CLASSES[variant]} ${active ? 'text-[#F4F2F7]' : ''} ${className}`;

  const dataAttrs = {
    'data-cursor': cursor,
    ...(cursorLabel ? { 'data-cursor-label': cursorLabel } : {}),
  };

  const innerContent = (
    <>
      {hasSheen && (
        <span
          ref={sheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
        />
      )}
      {children}
    </>
  );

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
        {innerContent}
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
        onClick={handleExternalClick}
        {...dataAttrs}
      >
        {innerContent}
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
      {innerContent}
    </button>
  );
};
