import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import {
  useRouteTransition,
  type EngineTransitionDriver,
  type SharedElementRectSnapshot,
} from '../../engine/transitions/TransitionContext';
import type { TransitionKind } from '../../types/brand';
import { ConceptMark } from '../brand/ConceptMark';
import { RivalzLogo } from '../brand/RivalzLogo';

interface ShutterVisualConfig {
  accentHex: string;
  secondaryHex: string;
  label: string;
  coverMode:
    | 'horizontal-dual'
    | 'vertical-dual'
    | 'corrupted-fracture'
    | 'silver-gates'
    | 'weapons-blades'
    | 'split-blades'
    | 'stepped-voxel'
    | 'bottom-curtain'
    | 'minimal';
}

const TRANSITION_VISUALS: Record<TransitionKind, ShutterVisualConfig> = {
  home: {
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
    label: 'Rivalz SMP',
    coverMode: 'horizontal-dual',
  },
  concepts: {
    accentHex: '#8429E8',
    secondaryHex: '#A855F7',
    label: 'SMP Concepts',
    coverMode: 'vertical-dual',
  },
  corrupted: {
    accentHex: '#9B1DF5',
    secondaryHex: '#4B0875',
    label: 'Corrupted SMP',
    coverMode: 'corrupted-fracture',
  },
  ranked: {
    accentHex: '#D5DCEB',
    secondaryHex: '#C7AB6C',
    label: 'Ranked SMP',
    coverMode: 'silver-gates',
  },
  weapons: {
    accentHex: '#FF6B24',
    secondaryHex: '#7C2D12',
    label: 'Weapons SMP',
    coverMode: 'weapons-blades',
  },
  rules: {
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
    label: 'Server Rules',
    coverMode: 'bottom-curtain',
  },
  'kit-rules': {
    accentHex: '#DF38FA',
    secondaryHex: '#35105E',
    label: 'Kit Rules',
    coverMode: 'split-blades',
  },
  recipes: {
    accentHex: '#9B1DF5',
    secondaryHex: '#35105E',
    label: 'Custom Recipes',
    coverMode: 'stepped-voxel',
  },
  status: {
    accentHex: '#8429E8',
    secondaryHex: '#191622',
    label: 'Server Status',
    coverMode: 'horizontal-dual',
  },
  support: {
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
    label: 'Rivalz Portal',
    coverMode: 'bottom-curtain',
  },
  luxury: {
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
    label: 'Rivalz SMP',
    coverMode: 'vertical-dual',
  },
  competitive: {
    accentHex: '#C7AB6C',
    secondaryHex: '#35105E',
    label: 'Competitive',
    coverMode: 'split-blades',
  },
  experimental: {
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
    label: 'Rivalz SMP',
    coverMode: 'corrupted-fracture',
  },
  dashboard: {
    accentHex: '#8429E8',
    secondaryHex: '#121017',
    label: 'Operations',
    coverMode: 'minimal',
  },
};

