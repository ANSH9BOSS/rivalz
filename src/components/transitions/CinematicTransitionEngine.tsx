import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import {
  useRouteTransition,
  type EngineTransitionDriver,
} from '../../engine/transitions/TransitionContext';
import type { TransitionKind } from '../../types/brand';
import { RivalzLogo } from '../brand/RivalzLogo';

interface ShutterVisualConfig {
  accentHex: string;
  secondaryHex: string;
  label: string;
  coverMode:
    | 'horizontal-dual'
    | 'vertical-dual'
    | 'diagonal-shard'
    | 'split-blades'
    | 'silver-gates'
    | 'forged-blades'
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
    coverMode: 'diagonal-shard',
  },
  ranked: {
    accentHex: '#D5DCEB',
    secondaryHex: '#C7AB6C',
    label: 'Ranked SMP',
    coverMode: 'silver-gates',
  },
  weapons: {
    accentHex: '#EA580C',
    secondaryHex: '#CC443B',
    label: 'Weapons SMP',
    coverMode: 'forged-blades',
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
    coverMode: 'diagonal-shard',
  },
  dashboard: {
    accentHex: '#8429E8',
    secondaryHex: '#121017',
    label: 'Operations',
    coverMode: 'minimal',
  },
};

/**
 * CinematicTransitionEngine — Persistent root overlay coordinating obsidian chrome
 * shutters, Ranked mechanical silver double gates, Corrupted rift shards, Weapons
 * forged iron blades, and controlled celestial/ember beams without flickering.
 */
