import React from 'react';
import type { RecipeExperiencePhase } from '../../engine/recipes/CraftingAnimationEngine';

interface CraftingTransformSymbolProps {
  phase: RecipeExperiencePhase;
  orientation?: 'horizontal' | 'responsive-stage' | 'fallback';
  className?: string;
}

/**
 * Architectural geometric transformation emblem placed cleanly between
 * the crafting matrix and forged output item. Renders in metallic
 * white/silver with restrained violet resonance aligned to craft phases.
 */
export const CraftingTransformSymbol: React.FC<CraftingTransformSymbolProps> = ({
  phase,
  orientation = 'horizontal',
  className = '',
}) => {
  const isForging =
    phase === 'CRAFTING_LIFT' ||
    phase === 'CRAFTING_CONVERGE' ||
    phase === 'CRAFTING_MATERIALIZE';
  const isCrafted = phase === 'CRAFTED';

  const orientationClass =
    orientation === 'responsive-stage'
      ? '-rotate-90 md:rotate-0'
      : orientation === 'fallback'
        ? 'rotate-90 sm:rotate-0'
        : '';

  return (
    <div
      aria-hidden="true"
      data-transform-phase={phase}
      className={`pointer-events-none select-none flex items-center justify-center ${orientationClass} ${className}`}
    >
      <svg
        width="76"
        height="34"
        viewBox="0 0 76 34"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        <defs>
          <linearGradient id="rivalz-tf-metal" x1="0" y1="0" x2="76" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8E96A4" />
            <stop offset="48%" stopColor="#F4F2F7" />
            <stop offset="100%" stopColor="#B8C0CE" />
          </linearGradient>
          <linearGradient id="rivalz-tf-violet" x1="6" y1="17" x2="70" y2="17" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8429E8" stopOpacity={isForging ? '0.95' : '0.35'} />
            <stop offset="50%" stopColor="#C084FC" stopOpacity={isForging || isCrafted ? '1' : '0.7'} />
            <stop offset="100%" stopColor="#F4F2F7" stopOpacity="0.95" />
          </linearGradient>
        </defs>

        {/* Left Anchor Diamond */}
        <path
          d="M7 17L12 12L17 17L12 22L7 17Z"
          fill={isForging ? '#A855F7' : '#0E0C14'}
          stroke="url(#rivalz-tf-metal)"
          strokeWidth="1.25"
        />

        {/* Metallic Horizontal Conduit Rails */}
        <line
          x1="17"
          y1="17"
          x2="58"
          y2="17"
          stroke="url(#rivalz-tf-violet)"
          strokeWidth={isForging ? '2.1' : '1.4'}
          strokeDasharray={isForging ? '5 4' : undefined}
          className={isForging ? 'animate-pulse' : ''}
        />
        <line
          x1="22"
          y1="12.5"
          x2="45"
          y2="12.5"
          stroke="#CBD5E1"
          strokeOpacity={isForging ? '0.65' : '0.28'}
          strokeWidth="0.9"
        />
        <line
          x1="22"
          y1="21.5"
          x2="45"
          y2="21.5"
          stroke="#CBD5E1"
          strokeOpacity={isForging ? '0.65' : '0.28'}
          strokeWidth="0.9"
        />

        {/* Center Forge Resonance Core */}
        <path
          d="M32 17L37 11.5L42 17L37 22.5L32 17Z"
          fill={isForging || isCrafted ? '#8429E8' : '#16131F'}
          fillOpacity={isForging ? '0.85' : isCrafted ? '0.55' : '0.8'}
          stroke={isForging ? '#E9D5FF' : '#C084FC'}
          strokeWidth="1.2"
        />

        {/* Sharp Faceted Primary Chevron Arrowhead */}
        <path
          d="M49 7L60.5 17L49 27L53 17L49 7Z"
          fill="url(#rivalz-tf-metal)"
          fillOpacity={isForging ? '1' : '0.9'}
        />
        <path
          d="M58.5 9.5L67.5 17L58.5 24.5"
          stroke={isForging ? '#C084FC' : '#E2E8F0'}
          strokeWidth="1.75"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </svg>
    </div>
  );
};
