import React, { useRef, useState } from 'react';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import { CONCEPT_LIST } from '../../design-system/themes/concepts';
import { useAudio } from '../../engine/audio/AudioContext';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import type { ConceptId } from '../../types/brand';
import { ArrowDiagonalIcon } from '../ui/Icons';

const CONCEPT_PIXEL_BADGE_ID: Record<ConceptId, string> = {
  corrupted: 'rivalz:corruption/ender',
  ranked: 'minecraft:diamond_chestplate',
  weapons: 'minecraft:mace',
};

const ConceptInsignia: React.FC<{ id: ConceptId; accent: string }> = ({
  id,
  accent,
}) => {
  if (id === 'corrupted') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-24 h-24 md:w-28 md:h-28 drop-shadow-[0_12px_28px_rgba(135,60,255,0.28)]"
        aria-hidden="true"
      >
        <polygon
          points="60,8 96,44 82,110 60,96 38,110 24,44"
          fill="#101014"
          stroke={accent}
          strokeWidth="2"
        />
        <polygon
          points="60,20 82,46 71,94 60,84 49,94 38,46"
          fill={accent}
          fillOpacity="0.22"
          stroke="#F0EDF5"
          strokeOpacity="0.5"
          strokeWidth="1.2"
        />
        <line
          x1="60"
          y1="8"
          x2="60"
          y2="96"
          stroke="#F0EDF5"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <polygon points="60,42 70,56 60,72 50,56" fill={accent} />
      </svg>
    );
  }

  if (id === 'ranked') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-24 h-24 md:w-28 md:h-28 drop-shadow-[0_12px_28px_rgba(226,230,239,0.2)]"
        aria-hidden="true"
      >
        <polygon
          points="24,20 96,20 92,72 60,108 28,72"
          fill="#14171F"
          stroke="#E2E6EF"
          strokeWidth="2"
        />
        <polygon
          points="36,30 84,30 81,66 60,92 39,66"
          fill="#FFFFFF"
          fillOpacity="0.08"
          stroke="#9CA3B2"
          strokeWidth="1.2"
        />
        <polyline
          points="42,50 51,38 60,48 69,38 78,50"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinejoin="miter"
        />
        <line
          x1="60"
          y1="52"
          x2="60"
          y2="88"
          stroke="#E2E6EF"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-24 h-24 md:w-28 md:h-28 drop-shadow-[0_12px_28px_rgba(255,107,36,0.26)]"
      aria-hidden="true"
    >
      <polygon
        points="60,10 72,26 68,84 60,94 52,84 48,26"
        fill="#171313"
        stroke="#6B6565"
        strokeWidth="2"
      />
      <polygon points="60,16 64,28 62,78 60,84" fill={accent} fillOpacity="0.85" />
      <rect
        x="32"
        y="78"
        width="56"
        height="7"
        fill="#241F1F"
        stroke="#FF6B24"
        strokeWidth="1.5"
      />
      <rect
        x="55"
        y="85"
        width="10"
        height="22"
        fill="#171313"
        stroke="#6B6565"
        strokeWidth="1.5"
      />
    </svg>
  );
};

interface ConceptCardProps {
  id: ConceptId;
  code: string;
  tagline: string;
  isAnyHovered: boolean;
  isHovered: boolean;
  onHoverChange: (id: ConceptId | null) => void;
  onSelect: (id: ConceptId) => void;
}