function findDestinationSharedTarget(
  shared: SharedElementRectSnapshot | null,
): DOMRect | null {
  if (!shared || typeof document === 'undefined') return null;
  const el = document.querySelector(`[data-shared-target="${shared.id}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.height > 8 ? r : null;
}

/**
 * CinematicTransitionEngine — Phase 09 Root Visual Transition Stage.
 * Renders distinct concept choreographies:
 *  - Corrupted SMP: Violet dimensional fractures, obsidian shards, purple energy displacement
 *  - Ranked SMP: Brushed silver architectural gates, precision rules, metallic sweeps
 *  - Weapons SMP: Forged dark steel blade masks, restrained amber ember seams & fragments
 *  - Home & General: Directional shutter masks with official Rivalz logo + shared-element flight
 */
export const CinematicTransitionEngine: React.FC = () => {
  const {
    phase,
    activeTransition,
    preloadProgress,
    registerEngineDriver,
  } = useRouteTransition();
  const { capabilities } = usePerformance();

  const panelARef = useRef<HTMLDivElement>(null);
  const panelBRef = useRef<HTMLDivElement>(null);
  const fractureSvgRef = useRef<SVGSVGElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const verticalLightRef = useRef<HTMLDivElement>(null);
  const metallicSweepRef = useRef<HTMLDivElement>(null);
  const crestRef = useRef<HTMLDivElement>(null);
  const sharedFlightRef = useRef<HTMLDivElement>(null);
  const activeTlRef = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const killTl = () => {
      if (activeTlRef.current) {
        activeTlRef.current.kill();
        activeTlRef.current = null;
      }
    };

    const forceClear = () => {
      killTl();
      const panels = [panelARef.current, panelBRef.current].filter(
        Boolean,
      ) as HTMLDivElement[];
      if (panels.length) {
        gsap.set(panels, {
          clearProps: 'transform,clipPath,opacity',
          opacity: 0,
        });
      }
      if (fractureSvgRef.current) {
        gsap.set(fractureSvgRef.current, { opacity: 0, scale: 0.92 });
      }
      if (beamRef.current) {
        gsap.set(beamRef.current, { opacity: 0, scaleX: 0, scaleY: 0 });
      }
      if (verticalLightRef.current) {
        gsap.set(verticalLightRef.current, { opacity: 0, scaleX: 0 });
      }
      if (metallicSweepRef.current) {
        gsap.set(metallicSweepRef.current, { opacity: 0, xPercent: -120 });
      }
      if (crestRef.current) {
        gsap.set(crestRef.current, { opacity: 0, scale: 0.96 });
      }
      if (sharedFlightRef.current) {
        gsap.set(sharedFlightRef.current, {
          clearProps: 'transform,opacity,left,top,width,height',
          opacity: 0,
        });
      }
    };

    const driver: EngineTransitionDriver = {
      forceClear,

      animateCover: (
        kind,
        { isMobile, reducedMotion, fromMenu, sharedElement },
      ) => {
        killTl();
        if (reducedMotion || kind === 'dashboard') {
          return new Promise((resolve) => {
            const pA = panelARef.current;
            const pB = panelBRef.current;
            if (!pA || !pB) {
              resolve();
              return;
            }
            gsap.set(pB, { opacity: 0 });
            gsap.fromTo(
              pA,
              {
                opacity: 0,
                xPercent: 0,
                yPercent: 0,
                clipPath: 'inset(0% 0% 0% 0%)',
              },
              {
                opacity: 1,
                duration: reducedMotion ? 0.05 : 0.14,
                ease: 'power2.out',
                onComplete: () => resolve(),
              },
            );
          });
        }

        const spec = TRANSITION_VISUALS[kind] || TRANSITION_VISUALS.luxury;
        const speed = isMobile ? 0.82 : 1;

        return new Promise((resolve) => {
          const pA = panelARef.current;
          const pB = panelBRef.current;
          const beam = beamRef.current;
          const vLight = verticalLightRef.current;
          const sweep = metallicSweepRef.current;
          const fracture = fractureSvgRef.current;
          const crest = crestRef.current;
          const flightEl = sharedFlightRef.current;
          if (!pA || !pB) {
            resolve();
            return;
          }

          const tl = gsap.timeline({
            onComplete: () => {
              activeTlRef.current = null;
              resolve();
            },
          });
          activeTlRef.current = tl;

          gsap.set([pA, pB], {
            opacity: 1,
            clearProps: 'clipPath',
          });

          const startDelay = fromMenu ? 0.04 : 0;

          // Shared-element flight from origin DOM rect to center lock over shutters
          if (sharedElement && flightEl) {
            const centerX = window.innerWidth * 0.5 - sharedElement.width * 0.5;
            const centerY =
              window.innerHeight * 0.45 - sharedElement.height * 0.5;
            gsap.set(flightEl, {
              opacity: 1,
              left: sharedElement.left,
              top: sharedElement.top,
              width: sharedElement.width,
              height: sharedElement.height,
              x: 0,
              y: 0,
              scale: 1,
            });
            tl.to(
              flightEl,
              {
                x: centerX - sharedElement.left,
                y: centerY - sharedElement.top,
                scale: 1.12,
                duration: 0.42 * speed,
                ease: 'power3.inOut',
              },
              0,
            );
          }

          if (spec.coverMode === 'horizontal-dual') {
            gsap.set(pA, { xPercent: -100, yPercent: 0 });
            gsap.set(pB, { xPercent: 100, yPercent: 0 });
            tl.to(
              pA,
              { xPercent: -49.5, duration: 0.36 * speed, ease: 'power3.inOut' },
              startDelay,
            ).to(
              pB,
              { xPercent: 49.5, duration: 0.36 * speed, ease: 'power3.inOut' },
              startDelay,
            );
          } else if (spec.coverMode === 'silver-gates') {
            // Ranked SMP: sharp brushed-silver architectural gates + specular metallic sweep
            gsap.set(pA, { xPercent: -100, yPercent: 0 });
            gsap.set(pB, { xPercent: 100, yPercent: 0 });
            tl.to(
              pA,
              { xPercent: -49.8, duration: 0.4 * speed, ease: 'power4.inOut' },
              startDelay,
            ).to(
              pB,
              { xPercent: 49.8, duration: 0.4 * speed, ease: 'power4.inOut' },
              startDelay,
            );
            if (sweep && !isMobile) {
              tl.fromTo(
                sweep,
                { xPercent: -120, opacity: 0 },
                {
                  xPercent: 120,
                  opacity: 0.55,
                  duration: 0.46 * speed,
                  ease: 'power2.inOut',
                },
                startDelay + 0.1,
              );
            }
            if (vLight && !isMobile) {
              tl.fromTo(
                vLight,
                { opacity: 0, scaleX: 0.15 },
                {
                  opacity: 0.92,
                  scaleX: 1,
                  duration: 0.28 * speed,
                  ease: 'power2.out',
                },
                startDelay + 0.16,
              );
            }
          } else if (spec.coverMode === 'corrupted-fracture') {
            // Corrupted SMP: obsidian angular rift planes + violet dimensional fractures
            gsap.set(pA, {
              xPercent: 0,
              yPercent: 0,
              clipPath: 'polygon(0 0, 0 0, 0 100%, 0 100%)',
            });
            gsap.set(pB, {
              xPercent: 0,
              yPercent: 0,
              clipPath: 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)',
            });
            tl.to(
              pA,
              {
                clipPath: 'polygon(0 0, 64% 0, 42% 100%, 0 100%)',
                duration: 0.38 * speed,
                ease: 'power3.inOut',
              },
              startDelay,
            ).to(
              pB,
              {
                clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 38% 100%)',
                duration: 0.38 * speed,
                ease: 'power3.inOut',
              },
              startDelay,
            );
            if (fracture) {
              tl.fromTo(
                fracture,
                { opacity: 0, scale: 0.88 },
                {
                  opacity: 0.95,
                  scale: 1,
                  duration: 0.32 * speed,
                  ease: 'expo.out',
                },
                startDelay + 0.12,
              );
            }
          } else if (spec.coverMode === 'weapons-blades') {
            // Weapons SMP: twin counter-angled forged blade masks + ember metallic streak
            gsap.set(pA, {
              xPercent: -10,
              yPercent: 0,
              clipPath: 'polygon(0 0, 0 0, 0 65%, 0 65%)',
            });
            gsap.set(pB, {
              xPercent: 10,
              yPercent: 0,
              clipPath: 'polygon(100% 35%, 100% 35%, 100% 100%, 100% 100%)',
            });
            tl.to(
              pA,
              {
                xPercent: 0,
                clipPath: 'polygon(0 0, 100% 0, 100% 48%, 0 62%)',
                duration: 0.34 * speed,
                ease: 'power4.out',
              },
              startDelay,
            ).to(
              pB,
              {
                xPercent: 0,
                clipPath: 'polygon(0 58%, 100% 44%, 100% 100%, 0 100%)',
                duration: 0.34 * speed,
                ease: 'power4.out',
              },
              startDelay + 0.03,
            );
            if (sweep && !isMobile) {
              tl.fromTo(
                sweep,
                { xPercent: -115, opacity: 0 },
                {
                  xPercent: 115,
                  opacity: 0.65,
                  duration: 0.36 * speed,
                  ease: 'power2.out',
                },
                startDelay + 0.1,
              );
            }
          } else if (spec.coverMode === 'vertical-dual') {
            gsap.set(pA, { xPercent: 0, yPercent: -100 });
            gsap.set(pB, { xPercent: 0, yPercent: 100 });
            tl.to(
              pA,
              { yPercent: -49.5, duration: 0.38 * speed, ease: 'power3.inOut' },
              startDelay,
            ).to(
              pB,
              { yPercent: 49.5, duration: 0.38 * speed, ease: 'power3.inOut' },
              startDelay,
            );
          } else if (spec.coverMode === 'split-blades') {
            gsap.set(pA, { xPercent: -100, yPercent: 0 });
            gsap.set(pB, { xPercent: 100, yPercent: 0 });
            tl.to(
              pA,
              { xPercent: 0, duration: 0.34 * speed, ease: 'power4.inOut' },
              startDelay,
            ).to(
              pB,
              { xPercent: 0, duration: 0.38 * speed, ease: 'power4.inOut' },
              startDelay + 0.04,
            );
          } else if (spec.coverMode === 'stepped-voxel') {
            gsap.set(pA, {
              xPercent: 0,
              yPercent: 0,
              clipPath:
                'polygon(0% 100%, 20% 100%, 20% 100%, 40% 100%, 40% 100%, 60% 100%, 60% 100%, 80% 100%, 80% 100%, 100% 100%, 100% 100%, 0% 100%)',
            });
            gsap.set(pB, { opacity: 0 });
            tl.to(
              pA,
              {
                clipPath:
                  'polygon(0% 0%, 20% 0%, 20% 8%, 40% 8%, 40% 0%, 60% 0%, 60% 8%, 80% 8%, 80% 0%, 100% 0%, 100% 100%, 0% 100%)',
                duration: 0.24 * speed,
                ease: 'power2.in',
              },
              startDelay,
            ).to(pA, {
              clipPath:
                'polygon(0% 0%, 20% 0%, 20% 0%, 40% 0%, 40% 0%, 60% 0%, 60% 0%, 80% 0%, 80% 0%, 100% 0%, 100% 100%, 0% 100%)',
              duration: 0.16 * speed,
              ease: 'power2.out',
            });
          } else {
            gsap.set(pA, { xPercent: 0, yPercent: 100 });
            gsap.set(pB, { xPercent: 0, yPercent: 100, opacity: 0.92 });
            tl.to(
              pB,
              { yPercent: 0, duration: 0.32 * speed, ease: 'power3.inOut' },
              startDelay,
            ).to(
              pA,
              { yPercent: 0, duration: 0.36 * speed, ease: 'power3.inOut' },
              startDelay + 0.05,
            );
          }

          if (beam && !isMobile && spec.coverMode !== 'silver-gates') {
            tl.fromTo(
              beam,
              { scaleX: 0, opacity: 0 },
              {
                scaleX: 1,
                opacity: 0.85,
                duration: 0.28 * speed,
                ease: 'power2.out',
              },
              startDelay + 0.1,
            );
          }

          if (crest && !isMobile && !sharedElement) {
            tl.fromTo(
              crest,
              { opacity: 0, scale: 0.95 },
              {
                opacity: 1,
                scale: 1,
                duration: 0.24 * speed,
                ease: 'power2.out',
              },
              startDelay + 0.14,
            );
          }
        });
      },

      animateReveal: (
        kind,
        { isMobile, reducedMotion, lightweight, sharedElement },
      ) => {
        killTl();
        if (reducedMotion || kind === 'dashboard' || lightweight) {
          return new Promise((resolve) => {
            const pA = panelARef.current;
            const pB = panelBRef.current;
            if (!pA || !pB) {
              resolve();
              return;
            }
            gsap.set(pB, { opacity: 0 });
            if (beamRef.current) gsap.set(beamRef.current, { opacity: 0 });
            if (verticalLightRef.current)
              gsap.set(verticalLightRef.current, { opacity: 0 });
            if (fractureSvgRef.current)
              gsap.set(fractureSvgRef.current, { opacity: 0 });
            if (crestRef.current) gsap.set(crestRef.current, { opacity: 0 });
            if (sharedFlightRef.current)
              gsap.set(sharedFlightRef.current, { opacity: 0 });

            gsap.to(pA, {
              opacity: 0,
              duration: reducedMotion ? 0.05 : 0.26,
              ease: 'power2.out',
              onComplete: () => {
                forceClear();
                resolve();
              },
            });
          });
        }

        const spec = TRANSITION_VISUALS[kind] || TRANSITION_VISUALS.luxury;
        const speed = isMobile ? 0.82 : 1;

        return new Promise((resolve) => {
          const pA = panelARef.current;
          const pB = panelBRef.current;
          const beam = beamRef.current;
          const vLight = verticalLightRef.current;
          const fracture = fractureSvgRef.current;
          const sweep = metallicSweepRef.current;
          const crest = crestRef.current;
          const flightEl = sharedFlightRef.current;
          if (!pA || !pB) {
            resolve();
            return;
          }

          const tl = gsap.timeline({
            onComplete: () => {
              forceClear();
              resolve();
            },
          });
          activeTlRef.current = tl;

          // Shared element glides smoothly into destination anchor or dissolves gracefully
          if (sharedElement && flightEl) {
            const destRect = findDestinationSharedTarget(sharedElement);
            if (destRect) {
              const targetScale = Math.max(
                0.35,
                destRect.width / Math.max(1, sharedElement.width),
              );
              tl.to(
                flightEl,
                {
                  x: destRect.left - sharedElement.left,
                  y: destRect.top - sharedElement.top,
                  scale: targetScale,
                  duration: 0.42 * speed,
                  ease: 'power3.inOut',
                },
                0,
              ).to(
                flightEl,
                {
                  opacity: 0,
                  duration: 0.14 * speed,
                  ease: 'power1.out',
                },
                0.34 * speed,
              );
            } else {
              tl.to(
                flightEl,
                {
                  opacity: 0,
                  scale: 1.24,
                  duration: 0.28 * speed,
                  ease: 'power2.in',
                },
                0,
              );
            }
          }

          if (crest) {
            tl.to(
              crest,
              {
                opacity: 0,
                scale: 1.03,
                duration: 0.2 * speed,
                ease: 'power2.in',
              },
              0,
            );
          }

          if (fracture) {
            tl.to(
              fracture,
              {
                opacity: 0,
                scale: 1.12,
                duration: 0.3 * speed,
                ease: 'power2.out',
              },
              0,
            );
          }

          if (sweep) {
            tl.set(sweep, { opacity: 0 }, 0);
          }

          if (beam) {
            tl.to(
              beam,
              {
                scaleX: 0,
                opacity: 0,
                duration: 0.28 * speed,
                ease: 'power3.in',
              },
              0.04,
            );
          }

          if (vLight) {
            tl.to(
              vLight,
              {
                opacity: 0,
                scaleX: 1.35,
                duration: 0.34 * speed,
                ease: 'power2.out',
              },
              0.02,
            );
          }

          if (
            spec.coverMode === 'horizontal-dual' ||
            spec.coverMode === 'silver-gates'
          ) {
            tl.to(
              pA,
              { xPercent: -102, duration: 0.48 * speed, ease: 'power3.inOut' },
              0.05,
            ).to(
              pB,
              { xPercent: 102, duration: 0.48 * speed, ease: 'power3.inOut' },
              0.05,
            );
          } else if (spec.coverMode === 'vertical-dual') {
            tl.to(
              pA,
              { yPercent: -102, duration: 0.46 * speed, ease: 'power3.inOut' },
              0.05,
            ).to(
              pB,
              { yPercent: 102, duration: 0.46 * speed, ease: 'power3.inOut' },
              0.05,
            );
          } else if (spec.coverMode === 'corrupted-fracture') {
            tl.to(
              pA,
              {
                clipPath: 'polygon(0 0, 0 0, 0 100%, 0 100%)',
                duration: 0.48 * speed,
                ease: 'power3.inOut',
              },
              0.05,
            ).to(
              pB,
              {
                clipPath: 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)',
                duration: 0.48 * speed,
                ease: 'power3.inOut',
              },
              0.05,
            );
          } else if (spec.coverMode === 'weapons-blades') {
            tl.to(
              pA,
              {
                yPercent: -104,
                clipPath: 'polygon(0 0, 100% 0, 100% 42%, 0 58%)',
                duration: 0.44 * speed,
                ease: 'power4.inOut',
              },
              0.05,
            ).to(
              pB,
              {
                yPercent: 104,
                clipPath: 'polygon(0 62%, 100% 46%, 100% 100%, 0 100%)',
                duration: 0.44 * speed,
                ease: 'power4.inOut',
              },
              0.06,
            );
          } else if (spec.coverMode === 'split-blades') {
            tl.to(
              pA,
              { xPercent: 102, duration: 0.44 * speed, ease: 'power4.inOut' },
              0.04,
            ).to(
              pB,
              { xPercent: -102, duration: 0.46 * speed, ease: 'power4.inOut' },
              0.07,
            );
          } else if (spec.coverMode === 'stepped-voxel') {
            tl.to(
              pA,
              {
                clipPath:
                  'polygon(0% 0%, 20% 0%, 20% 0%, 40% 0%, 40% 0%, 60% 0%, 60% 0%, 80% 0%, 80% 0%, 100% 0%, 100% 0%, 0% 0%)',
                duration: 0.46 * speed,
                ease: 'power3.inOut',
              },
              0.05,
            );
          } else {
            tl.to(
              pA,
              { yPercent: -102, duration: 0.44 * speed, ease: 'power3.inOut' },
              0.04,
            ).to(
              pB,
              { yPercent: -102, duration: 0.48 * speed, ease: 'power3.inOut' },
              0.09,
            );
          }
        });
      },
    };

    registerEngineDriver(driver);
    return () => {
      forceClear();
      registerEngineDriver(null);
    };
  }, [registerEngineDriver]);

  const visual = activeTransition
    ? TRANSITION_VISUALS[activeTransition.kind] || TRANSITION_VISUALS.luxury
    : TRANSITION_VISUALS.home;

  const isActive = phase !== 'IDLE';
  const blockPointer = phase === 'EXITING' || phase === 'LOADING';
  const isSilverGates = visual.coverMode === 'silver-gates';
  const isCorruptedRift = visual.coverMode === 'corrupted-fracture';
  const isWeaponsBlades = visual.coverMode === 'weapons-blades';
  const shared = activeTransition?.sharedElement ?? null;
  const showRealLoaderProgress =
    phase === 'LOADING' && preloadProgress.total > 0 && preloadProgress.ratio < 1;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[90] overflow-hidden ${
        isActive ? 'visible' : 'invisible'
      } ${blockPointer ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      {/* Secondary shutter / Right wing */}
      <div
        ref={panelBRef}
        className={`absolute inset-0 opacity-0 will-change-transform ${
          isSilverGates
            ? 'bg-[#12151E] border-l border-[#C7CFDF]/45'
            : isWeaponsBlades
              ? 'bg-[#0C0909] border-t border-[#FF6B24]/40'
              : 'bg-[#09080E]'
        }`}
        style={{
          backgroundImage: isSilverGates
            ? 'linear-gradient(270deg, rgba(20, 23, 34, 0.96) 0%, rgba(28, 33, 46, 0.98) 88%, rgba(213, 220, 235, 0.14) 100%)'
            : isWeaponsBlades
              ? 'radial-gradient(ellipse 65% 45% at 62% 58%, rgba(255, 107, 36, 0.16) 0%, transparent 72%)'
              : `radial-gradient(ellipse 65% 45% at 62% 50%, ${visual.secondaryHex}2C 0%, transparent 72%)`,
        }}
      >
        {isSilverGates && (
          <div className="absolute inset-y-12 left-4 w-[2px] bg-gradient-to-b from-transparent via-[#C7AB6C]/65 to-transparent" />
        )}
      </div>

      {/* Primary shutter / Left wing */}
      <div
        ref={panelARef}
        className={`absolute inset-0 opacity-0 will-change-transform ${
          isSilverGates
            ? 'bg-[#10131C] border-r border-[#C7CFDF]/45'
            : isWeaponsBlades
              ? 'bg-[#0A0808] border-b border-[#FF6B24]/45'
              : 'bg-[#07060A]'
        }`}
        style={{
          backgroundImage: isSilverGates
            ? 'linear-gradient(90deg, rgba(16, 19, 28, 0.96) 0%, rgba(28, 33, 46, 0.98) 88%, rgba(213, 220, 235, 0.14) 100%)'
            : isWeaponsBlades
              ? 'radial-gradient(ellipse 65% 45% at 38% 42%, rgba(255, 107, 36, 0.14) 0%, transparent 72%)'
              : `radial-gradient(ellipse 65% 45% at 45% 50%, ${visual.secondaryHex}36 0%, transparent 72%)`,
        }}
      >
        {isSilverGates && (
          <div className="absolute inset-y-12 right-4 w-[2px] bg-gradient-to-b from-transparent via-[#C7AB6C]/65 to-transparent" />
        )}
      </div>

      {/* Corrupted SMP: Violet Dimensional Fractures & Obsidian Shards */}
      {isCorruptedRift && (
        <svg
          ref={fractureSvgRef}
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0 will-change-transform"
        >
          <path
            d="M840 0 L790 210 L815 320 L740 470 L770 590 L690 900"
            fill="none"
            stroke="#9B1DF5"
            strokeWidth="2.2"
            strokeOpacity="0.82"
          />
          <path
            d="M790 210 L680 285 M815 320 L920 380 M740 470 L620 520 M770 590 L885 650"
            fill="none"
            stroke="#C084FC"
            strokeWidth="1.2"
            strokeOpacity="0.55"
          />
          <polygon points="735,140 755,165 730,185 718,158" fill="#4B0875" fillOpacity="0.85" stroke="#C084FC" strokeOpacity="0.45" />
          <polygon points="685,610 704,630 680,655 668,628" fill="#181227" stroke="#9B1DF5" strokeOpacity="0.6" />
          <polygon points="865,420 882,442 862,462 848,438" fill="#181227" stroke="#C084FC" strokeOpacity="0.5" />
        </svg>
      )}

      {/* Metallic / Ember Specular Sweep Layer (Ranked & Weapons) */}
      {(isSilverGates || isWeaponsBlades) && (
        <div
          ref={metallicSweepRef}
          className="pointer-events-none absolute inset-y-0 w-[38vw] opacity-0 -skew-x-12 will-change-transform"
          style={{
            background: isWeaponsBlades
              ? 'linear-gradient(90deg, transparent, rgba(255, 107, 36, 0.22), rgba(255, 231, 217, 0.14), transparent)'
              : 'linear-gradient(90deg, transparent, rgba(213, 220, 235, 0.2), rgba(255, 255, 255, 0.16), transparent)',
          }}
        />
      )}

      {/* Celestial Vertical Light Veil (Ranked silver gate entrance) */}
      <div
        ref={verticalLightRef}
        className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[min(36vw,340px)] opacity-0 origin-center will-change-transform pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 50% 80% at 50% 50%, rgba(238, 242, 250, 0.24) 0%, rgba(199, 207, 223, 0.08) 45%, transparent 75%)',
        }}
      />

      {/* Precision seam beam */}
      <div
        ref={beamRef}
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1.5px] opacity-0 origin-center will-change-transform"
        style={{
          background: `linear-gradient(90deg, transparent 5%, ${visual.accentHex} 50%, transparent 95%)`,
          boxShadow: capabilities.isMobileViewport
            ? 'none'
            : `0 0 18px ${visual.accentHex}70`,
        }}
      />

      {/* Shared-Element Official Concept / Home Logo Flight Container */}
      {shared && (
        <div
          ref={sharedFlightRef}
          className="fixed z-30 flex items-center justify-center opacity-0 pointer-events-none will-change-transform"
        >
          {shared.id === 'home' ? (
            <RivalzLogo size="md" />
          ) : (
            <ConceptMark id={shared.id} sizeClassName="w-full h-full" />
          )}
        </div>
      )}

      {/* Center brand emblem + minimal destination cue + real loading bar when active */}
      <div
        ref={crestRef}
        className="absolute inset-0 flex flex-col items-center justify-center gap-4 opacity-0 will-change-transform pointer-events-none"
      >
        {!shared && <RivalzLogo size="sm" className="opacity-95" />}
        <div className="flex items-center gap-3">
          <span
            className="h-1.5 w-1.5"
            style={{ backgroundColor: visual.accentHex }}
          />
          <span className="font-mono-tech text-xs tracking-[0.18em] uppercase text-[#C4C0CE]">
            {activeTransition?.targetLabel || visual.label}
          </span>
        </div>

        {showRealLoaderProgress && (
          <div className="mt-1 flex flex-col items-center gap-1.5">
            <div className="h-[2px] w-40 bg-white/10 overflow-hidden">
              <div
                className="h-full w-full origin-left transition-transform duration-150 ease-out"
                style={{
                  backgroundColor: visual.accentHex,
                  transform: `scaleX(${Math.max(0.05, preloadProgress.ratio)})`,
                }}
              />
            </div>
            <span className="font-mono-tech text-[10px] tracking-[0.14em] uppercase text-[#8E8B98] tabular-nums">
              Loading {preloadProgress.loaded} / {preloadProgress.total}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
