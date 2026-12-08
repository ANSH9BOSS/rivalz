import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, Check, Copy, Volume2, VolumeX } from 'lucide-react';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../config/brand';
import { useAudio } from '../engine/audio/AudioContext';
import { useIntro } from '../engine/intro/IntroContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { heroAmbientAudio } from '../scenes/hero/HeroAmbientAudio';
import {
  HERO_TIMELINE_CONFIG,
  clamp01,
  computeHeroTimelineState,
  type HeroTimelineState,
} from '../scenes/hero/heroTimelineConfig';
import { RivalzHeroLogoScene } from '../scenes/hero/RivalzHeroLogoScene';
import { ConceptLogoShowcase } from '../components/concepts/ConceptLogoShowcase';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { EditorialReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

gsap.registerPlugin(ScrollTrigger);

export const HomePage: React.FC<{
  onHeroReady?: () => void;
}> = ({ onHeroReady }) => {
  const { capabilities } = usePerformance();
  const { introPhase, setHeroReady } = useIntro();
  const { playSfx } = useAudio();
  const { registerHeroUiRetract } = useRouteTransition();
  const { serverAddress, copied, copyIp } = useCopyServerIp();

  const heroTrackRef = useRef<HTMLElement>(null);
  const overviewRef = useRef<HTMLElement>(null);
  const heroScrollProgressRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Direct DOM refs for 60fps compositor updates (zero per-frame React re-renders)
  const progressRailFillRef = useRef<HTMLDivElement>(null);
  const chapterNavRef = useRef<HTMLDivElement>(null);
  const firstPanelRef = useRef<HTMLDivElement>(null);
  const secondPanelRef = useRef<HTMLDivElement>(null);
  const ctaGroupRef = useRef<HTMLDivElement>(null);

  const [heroUiRetracting, setHeroUiRetracting] = useState(false);
  const [discordDialogOpen, setDiscordDialogOpen] = useState(false);
  const [activeChapter, setActiveChapter] = useState(0);
  const [captionPhase, setCaptionPhase] = useState<'opening' | 'pillars'>('opening');
  const [panelInteractive, setPanelInteractive] = useState(false);
  const [heroAudioEnabled, setHeroAudioEnabled] = useState(false);

  const lastChapterRef = useRef(0);
  const lastCaptionRef = useRef<'opening' | 'pillars'>('opening');
  const lastInteractiveRef = useRef(false);

  const handleSceneReady = useCallback(() => {
    setHeroReady(true);
    onHeroReady?.();
  }, [setHeroReady, onHeroReady]);

  useEffect(() => {
    registerHeroUiRetract((retracting) => {
      setHeroUiRetracting(retracting);
    });

    return () => {
      registerHeroUiRetract(null);
      heroAmbientAudio.disable();
    };
  }, [registerHeroUiRetract]);

  // Pointer-responsive subtle WebGL light & camera parallax
  useEffect(() => {
    if (capabilities.isTouchDevice) return;
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    const onLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [capabilities.isTouchDevice]);

  // Native smooth scroll progress calculation across multi-phase Hero Track (Lenis & native scroll friendly)
  useEffect(() => {
    const updateScrollProgress = () => {
      const el = heroTrackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = clamp01(-rect.top / scrollable);
      heroScrollProgressRef.current = raw;
    };

    updateScrollProgress();
    window.addEventListener('scroll', updateScrollProgress, { passive: true });
    window.addEventListener('resize', updateScrollProgress, { passive: true });

    return () => {
      window.removeEventListener('scroll', updateScrollProgress);
      window.removeEventListener('resize', updateScrollProgress);
    };
  }, []);

  // Direct DOM synchronization driven from damped WebGL animation frame
  const handleTimelineFrame = useCallback((st: HeroTimelineState) => {
    if (progressRailFillRef.current) {
      progressRailFillRef.current.style.transform = `scaleY(${Math.max(0.03, st.progress).toFixed(4)})`;
    }

    if (chapterNavRef.current) {
      const navAlpha = clamp01(1 - (st.firstPanelOpacity * 1.15 + st.secondPanelOpacity * 1.15));
      chapterNavRef.current.style.opacity = navAlpha.toFixed(3);
      chapterNavRef.current.style.pointerEvents = navAlpha > 0.25 ? 'auto' : 'none';
    }

    if (firstPanelRef.current) {
      const enter = st.firstPanelProgress;
      const exit = st.firstPanelExitProgress;
      const opacity = st.firstPanelOpacity;
      const yShift = (1 - enter) * 26 - exit * 22;
      firstPanelRef.current.style.opacity = opacity.toFixed(3);
      firstPanelRef.current.style.transform = `translate3d(0, ${yShift.toFixed(1)}px, 0)`;
      firstPanelRef.current.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
    }

    if (secondPanelRef.current) {
      const enter = st.secondPanelProgress;
      const opacity = st.secondPanelOpacity;
      const yShift = (1 - enter) * 28;
      secondPanelRef.current.style.opacity = opacity.toFixed(3);
      secondPanelRef.current.style.transform = `translate3d(0, ${yShift.toFixed(1)}px, 0)`;
      secondPanelRef.current.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
    }

    if (ctaGroupRef.current) {
      const ctaAlpha = st.ctaOpacity;
      const ctaY = (1 - st.ctaProgress) * 16;
      ctaGroupRef.current.style.opacity = ctaAlpha.toFixed(3);
      ctaGroupRef.current.style.transform = `translate3d(0, ${ctaY.toFixed(1)}px, 0)`;
    }

    heroAmbientAudio.updateScroll(st.progress);

    if (lastChapterRef.current !== st.activeChapterIndex) {
      lastChapterRef.current = st.activeChapterIndex;
      setActiveChapter(st.activeChapterIndex);
      if (st.progress < 0.65) {
        heroAmbientAudio.triggerChapterCue(st.activeChapterIndex);
      }
    }

    if (lastCaptionRef.current !== st.captionPhase) {
      lastCaptionRef.current = st.captionPhase;
      setCaptionPhase(st.captionPhase);
    }

    const canInteractCta = st.ctaOpacity > 0.45;
    if (lastInteractiveRef.current !== canInteractCta) {
      lastInteractiveRef.current = canInteractCta;
      setPanelInteractive(canInteractCta);
    }
  }, []);

  // Sync initial frame once cleanly for static / reducedMotion environments
  useEffect(() => {
    handleTimelineFrame(computeHeroTimelineState(heroScrollProgressRef.current));
  }, [handleTimelineFrame]);

  useEffect(() => {
    if (capabilities.reducedMotion || !overviewRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('[data-gsap-reveal]', {
        y: 20,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: overviewRef.current,
          start: 'top 80%',
          once: true,
        },
      });
    }, overviewRef);
    return () => ctx.revert();
  }, [capabilities.reducedMotion]);

  const scrollToOverview = () => {
    playSfx('click');
    const el = document.getElementById('overview');
    el?.scrollIntoView({
      behavior: capabilities.reducedMotion ? 'auto' : 'smooth',
    });
  };

  const scrollToChapter = (targetProgress: number) => {
    playSfx('click');
    const el = heroTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetY = docTop + clamp01(targetProgress) * scrollable;
    window.scrollTo({
      top: targetY,
      behavior: capabilities.reducedMotion ? 'auto' : 'smooth',
    });
  };

  const toggleHeroAudio = () => {
    const next = !heroAudioEnabled;
    setHeroAudioEnabled(next);
    heroAmbientAudio.setEnabled(next);
  };

  const overlayReady = introPhase !== 'active' && !heroUiRetracting;
  const captionText =
    captionPhase === 'pillars'
      ? 'THREE CONCEPTS. ONE WORLD OF RIVALRY.'
      : 'BUILT FOR RIVALS.';

  const trackHeightClass = capabilities.reducedMotion
    ? 'h-[135vh]'
    : 'h-[260vh] md:h-[320vh] lg:h-[400vh]';

  return (
    <>
      <DiscordInviteDialog
        open={discordDialogOpen}
        onClose={() => setDiscordDialogOpen(false)}
      />

      {/* 1. HERO ENGINE V4 — SCROLL-DRIVEN WEBGL CINEMATIC EXPERIENCE */}
      <section
        ref={heroTrackRef}
        aria-label="Rivalz SMP cinematic hero experience"
        className={`relative w-full bg-[#050507] ${trackHeightClass}`}
      >
        {/* Screen-reader semantic statement stream */}
        <div className="sr-only">
          <h1>RivalzSmp — Built for Rivals. No Limits. Your Legacy.</h1>
          <p>
            Three Concepts. Endless Rivalries. Explore Corrupted SMP, Ranked SMP and
            Weapons SMP on a semi-private Minecraft SMP built for rivals.
          </p>
        </div>

        {/* Persistent Sticky WebGL & Editorial Stage */}
        <div className="sticky top-0 h-[100svh] min-h-[600px] w-full overflow-hidden bg-[#050507]">
          {/* Subtle Atmospheric Film Grain */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] rivalz-grain opacity-60"
          />

          {/* Single Unified WebGL Canvas: Void Backdrop + Particles + Curved Ribbons + Persistent 3D Logo */}
          <div
            className={`absolute inset-0 z-[2] transition-all duration-500 ${
              heroUiRetracting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
            }`}
          >
            <RivalzHeroLogoScene
              pointerRef={pointerRef}
              externalScrollProgressRef={heroScrollProgressRef}
              freezeTimeline={heroUiRetracting}
              onTimelineFrame={handleTimelineFrame}
              onSceneReady={handleSceneReady}
            />
          </div>

          {/* Left Minimal Chapter Index (01..05) */}
          <nav
            ref={chapterNavRef}
            aria-label="Hero sequence chapters"
            className={`hidden md:flex absolute left-6 lg:left-10 top-1/2 -translate-y-1/2 z-20 flex-col gap-3.5 transition-opacity duration-300 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {HERO_TIMELINE_CONFIG.words.map((word) => {
              const isActive = activeChapter === word.index;
              return (
                <button
                  key={word.chapter}
                  type="button"
                  onClick={() => scrollToChapter(word.centerProgress)}
                  aria-label={`Jump to chapter ${word.chapter}: ${word.text}`}
                  aria-current={isActive ? 'step' : undefined}
                  className="group flex items-center gap-2.5 text-left py-1 rivalz-focus"
                >
                  <span
                    aria-hidden="true"
                    className={`h-[1px] transition-all duration-300 ${
                      isActive
                        ? 'w-5 bg-[#932EFF]'
                        : 'w-2.5 bg-white/25 group-hover:w-4 group-hover:bg-white/60'
                    }`}
                  />
                  <span
                    className={`font-mono-tech text-[11px] tracking-[0.16em] tabular-nums transition-colors duration-200 ${
                      isActive
                        ? 'text-[#F5F2F8]'
                        : 'text-[#8E8899]/65 group-hover:text-[#F5F2F8]'
                    }`}
                  >
                    {word.chapter}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Minimal Vertical Scroll Progress Rail */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-5 md:right-8 top-1/2 -translate-y-1/2 z-20 transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="h-24 md:h-32 w-[2px] bg-white/12 overflow-hidden">
              <div
                ref={progressRailFillRef}
                className="h-full w-full bg-[#932EFF] origin-top will-change-transform"
                style={{ transform: 'scaleY(0.03)' }}
              />
            </div>
          </div>

          {/* PHASE THREE — Left Integrated Editorial Panel (0.72 .. 0.88) */}
          <div
            ref={firstPanelRef}
            className="pointer-events-none absolute z-20 left-5 right-5 bottom-20 md:bottom-auto md:right-auto md:left-12 lg:left-20 md:top-1/2 md:-translate-y-1/2 max-w-[440px] will-change-transform"
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#932EFF] mb-3">
              Three Realms
            </p>
            <h2
              className="text-[clamp(1.85rem,3.6vw,3.15rem)] leading-[0.98] tracking-[-0.015em] uppercase text-[#F5F2F8]"
              style={{ fontFamily: "'Anton', var(--font-display)" }}
            >
              Three Concepts. Endless Rivalries.
            </h2>
            <p className="mt-4 max-w-[36ch] text-sm md:text-base leading-relaxed text-[#A8A3B5]">
              Explore Corrupted SMP, Ranked SMP and Weapons SMP.
            </p>
          </div>

          {/* PHASE FOUR — Right Integrated Editorial Panel + Functional CTAs (0.88 .. 1.00) */}
          <div
            ref={secondPanelRef}
            className="pointer-events-none absolute z-20 left-5 right-5 bottom-16 md:bottom-auto md:left-auto md:right-12 lg:right-20 md:top-1/2 md:-translate-y-1/2 max-w-[470px] will-change-transform"
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            <p className="text-xs font-medium tracking-[0.16em] uppercase text-[#932EFF] mb-3">
              Semi-Private SMP
            </p>
            <h2
              className="text-[clamp(1.95rem,3.8vw,3.35rem)] leading-[0.98] tracking-[-0.015em] uppercase text-[#F5F2F8]"
              style={{ fontFamily: "'Anton', var(--font-display)" }}
            >
              Your World. Your Rivalry.
            </h2>
            <p className="mt-4 max-w-[38ch] text-sm md:text-base leading-relaxed text-[#A8A3B5]">
              A semi-private Minecraft SMP built for rivals.
            </p>

            {/* Functional Actions Reveal (0.95 .. 1.00) */}
            <div
              ref={ctaGroupRef}
              className={`mt-7 flex flex-col items-start gap-4 will-change-transform ${
                panelInteractive ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
              style={{ opacity: 0 }}
            >
              <div className="flex flex-wrap items-center gap-3.5">
                {BRAND_CONFIG.discordInviteUrl ? (
                  <Button
                    variant="primary"
                    href={BRAND_CONFIG.discordInviteUrl}
                    external
                    className="group"
                  >
                    <span>Join Discord</span>
                    <ArrowDiagonalIcon
                      size={13}
                      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    onClick={() => setDiscordDialogOpen(true)}
                    className="group"
                  >
                    <span>Join Discord</span>
                    <ArrowDiagonalIcon
                      size={13}
                      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </Button>
                )}

                <Button variant="outlined" to="/concepts" className="group">
                  <span>Explore Concepts</span>
                </Button>
              </div>

              <button
                type="button"
                onClick={() => void copyIp()}
                data-cursor="copy"
                aria-label={`Copy server address ${serverAddress}`}
                className="group inline-flex items-center gap-2.5 py-1 text-xs font-mono-tech tracking-[0.06em] text-[#C4C0CE] hover:text-[#FFFFFF] transition-colors rivalz-focus"
              >
                <span>{serverAddress}</span>
                {copied ? (
                  <span className="inline-flex items-center gap-1 text-[#A855F7]">
                    <Check size={13} />
                    <span>Copied</span>
                  </span>
                ) : (
                  <Copy
                    size={13}
                    className="text-[#8E8899] group-hover:text-[#F5F2F8] transition-colors"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Bottom Centered Dynamic Editorial Caption */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 z-20 hidden sm:flex items-center transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span className="font-mono-tech text-[11px] tracking-[0.22em] uppercase text-[#8E8899] whitespace-nowrap">
              {captionText}
            </span>
          </div>

          {/* Bottom Left Optional Hero Ambient Audio Toggle (Default OFF) */}
          <div
            className={`absolute bottom-5 left-5 md:left-10 z-30 transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={toggleHeroAudio}
              aria-pressed={heroAudioEnabled}
              aria-label={heroAudioEnabled ? 'Mute ambient hero sound' : 'Enable ambient hero sound'}
              className="inline-flex items-center gap-2 py-1.5 px-2.5 text-[11px] font-mono-tech tracking-[0.08em] uppercase text-[#8E8899] hover:text-[#F5F2F8] transition-colors min-h-[36px] rivalz-focus"
            >
              {heroAudioEnabled ? <Volume2 size={13} className="text-[#932EFF]" /> : <VolumeX size={13} />}
              <span>{heroAudioEnabled ? 'Audio On' : 'Audio Off'}</span>
            </button>
          </div>

          {/* Bottom Right Direct Continue / Skip Control */}
          <div
            className={`absolute bottom-5 right-5 md:right-8 z-30 transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={scrollToOverview}
              data-cursor="clickable"
              aria-label="Skip scroll intro to overview"
              className="inline-flex items-center gap-1.5 py-1.5 px-2.5 text-[11px] font-mono-tech tracking-[0.12em] uppercase text-[#8E8899] hover:text-[#F5F2F8] transition-colors min-h-[36px] rivalz-focus"
            >
              <span>Explore Concepts</span>
              <ArrowDown size={12} />
            </button>
          </div>
        </div>
      </section>

      {/* 2. SEMI-PRIVATE SMP OVERVIEW */}
      <section
        id="overview"
        ref={overviewRef}
        className="relative border-t border-white/[0.08] bg-[#08070B]"
      >
        <div className="mx-auto max-w-[1360px] px-5 py-24 md:px-10 md:py-36">
          <div className="max-w-3xl space-y-6">
            <p
              data-gsap-reveal
              className="text-sm font-medium text-[#8429E8]"
            >
              Semi-Private SMP
            </p>
            <EditorialReveal personality="luxury">
              <h2 className="font-display text-[clamp(2rem,4vw,3.5rem)] font-bold tracking-[-0.025em] leading-[1.04] text-[#F4F2F7]">
                Survival. Competition. Community.
              </h2>
            </EditorialReveal>
            <p
              data-gsap-reveal
              className="max-w-[52ch] text-base md:text-lg leading-relaxed text-[#A4A0AC]"
            >
              {BRAND_CONFIG.name} is an independent semi-private server designed
              for competitive survival without public network clutter.
            </p>
          </div>

          <div
            data-gsap-reveal
            className="mt-14 pt-8 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-10"
          >
            <div>
              <p className="text-xs text-[#726E7C]">Server Address</p>
              <p className="mt-1.5 font-mono-tech text-sm text-[#F4F2F7]">
                {BRAND_CONFIG.serverAddress}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#726E7C]">Team Limit</p>
              <p className="mt-1.5 text-sm text-[#F4F2F7] tabular-nums">
                {BRAND_CONFIG.teamLimit} Players Maximum
              </p>
            </div>
            <div>
              <p className="text-xs text-[#726E7C]">Maces</p>
              <p className="mt-1.5 text-sm text-[#F4F2F7]">
                Unlimited under approved kit rules
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CONCEPT WORLDS — Interactive Concept Logo Presentations */}
      <section className="relative border-t border-white/[0.08] bg-[#08070B]">
        <div className="mx-auto max-w-[1360px] px-5 py-24 md:px-10 md:py-32">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-10 border-b border-white/[0.08] mb-10">
            <div>
              <p className="text-sm font-medium text-[#8429E8] mb-2">
                SMP Concepts
              </p>
              <EditorialReveal personality="luxury">
                <h2 className="font-display text-[clamp(1.9rem,3.6vw,3.15rem)] font-bold tracking-[-0.025em] leading-[1.04] text-[#F4F2F7]">
                  Three Directions
                </h2>
              </EditorialReveal>
            </div>
            <Button variant="textLink" to="/concepts">
              <span>Explore Concepts</span>
              <ArrowDiagonalIcon size={14} />
            </Button>
          </div>

          <ConceptLogoShowcase />
        </div>
      </section>
    </>
  );
};
