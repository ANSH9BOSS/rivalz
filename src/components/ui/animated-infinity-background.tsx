import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import type { ConceptId } from '../../types/brand';

interface InfinityPathsLayerProps {
  position: number;
  count: number;
  primaryStroke: string;
  secondaryStroke: string;
  reducedMotion: boolean;
}

const InfinityPathsLayer: React.FC<InfinityPathsLayerProps> = ({
  position,
  count,
  primaryStroke,
  secondaryStroke,
  reducedMotion,
}) => {
  const paths = useMemo(() => {
    const viewWidth = 1000;
    const viewHeight = 460;
    const centerX = viewWidth / 2;
    const centerY = viewHeight / 2;

    return Array.from({ length: count }, (_, i) => {
      const progress = i / Math.max(1, count - 1);
      const scale = 0.62 + progress * 0.88;
      const spreadX = 320 * scale;
      const spreadY = 178 * scale;
      const offsetX = position * (i - count / 2) * 2.1;
      const offsetY = Math.sin(i * 0.34) * 14;

      const d = `
        M ${centerX + offsetX},${centerY + offsetY}
        C ${centerX + offsetX + spreadX * 0.42},${centerY + offsetY - spreadY}
          ${centerX + offsetX + spreadX},${centerY + offsetY - spreadY * 0.45}
          ${centerX + offsetX + spreadX},${centerY + offsetY}
        C ${centerX + offsetX + spreadX},${centerY + offsetY + spreadY * 0.45}
          ${centerX + offsetX + spreadX * 0.42},${centerY + offsetY + spreadY}
          ${centerX + offsetX},${centerY + offsetY}
        C ${centerX + offsetX - spreadX * 0.42},${centerY + offsetY - spreadY}
          ${centerX + offsetX - spreadX},${centerY + offsetY - spreadY * 0.45}
          ${centerX + offsetX - spreadX},${centerY + offsetY}
        C ${centerX + offsetX - spreadX},${centerY + offsetY + spreadY * 0.45}
          ${centerX + offsetX - spreadX * 0.42},${centerY + offsetY + spreadY}
          ${centerX + offsetX},${centerY + offsetY}
        Z
      `
        .replace(/\s+/g, ' ')
        .trim();

      const useAccent = i % 3 === 0;
      const stroke = useAccent ? primaryStroke : secondaryStroke;
      const strokeOpacity = useAccent
        ? 0.08 + progress * 0.24
        : 0.05 + progress * 0.16;

      return {
        id: i,
        d,
        stroke,
        strokeOpacity,
        width: 0.65 + progress * 0.75,
        duration: 18 + (i % 6) * 2.5,
        delay: (i * 0.18) % 3,
      };
    });
  }, [count, position, primaryStroke, secondaryStroke]);

  return (
    <svg
      className="w-full h-full"
      viewBox="0 0 1000 460"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
    >
      {paths.map((path) =>
        reducedMotion ? (
          <path
            key={path.id}
            d={path.d}
            stroke={path.stroke}
            strokeOpacity={path.strokeOpacity * 0.8}
            strokeWidth={path.width}
          />
        ) : (
          <motion.path
            key={path.id}
            d={path.d}
            stroke={path.stroke}
            strokeOpacity={path.strokeOpacity}
            strokeWidth={path.width}
            strokeLinecap="round"
            initial={{ pathLength: 0.35, opacity: 0.15, pathOffset: 0 }}
            animate={{
              pathLength: [0.35, 0.92, 0.35],
              opacity: [0.16, path.strokeOpacity * 1.45, 0.16],
              pathOffset: [0, 1],
            }}
            transition={{
              duration: path.duration,
              delay: path.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
          />
        ),
      )}
    </svg>
  );
};

export interface AnimatedInfinityBackgroundProps {
  pointerRef?: React.MutableRefObject<{ x: number; y: number }>;
  scrollProgressRef?: React.MutableRefObject<number>;
  isMobile?: boolean;
  lowPerf?: boolean;
  reducedMotion?: boolean;
  activeConcept?: ConceptId;
  visible?: boolean;
  className?: string;
}

const CONCEPT_STROKES: Record<
  ConceptId,
  { primary: string; secondary: string; ambient: string; rim: string }
> = {
  corrupted: {
    primary: '#A855F7',
    secondary: '#8429E8',
    ambient: 'rgba(132, 41, 232, 0.16)',
    rim: 'rgba(53, 16, 94, 0.12)',
  },
  ranked: {
    primary: '#C7AB6C',
    secondary: '#6B49A8',
    ambient: 'rgba(132, 41, 232, 0.11)',
    rim: 'rgba(94, 79, 45, 0.1)',
  },
  weapons: {
    primary: '#CC443B',
    secondary: '#8429E8',
    ambient: 'rgba(148, 42, 168, 0.13)',
    rim: 'rgba(99, 27, 23, 0.1)',
  },
};

/**
 * AnimatedInfinityBackground — Preserves the clean infinity curve SVG backdrop
 * layered behind the transparent WebGL canvas. Reacts smoothly to cursor parallax
 * and scroll depth via GPU compositor transforms with zero React re-renders.
 */
export const AnimatedInfinityBackground: React.FC<
  AnimatedInfinityBackgroundProps
> = ({
  pointerRef,
  scrollProgressRef,
  isMobile = false,
  lowPerf = false,
  reducedMotion = false,
  activeConcept = 'corrupted',
  visible = true,
  className = '',
}) => {
  const parallaxGroupRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || (!pointerRef && !scrollProgressRef)) return;
    let rafId = 0;
    let currentX = 0;
    let currentY = 0;
    let currentScroll = 0;

    const tick = () => {
      const targetX = !isMobile && pointerRef ? pointerRef.current.x * 16 : 0;
      const targetY = !isMobile && pointerRef ? -pointerRef.current.y * 10 : 0;
      const targetScroll = scrollProgressRef ? scrollProgressRef.current : 0;

      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;
      currentScroll += (targetScroll - currentScroll) * 0.08;

      if (parallaxGroupRef.current) {
        const scale = 1 - currentScroll * 0.08;
        const driftY = currentY - currentScroll * 28;
        parallaxGroupRef.current.style.transform = `translate3d(${currentX.toFixed(
          2,
        )}px, ${driftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        parallaxGroupRef.current.style.opacity = String(
          Math.max(0.18, 1 - currentScroll * 0.72),
        );
      }

      if (auraRef.current) {
        auraRef.current.style.opacity = String(
          Math.max(0.15, 1 - currentScroll * 0.65),
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pointerRef, scrollProgressRef, isMobile, reducedMotion]);

  const strokeCount = isMobile || lowPerf ? 12 : 24;
  const palette = CONCEPT_STROKES[activeConcept];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#08070B] transition-opacity duration-1000 ${
        visible ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    >
      {/* Subtle focused deep-violet volumetric aura directly behind the centered 3D emblem */}
      <div
        ref={auraRef}
        className="absolute inset-0 will-change-transform"
        style={{
          background: `radial-gradient(ellipse 46% 34% at 50% 42%, ${palette.ambient} 0%, ${palette.rim} 44%, transparent 76%)`,
        }}
      />

      {/* Center-focused infinity SVG paths masked smoothly at perimeter & bottom headline region */}
      <div
        ref={parallaxGroupRef}
        className="absolute inset-x-0 top-[4%] h-[70%] flex items-center justify-center will-change-transform"
        style={{
          maskImage:
            'radial-gradient(ellipse 75% 65% at 50% 50%, rgba(0,0,0,0.96) 28%, rgba(0,0,0,0.45) 64%, transparent 90%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 65% at 50% 50%, rgba(0,0,0,0.96) 28%, rgba(0,0,0,0.45) 64%, transparent 90%)',
        }}
      >
        <div className="relative w-[min(120vw,1380px)] h-full max-h-[580px]">
          <div className="absolute inset-0">
            <InfinityPathsLayer
              position={1}
              count={strokeCount}
              primaryStroke={palette.primary}
              secondaryStroke={palette.secondary}
              reducedMotion={reducedMotion}
            />
          </div>
          {!lowPerf && (
            <div className="absolute inset-0 opacity-75">
              <InfinityPathsLayer
                position={-1}
                count={Math.max(8, Math.floor(strokeCount * 0.75))}
                primaryStroke="#35105E"
                secondaryStroke={palette.secondary}
                reducedMotion={reducedMotion}
              />
            </div>
          )}
        </div>
      </div>

      {/* Subtle studio film grain texture */}
      {!lowPerf && <div className="rivalz-grain absolute inset-0 opacity-35" />}

      {/* Bottom dark vignette ensuring crisp headline legibility & seamless scroll handoff */}
      <div
        className="absolute inset-x-0 bottom-0 h-[44vh]"
        style={{
          background:
            'linear-gradient(to top, #08070B 24%, rgba(8, 7, 11, 0.86) 58%, transparent 100%)',
        }}
      />
    </div>
  );
};