const ConceptLogoStage: React.FC<ConceptCardProps> = ({
  id,
  code,
  tagline,
  isAnyHovered,
  isHovered,
  onHoverChange,
  onSelect,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const containerRef = useRef<HTMLButtonElement>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0, lightX: 50, lightY: 40 });
  const [logoError, setLogoError] = useState(false);

  const spec = CONCEPT_LOGO_ASSETS[id];
  const dimmed = isAnyHovered && !isHovered;

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (capabilities.isTouchDevice || capabilities.reducedMotion || !containerRef.current) {
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    setPointer({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
      lightX: ((nx + 1) / 2) * 100,
      lightY: ((ny + 1) / 2) * 100,
    });
  };

  const handlePointerLeave = () => {
    onHoverChange(null);
    setPointer({ x: 0, y: 0, lightX: 50, lightY: 40 });
  };

  const tiltStyle =
    !capabilities.isTouchDevice && !capabilities.reducedMotion
      ? {
          transform: `perspective(1000px) rotateX(${(-pointer.y * 5).toFixed(2)}deg) rotateY(${(pointer.x * 6).toFixed(2)}deg) translate3d(0, ${isHovered ? '-4px' : '0px'}, 0)`,
        }
      : undefined;

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={() => {
        playSfx('click');
        onSelect(id);
      }}
      onMouseEnter={() => {
        onHoverChange(id);
        playSfx('hover');
      }}
      onFocus={() => onHoverChange(id)}
      onBlur={() => onHoverChange(null)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      data-cursor="navigation"
      aria-label={`Enter ${spec.title}`}
      className={`group relative flex flex-col justify-between text-left min-h-[420px] md:min-h-[480px] p-7 md:p-9 border transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] rivalz-focus overflow-hidden ${
        dimmed
          ? 'opacity-35 scale-[0.985] border-white/[0.04]'
          : isHovered
            ? 'opacity-100 scale-[1.01] border-white/[0.22]'
            : 'opacity-100 border-white/[0.08]'
      }`}
      style={{
        backgroundColor: spec.palette.base,
        ...tiltStyle,
      }}
    >
      {/* Pure directional studio illumination (no environmental background images) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: isHovered ? 0.95 : 0.45,
          background: `radial-gradient(62% 58% at ${pointer.lightX}% ${pointer.lightY}%, ${spec.palette.accent}${isHovered ? '24' : '12'} 0%, ${spec.palette.surface} 58%, ${spec.palette.base} 100%)`,
        }}
      />

      {/* Top structural metadata row */}
      <div className="relative z-10 flex items-center justify-between w-full">
        <span className="font-mono-tech text-xs tracking-[0.18em] text-[#726E7C] tabular-nums">
          REALM {code}
        </span>
        <span
          className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          style={{ color: isHovered ? spec.palette.highlight : '#726E7C' }}
        >
          <ArrowDiagonalIcon size={15} />
        </span>
      </div>

      {/* Centered monumental logo / realm mark */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center py-8 text-center">
        <div
          className="relative flex flex-col items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
          style={{
            transform: !capabilities.reducedMotion
              ? `translate3d(${(pointer.x * 10).toFixed(1)}px, ${(pointer.y * 8).toFixed(1)}px, 0) scale(${isHovered ? 1.06 : 1})`
              : undefined,
          }}
        >
          {spec.uploaded && !logoError ? (
            <img
              src={spec.logoPath}
              alt={`${spec.title} official logo`}
              onError={() => setLogoError(true)}
              className="max-h-36 md:max-h-44 w-auto object-contain select-none"
            />
          ) : (
            <div className="flex flex-col items-center gap-5">
              <ConceptInsignia id={id} accent={spec.palette.accent} />
              <div className="space-y-1.5">
                <h3
                  className="font-display text-3xl md:text-4xl font-bold tracking-[-0.03em] uppercase transition-colors duration-300"
                  style={{
                    color: isHovered ? spec.palette.highlight : '#F0EDF5',
                  }}
                >
                  {spec.title}
                </h3>
                <p
                  className="font-mono-tech text-[10px] tracking-[0.2em] uppercase"
                  style={{ color: spec.palette.accent }}
                >
                  {spec.uploaded ? 'Official Identity' : 'Official Logo File Pending'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom restrained identity footer */}
      <div className="relative z-10 w-full pt-5 border-t border-white/[0.08] flex items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src={minecraftAssetEngine.getSpriteUrl(CONCEPT_PIXEL_BADGE_ID[id])}
            alt={spec.title}
            width={16}
            height={16}
            className="pixel-art w-5 h-5 shrink-0 select-none opacity-85"
          />
          <p className="text-xs md:text-sm text-[#9A96A3] leading-relaxed max-w-[28ch]">
            {tagline}
          </p>
        </div>
        <span
          className="font-mono-tech text-[11px] uppercase tracking-[0.14em] shrink-0 transition-colors"
          style={{ color: isHovered ? spec.palette.accent : '#726E7C' }}
        >
          Enter
        </span>
      </div>

      {/* Fine specular border rim along bottom on active hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] transition-opacity duration-300"
        style={{
          background: `linear-gradient(90deg, transparent, ${spec.palette.accent}, transparent)`,
          opacity: isHovered ? 0.9 : 0,
        }}
      />
    </button>
  );
};

export const ConceptLogoShowcase: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const [hoveredConcept, setHoveredConcept] = useState<ConceptId | null>(null);

  const handleSelect = (id: ConceptId) => {
    navigateWithTransition(`/concepts/${id}`, { realmCameraHint: id });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5">
      {CONCEPT_LIST.map((concept) => (
        <ConceptLogoStage
          key={concept.id}
          id={concept.id}
          code={concept.code}
          tagline={concept.tagline}
          isAnyHovered={hoveredConcept !== null}
          isHovered={hoveredConcept === concept.id}
          onHoverChange={setHoveredConcept}
          onSelect={handleSelect}
        />
      ))}
    </div>
  );
};