export const CinematicTransitionEngine: React.FC = () => {
  const { phase, activeTransition, registerEngineDriver } =
    useRouteTransition();
  const { capabilities } = usePerformance();

  const rootRef = useRef<HTMLDivElement>(null);
  const panelARef = useRef<HTMLDivElement>(null);
  const panelBRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const verticalLightRef = useRef<HTMLDivElement>(null);
  const crestRef = useRef<HTMLDivElement>(null);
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
      if (beamRef.current) {
        gsap.set(beamRef.current, { opacity: 0, scaleX: 0, scaleY: 0 });
      }
      if (verticalLightRef.current) {
        gsap.set(verticalLightRef.current, { opacity: 0, scaleX: 0 });
      }
      if (crestRef.current) {
        gsap.set(crestRef.current, { opacity: 0, scale: 0.96 });
      }
    };

    const driver: EngineTransitionDriver = {
      forceClear,

      animateCover: (kind, { isMobile, reducedMotion, fromMenu }) => {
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
        const speed = isMobile ? 0.8 : 1;

        return new Promise((resolve) => {
          const pA = panelARef.current;
          const pB = panelBRef.current;
          const beam = beamRef.current;
          const vLight = verticalLightRef.current;
          const crest = crestRef.current;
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
            // Monumental mechanical silver castle doors sealing cleanly at the center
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
            if (vLight && !isMobile) {
              tl.fromTo(
                vLight,
                { opacity: 0, scaleX: 0.2 },
                {
                  opacity: 0.9,
                  scaleX: 1,
                  duration: 0.28 * speed,
                  ease: 'power2.out',
                },
                startDelay + 0.14,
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
          } else if (
            spec.coverMode === 'diagonal-shard' ||
            spec.coverMode === 'forged-blades'
          ) {
            const leftPoly =
              spec.coverMode === 'forged-blades'
                ? 'polygon(0 0, 58% 0, 48% 100%, 0 100%)'
                : 'polygon(0 0, 62% 0, 44% 100%, 0 100%)';
            const rightPoly =
              spec.coverMode === 'forged-blades'
                ? 'polygon(52% 0, 100% 0, 100% 100%, 42% 100%)'
                : 'polygon(58% 0, 100% 0, 100% 100%, 40% 100%)';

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
                clipPath: leftPoly,
                duration: 0.38 * speed,
                ease: 'power3.inOut',
              },
              startDelay,
            ).to(
              pB,
              {
                clipPath: rightPoly,
                duration: 0.38 * speed,
                ease: 'power3.inOut',
              },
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

          if (crest && !isMobile) {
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

      animateReveal: (kind, { isMobile, reducedMotion, lightweight }) => {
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
            if (crestRef.current) gsap.set(crestRef.current, { opacity: 0 });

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
        const speed = isMobile ? 0.8 : 1;

        return new Promise((resolve) => {
          const pA = panelARef.current;
          const pB = panelBRef.current;
          const beam = beamRef.current;
          const vLight = verticalLightRef.current;
          const crest = crestRef.current;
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
          } else if (
            spec.coverMode === 'diagonal-shard' ||
            spec.coverMode === 'forged-blades'
          ) {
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
  const blockPointer =
    phase === 'EXITING' || phase === 'COVERED' || phase === 'ROUTE_CHANGE';
  const isSilverGates = visual.coverMode === 'silver-gates';

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`fixed inset-0 z-[90] overflow-hidden ${
        isActive ? 'visible' : 'invisible'
      } ${blockPointer ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      {/* Secondary shutter / Right Silver Gate Wing */}
      <div
        ref={panelBRef}
        className={`absolute inset-0 opacity-0 will-change-transform ${
          isSilverGates ? 'bg-[#12151E] border-l border-[#C7CFDF]/45' : 'bg-[#0B0A10]'
        }`}
        style={{
          backgroundImage: isSilverGates
            ? 'linear-gradient(270deg, rgba(20, 23, 34, 0.96) 0%, rgba(28, 33, 46, 0.98) 88%, rgba(213, 220, 235, 0.14) 100%)'
            : `radial-gradient(ellipse 65% 45% at 62% 50%, ${visual.secondaryHex}28 0%, transparent 72%)`,
        }}
      >
        {isSilverGates && (
          <div className="absolute inset-y-12 left-4 w-[2px] bg-gradient-to-b from-transparent via-[#C7AB6C]/65 to-transparent" />
        )}
      </div>

      {/* Primary shutter / Left Silver Gate Wing */}
      <div
        ref={panelARef}
        className={`absolute inset-0 opacity-0 will-change-transform ${
          isSilverGates ? 'bg-[#10131C] border-r border-[#C7CFDF]/45' : 'bg-[#08070B]'
        }`}
        style={{
          backgroundImage: isSilverGates
            ? 'linear-gradient(90deg, rgba(16, 19, 28, 0.96) 0%, rgba(28, 33, 46, 0.98) 88%, rgba(213, 220, 235, 0.14) 100%)'
            : `radial-gradient(ellipse 65% 45% at 45% 50%, ${visual.secondaryHex}34 0%, transparent 72%)`,
        }}
      >
        {isSilverGates && (
          <div className="absolute inset-y-12 right-4 w-[2px] bg-gradient-to-b from-transparent via-[#C7AB6C]/65 to-transparent" />
        )}
      </div>

      {/* Celestial Vertical Light Veil (Ranked silver gate entrance) */}
      <div
        ref={verticalLightRef}
        className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[min(36vw,340px)] opacity-0 origin-center will-change-transform pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 50% 80% at 50% 50%, rgba(238, 242, 250, 0.24) 0%, rgba(199, 207, 223, 0.08) 45%, transparent 75%)',
        }}
      />

      {/* Precision horizon accent beam */}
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

      {/* Center brand emblem + minimal destination cue while shutters meet */}
      <div
        ref={crestRef}
        className="absolute inset-0 flex flex-col items-center justify-center gap-4 opacity-0 will-change-transform"
      >
        <RivalzLogo size="sm" className="opacity-95" />
        <div className="flex items-center gap-3">
          <span
            className="h-1.5 w-1.5"
            style={{ backgroundColor: visual.accentHex }}
          />
          <span className="font-mono-tech text-xs tracking-[0.18em] uppercase text-[#C4C0CE]">
            {activeTransition?.targetLabel || visual.label}
          </span>
        </div>
      </div>
    </div>
  );
};
