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
    | 'home-orbital'
    | 'vertical-dual'
    | 'corrupted-fracture'
    | 'silver-gates'
    | 'reality-fracture'
    | 'editorial-mask'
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
    coverMode: 'home-orbital',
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
    accentHex: '#E2E6EF',
    secondaryHex: '#F2BC45',
    label: 'Ranked SMP',
    coverMode: 'silver-gates',
  },
  weapons: {
    accentHex: '#E0A45B',
    secondaryHex: '#4A361E',
    label: 'ARSENAL X',
    coverMode: 'reality-fracture',
  },
  rules: {
    accentHex: '#A855F7',
    secondaryHex: '#35105E',
    label: 'Server Rules',
    coverMode: 'editorial-mask',
  },
  'kit-rules': {
    accentHex: '#DF38FA',
    secondaryHex: '#35105E',
    label: 'Kit Rules',
    coverMode: 'editorial-mask',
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
    coverMode: 'home-orbital',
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
    accentHex: '#F2BC45',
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

interface RealityPixelShard {
  xFrac: number;
  yFrac: number;
  wFrac: number;
  hFrac: number;
  fromSide: -1 | 1;
  delayFrac: number;
  isEmber: boolean;
  driftY: number;
}

function buildPixelFractureField(count: number): RealityPixelShard[] {
  const shards: RealityPixelShard[] = [];
  const cols = Math.max(6, Math.round(Math.sqrt(count * 1.45)));
  const rows = Math.max(5, Math.ceil(count / cols));
  const wFrac = 1 / cols;
  const hFrac = 1 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = Math.sin((r * 73 + c * 151) * 12.9898) * 43758.5453;
      const rand = seed - Math.floor(seed);
      shards.push({
        xFrac: c * wFrac,
        yFrac: r * hFrac,
        wFrac: wFrac + 0.004,
        hFrac: hFrac + 0.004,
        fromSide: c < cols * 0.5 ? -1 : 1,
        delayFrac: ((c + r * 0.35) % cols) / cols * 0.42 + rand * 0.14,
        isEmber: rand > 0.87,
        driftY: (rand - 0.5) * 0.12,
      });
    }
  }
  return shards;
}

function renderPixelFractureCanvas(
  canvas: HTMLCanvasElement,
  shards: RealityPixelShard[],
  progress: number,
  mode: 'cover' | 'reveal',
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  for (let i = 0; i < shards.length; i++) {
    const s = shards[i];
    const localP = Math.max(
      0,
      Math.min(1, (progress - s.delayFrac * 0.5) / 0.58),
    );
    // Quintic ease
    const e =
      localP * localP * localP * (localP * (localP * 6 - 15) + 10);

    const targetX = s.xFrac * w;
    const targetY = s.yFrac * h;
    const bw = Math.ceil(s.wFrac * w) + 1;
    const bh = Math.ceil(s.hFrac * h) + 1;

    let drawX = targetX;
    let drawY = targetY;
    let alpha = 1;

    if (mode === 'cover') {
      const inv = 1 - e;
      drawX = targetX + s.fromSide * inv * (w * 0.36);
      drawY = targetY + s.driftY * inv * h;
      alpha = Math.min(1, e * 1.35);
    } else {
      drawX = targetX - s.fromSide * e * (w * 0.42);
      drawY = targetY - s.driftY * e * h;
      alpha = Math.max(0, 1 - e * 1.15);
    }

    if (alpha <= 0.01) continue;

    ctx.globalAlpha = alpha;
    if (s.isEmber && ((mode === 'cover' && e < 0.94) || (mode === 'reveal' && e > 0.06))) {
      ctx.fillStyle = '#E0A45B';
    } else {
      ctx.fillStyle = '#000000';
    }
    ctx.fillRect(Math.round(drawX), Math.round(drawY), bw, bh);

    if (s.isEmber && mode === 'reveal' && e < 0.8) {
      ctx.fillStyle = 'rgba(224, 164, 91, 0.28)';
      ctx.fillRect(Math.round(drawX) - 4, Math.round(drawY), bw + 8, 2);
    }
  }

  ctx.globalAlpha = 1;
}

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
 * CinematicTransitionEngine — Phase 14 Multi-Concept Dimensional Transition Stage.
 *
 * Distinct concept identities:
 *  - Homepage: Rotating spatial Rivalz SMP crest + curved orbital arc + dual obsidian shutters
 *  - Corrupted SMP: Angular obsidian fractures + violet rift bolts + momentary chromatic glitch pulse
 *  - Ranked SMP: Original golden trophy crest + brushed silver architectural gates + golden beam
 *  - Weapons SMP: ARSENAL X Reality Fracture pixel-fragment canvas sweeping across #000000
 *  - Rules / Kit Rules: Experimental editorial clip masks & kinetic typography wipe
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
  const fractureCanvasRef = useRef<HTMLCanvasElement>(null);
  const fractureSvgRef = useRef<SVGSVGElement>(null);
  const orbitalArcSvgRef = useRef<SVGSVGElement>(null);
  const corruptedGlitchRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);
  const verticalLightRef = useRef<HTMLDivElement>(null);
  const metallicSweepRef = useRef<HTMLDivElement>(null);
  const crestRef = useRef<HTMLDivElement>(null);
  const crestRotateRef = useRef<HTMLDivElement>(null);
  const editorialWordRef = useRef<HTMLDivElement>(null);
  const sharedFlightRef = useRef<HTMLDivElement>(null);
  const activeTlRef = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const killTl = () => {
      if (activeTlRef.current) {
        activeTlRef.current.kill();
        activeTlRef.current = null;
      }
    };

    const clearFractureCanvas = () => {
      const canvas = fractureCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    };

    const forceClear = () => {
      killTl();
      clearFractureCanvas();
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
      if (orbitalArcSvgRef.current) {
        gsap.set(orbitalArcSvgRef.current, { opacity: 0, rotate: 0, scale: 0.9 });
      }
      if (corruptedGlitchRef.current) {
        gsap.set(corruptedGlitchRef.current, { opacity: 0, x: 0 });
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
      if (crestRotateRef.current) {
        gsap.set(crestRotateRef.current, {
          clearProps: 'transform',
        });
      }
      if (editorialWordRef.current) {
        gsap.set(editorialWordRef.current, {
          opacity: 0,
          letterSpacing: '0.28em',
          clipPath: 'inset(0 100% 0 0)',
        });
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
                duration: reducedMotion ? 0.04 : 0.14,
                ease: 'power2.out',
                onComplete: () => resolve(),
              },
            );
          });
        }

        const spec = TRANSITION_VISUALS[kind] || TRANSITION_VISUALS.luxury;
        const speed = isMobile ? 0.36 : 0.42;

        return new Promise((resolve) => {
          const pA = panelARef.current;
          const pB = panelBRef.current;
          const fCanvas = fractureCanvasRef.current;
          const beam = beamRef.current;
          const vLight = verticalLightRef.current;
          const sweep = metallicSweepRef.current;
          const fracture = fractureSvgRef.current;
          const orbital = orbitalArcSvgRef.current;
          const glitch = corruptedGlitchRef.current;
          const crest = crestRef.current;
          const crestRot = crestRotateRef.current;
          const editorial = editorialWordRef.current;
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

          const startDelay = fromMenu ? 0.03 : 0;

          if (spec.coverMode !== 'reality-fracture') {
            gsap.set([pA, pB], {
              opacity: 1,
              clearProps: 'clipPath',
            });
          } else {
            gsap.set([pA, pB], { opacity: 0, clearProps: 'clipPath' });
          }

          // Shared-element flight from origin DOM rect to center lock over shutters
          if (sharedElement && flightEl) {
            const centerX = window.innerWidth * 0.5 - sharedElement.width * 0.5;
            const centerY =
              window.innerHeight * 0.44 - sharedElement.height * 0.5;
            gsap.set(flightEl, {
              opacity: 1,
              left: sharedElement.left,
              top: sharedElement.top,
              width: sharedElement.width,
              height: sharedElement.height,
              x: 0,
              y: 0,
              scale: 1,
              rotateY: kind === 'home' ? -18 : 0,
            });
            tl.to(
              flightEl,
              {
                x: centerX - sharedElement.left,
                y: centerY - sharedElement.top,
                scale: isMobile ? 1.06 : 1.15,
                rotateY: 0,
                duration: 0.42 * speed,
                ease: 'power3.inOut',
              },
              0,
            );
          }

          if (spec.coverMode === 'home-orbital') {
            // Homepage: rotating Rivalz logo through spatial depth + curved orbital frame
            gsap.set(pA, { xPercent: -100, yPercent: 0 });
            gsap.set(pB, { xPercent: 100, yPercent: 0 });
            tl.to(
              pA,
              { xPercent: -49.6, duration: 0.36 * speed, ease: 'power3.inOut' },
              startDelay,
            ).to(
              pB,
              { xPercent: 49.6, duration: 0.36 * speed, ease: 'power3.inOut' },
              startDelay,
            );
            if (orbital) {
              tl.fromTo(
                orbital,
                { opacity: 0, rotate: -18, scale: 0.88 },
                {
                  opacity: 0.85,
                  rotate: 0,
                  scale: 1,
                  duration: 0.4 * speed,
                  ease: 'power3.out',
                },
                startDelay + 0.06,
              );
            }
            if (crestRot) {
              tl.fromTo(
                crestRot,
                { rotateY: -32, rotateZ: -6, z: -80 },
                {
                  rotateY: 0,
                  rotateZ: 0,
                  z: 0,
                  duration: 0.42 * speed,
                  ease: 'power3.out',
                },
                startDelay + 0.08,
              );
            }
          } else if (spec.coverMode === 'silver-gates') {
            // Ranked SMP: golden trophy crest + brushed silver architectural gates + golden lighting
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
            if (sweep) {
              tl.fromTo(
                sweep,
                { xPercent: -120, opacity: 0 },
                {
                  xPercent: 120,
                  opacity: 0.6,
                  duration: 0.45 * speed,
                  ease: 'power2.inOut',
                },
                startDelay + 0.08,
              );
            }
            if (vLight) {
              tl.fromTo(
                vLight,
                { opacity: 0, scaleX: 0.15 },
                {
                  opacity: 0.95,
                  scaleX: 1,
                  duration: 0.28 * speed,
                  ease: 'power2.out',
                },
                startDelay + 0.14,
              );
            }
          } else if (spec.coverMode === 'corrupted-fracture') {
            // Corrupted SMP: diagonal obsidian rifts + violet fractures + momentary pixel glitch strip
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
            if (glitch && !isMobile) {
              tl.fromTo(
                glitch,
                { opacity: 0, x: -12 },
                {
                  opacity: 0.8,
                  x: 12,
                  duration: 0.12,
                  repeat: 1,
                  yoyo: true,
                  ease: 'steps(3)',
                },
                startDelay + 0.16,
              );
            }
          } else if (spec.coverMode === 'reality-fracture') {
            // Weapons SMP: ARSENAL X Reality Fracture pixel-fragment sweep over #000000
            if (fCanvas) {
              const dpr = Math.min(1.5, window.devicePixelRatio || 1);
              fCanvas.width = Math.max(320, Math.round(window.innerWidth * dpr));
              fCanvas.height = Math.max(240, Math.round(window.innerHeight * dpr));
              const shards = buildPixelFractureField(isMobile ? 42 : 78);
              const proxy = { p: 0 };

              tl.to(
                proxy,
                {
                  p: 1,
                  duration: 0.42 * speed,
                  ease: 'none',
                  onUpdate: () => {
                    renderPixelFractureCanvas(fCanvas, shards, proxy.p, 'cover');
                  },
                  onComplete: () => {
                    gsap.set(pA, {
                      opacity: 1,
                      xPercent: 0,
                      yPercent: 0,
                      backgroundColor: '#000000',
                    });
                  },
                },
                startDelay,
              );
            } else {
              gsap.set(pA, { opacity: 1, backgroundColor: '#000000' });
            }
            if (sweep) {
              tl.fromTo(
                sweep,
                { xPercent: -115, opacity: 0 },
                {
                  xPercent: 115,
                  opacity: 0.65,
                  duration: 0.36 * speed,
                  ease: 'power2.out',
                },
                startDelay + 0.08,
              );
            }
          } else if (spec.coverMode === 'editorial-mask') {
            // Rules / Kit Rules: experimental asymmetric architectural masks + stretched typographic sweep
            gsap.set(pA, { xPercent: 0, yPercent: 100 });
            gsap.set(pB, { xPercent: 0, yPercent: 100, opacity: 0.94 });
            tl.to(
              pB,
              { yPercent: 0, duration: 0.3 * speed, ease: 'power3.inOut' },
              startDelay,
            ).to(
              pA,
              { yPercent: 0, duration: 0.35 * speed, ease: 'power3.inOut' },
              startDelay + 0.05,
            );
            if (editorial) {
              tl.fromTo(
                editorial,
                {
                  opacity: 0,
                  letterSpacing: '0.42em',
                  clipPath: 'inset(0 100% 0 0)',
                },
                {
                  opacity: 0.95,
                  letterSpacing: '0.16em',
                  clipPath: 'inset(0 0% 0 0)',
                  duration: 0.34 * speed,
                  ease: 'power3.out',
                },
                startDelay + 0.1,
              );
            }
          } else if (spec.coverMode === 'vertical-dual') {
            gsap.set(pA, { xPercent: 0, yPercent: -100 });
            gsap.set(pB, { xPercent: 0, yPercent: 100 });
            tl.to(
              pA,
              { yPercent: -49.5, duration: 0.36 * speed, ease: 'power3.inOut' },
              startDelay,
            ).to(
              pB,
              { yPercent: 49.5, duration: 0.36 * speed, ease: 'power3.inOut' },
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

          if (beam && !isMobile && spec.coverMode !== 'silver-gates' && spec.coverMode !== 'reality-fracture') {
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

          if (crest && !sharedElement && spec.coverMode !== 'editorial-mask') {
            tl.fromTo(
              crest,
              { opacity: 0, scale: 0.94 },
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
            clearFractureCanvas();
            if (beamRef.current) gsap.set(beamRef.current, { opacity: 0 });
            if (verticalLightRef.current)
              gsap.set(verticalLightRef.current, { opacity: 0 });
            if (fractureSvgRef.current)
              gsap.set(fractureSvgRef.current, { opacity: 0 });
            if (orbitalArcSvgRef.current)
              gsap.set(orbitalArcSvgRef.current, { opacity: 0 });
            if (crestRef.current) gsap.set(crestRef.current, { opacity: 0 });
            if (editorialWordRef.current)
              gsap.set(editorialWordRef.current, { opacity: 0 });
            if (sharedFlightRef.current)
              gsap.set(sharedFlightRef.current, { opacity: 0 });

            gsap.to(pA, {
              opacity: 0,
              duration: reducedMotion ? 0.04 : 0.26,
              ease: 'power2.out',
              onComplete: () => {
                forceClear();
                resolve();
              },
            });
          });
        }

        const spec = TRANSITION_VISUALS[kind] || TRANSITION_VISUALS.luxury;
        const speed = isMobile ? 0.38 : 0.45;

        return new Promise((resolve) => {
          const pA = panelARef.current;
          const pB = panelBRef.current;
          const fCanvas = fractureCanvasRef.current;
          const beam = beamRef.current;
          const vLight = verticalLightRef.current;
          const fracture = fractureSvgRef.current;
          const orbital = orbitalArcSvgRef.current;
          const glitch = corruptedGlitchRef.current;
          const sweep = metallicSweepRef.current;
          const crest = crestRef.current;
          const crestRot = crestRotateRef.current;
          const editorial = editorialWordRef.current;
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
                scale: 1.04,
                duration: 0.22 * speed,
                ease: 'power2.in',
              },
              0,
            );
          }

          if (crestRot && spec.coverMode === 'home-orbital') {
            tl.to(
              crestRot,
              {
                rotateY: 28,
                scale: 1.08,
                duration: 0.24 * speed,
                ease: 'power2.in',
              },
              0,
            );
          }

          if (orbital) {
            tl.to(
              orbital,
              {
                opacity: 0,
                rotate: 22,
                scale: 1.12,
                duration: 0.34 * speed,
                ease: 'power2.out',
              },
              0.02,
            );
          }

          if (editorial) {
            tl.to(
              editorial,
              {
                opacity: 0,
                letterSpacing: '0.02em',
                clipPath: 'inset(0 0 0 100%)',
                duration: 0.3 * speed,
                ease: 'power3.in',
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

          if (glitch) {
            tl.set(glitch, { opacity: 0 }, 0);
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
            spec.coverMode === 'home-orbital' ||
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
          } else if (spec.coverMode === 'reality-fracture') {
            // ARSENAL X Pixel-Fragment Scatter Reveal
            gsap.set([pA, pB], { opacity: 0 });
            if (fCanvas) {
              const shards = buildPixelFractureField(isMobile ? 42 : 78);
              const proxy = { p: 0 };
              renderPixelFractureCanvas(fCanvas, shards, 0, 'reveal');
              tl.to(
                proxy,
                {
                  p: 1,
                  duration: 0.46 * speed,
                  ease: 'none',
                  onUpdate: () => {
                    renderPixelFractureCanvas(fCanvas, shards, proxy.p, 'reveal');
                  },
                },
                0.04,
              );
            }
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
            // editorial-mask & bottom-curtain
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
  const blockPointer = phase === 'EXITING' || phase === 'PREPARING';
  const isSilverGates = visual.coverMode === 'silver-gates';
  const isCorruptedRift = visual.coverMode === 'corrupted-fracture';
  const isRealityFracture = visual.coverMode === 'reality-fracture';
  const isHomeOrbital = visual.coverMode === 'home-orbital';
  const isEditorialMask = visual.coverMode === 'editorial-mask';
  const shared = activeTransition?.sharedElement ?? null;
  const showRealLoaderProgress =
    phase === 'PREPARING' &&
    preloadProgress.total > 0 &&
    preloadProgress.ratio < 1;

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
            : isRealityFracture
              ? 'bg-[#000000]'
              : 'bg-[#09080E]'
        }`}
        style={{
          backgroundImage: isSilverGates
            ? 'linear-gradient(270deg, rgba(20, 23, 34, 0.96) 0%, rgba(28, 33, 46, 0.98) 88%, rgba(242, 188, 69, 0.16) 100%)'
            : isRealityFracture
              ? undefined
              : `radial-gradient(ellipse 65% 45% at 62% 50%, ${visual.secondaryHex}2C 0%, transparent 72%)`,
        }}
      >
        {isSilverGates && (
          <div className="absolute inset-y-12 left-4 w-[2px] bg-gradient-to-b from-transparent via-[#F2BC45]/75 to-transparent" />
        )}
      </div>

      {/* Primary shutter / Left wing */}
      <div
        ref={panelARef}
        className={`absolute inset-0 opacity-0 will-change-transform ${
          isSilverGates
            ? 'bg-[#10131C] border-r border-[#C7CFDF]/45'
            : isRealityFracture
              ? 'bg-[#000000]'
              : 'bg-[#07060A]'
        }`}
        style={{
          backgroundImage: isSilverGates
            ? 'linear-gradient(90deg, rgba(16, 19, 28, 0.96) 0%, rgba(28, 33, 46, 0.98) 88%, rgba(242, 188, 69, 0.16) 100%)'
            : isRealityFracture
              ? undefined
              : `radial-gradient(ellipse 65% 45% at 45% 50%, ${visual.secondaryHex}36 0%, transparent 72%)`,
        }}
      >
        {isSilverGates && (
          <div className="absolute inset-y-12 right-4 w-[2px] bg-gradient-to-b from-transparent via-[#F2BC45]/75 to-transparent" />
        )}
      </div>

      {/* Weapons SMP: ARSENAL X Reality Fracture Pixel-Fragment Canvas */}
      <canvas
        ref={fractureCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Homepage: Curved Orbital Spatial Ring */}
      {isHomeOrbital && (
        <svg
          ref={orbitalArcSvgRef}
          viewBox="0 0 800 800"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(78vw,520px)] h-[min(78vw,520px)] opacity-0 will-change-transform"
        >
          <circle
            cx="400"
            cy="400"
            r="270"
            fill="none"
            stroke="#8429E8"
            strokeWidth="1.2"
            strokeOpacity="0.45"
            strokeDasharray="16 22"
          />
          <circle
            cx="400"
            cy="400"
            r="340"
            fill="none"
            stroke="#F4F2F7"
            strokeWidth="0.75"
            strokeOpacity="0.18"
          />
        </svg>
      )}

      {/* Corrupted SMP: Violet Dimensional Fractures & Momentary Chromatic Seam */}
      {isCorruptedRift && (
        <>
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
              strokeOpacity="0.85"
            />
            <path
              d="M790 210 L680 285 M815 320 L920 380 M740 470 L620 520 M770 590 L885 650"
              fill="none"
              stroke="#C084FC"
              strokeWidth="1.2"
              strokeOpacity="0.58"
            />
            <polygon
              points="735,140 755,165 730,185 718,158"
              fill="#4B0875"
              fillOpacity="0.85"
              stroke="#C084FC"
              strokeOpacity="0.45"
            />
            <polygon
              points="685,610 704,630 680,655 668,628"
              fill="#181227"
              stroke="#9B1DF5"
              strokeOpacity="0.6"
            />
            <polygon
              points="865,420 882,442 862,462 848,438"
              fill="#181227"
              stroke="#C084FC"
              strokeOpacity="0.5"
            />
          </svg>
          <div
            ref={corruptedGlitchRef}
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-24 opacity-0 will-change-transform"
            style={{
              background:
                'linear-gradient(90deg, rgba(155,29,245,0.18), rgba(56,189,248,0.08), rgba(192,132,252,0.18))',
            }}
          />
        </>
      )}

      {/* Metallic / Ember Specular Sweep Layer (Ranked & Weapons) */}
      {(isSilverGates || isRealityFracture) && (
        <div
          ref={metallicSweepRef}
          className="pointer-events-none absolute inset-y-0 w-[38vw] opacity-0 -skew-x-12 will-change-transform"
          style={{
            background: isRealityFracture
              ? 'linear-gradient(90deg, transparent, rgba(224, 164, 91, 0.22), rgba(243, 236, 224, 0.14), transparent)'
              : 'linear-gradient(90deg, transparent, rgba(226, 230, 239, 0.24), rgba(242, 188, 69, 0.16), transparent)',
          }}
        />
      )}

      {/* Celestial Vertical Light Veil (Ranked Golden Directional Lighting) */}
      <div
        ref={verticalLightRef}
        className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[min(36vw,340px)] opacity-0 origin-center will-change-transform pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 50% 80% at 50% 50%, rgba(242, 188, 69, 0.22) 0%, rgba(213, 220, 235, 0.1) 45%, transparent 75%)',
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

      {/* Experimental Editorial Kinetic Typographic Mask (Rules / Kit Rules) */}
      {isEditorialMask && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
          <div
            ref={editorialWordRef}
            className="font-display text-4xl sm:text-6xl md:text-7xl font-bold uppercase text-[#F4F2F7] opacity-0 text-center"
            style={{ clipPath: 'inset(0 100% 0 0)' }}
          >
            {activeTransition?.targetLabel || visual.label}
          </div>
        </div>
      )}

      {/* Shared-Element Official Concept / Home Logo Flight Container */}
      {shared && (
        <div
          ref={sharedFlightRef}
          style={{ perspective: '900px' }}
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
        style={{ perspective: '900px' }}
        className="absolute inset-0 flex flex-col items-center justify-center gap-4 opacity-0 will-change-transform pointer-events-none"
      >
        <div ref={crestRotateRef} className="will-change-transform">
          {!shared &&
            (activeTransition?.kind === 'ranked' ? (
              <ConceptMark id="ranked" sizeClassName="w-20 h-20" />
            ) : activeTransition?.kind === 'corrupted' ? (
              <ConceptMark id="corrupted" sizeClassName="w-20 h-20" />
            ) : activeTransition?.kind === 'weapons' ? (
              <ConceptMark id="weapons" sizeClassName="w-20 h-20" />
            ) : (
              <RivalzLogo size="sm" className="opacity-95" />
            ))}
        </div>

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
