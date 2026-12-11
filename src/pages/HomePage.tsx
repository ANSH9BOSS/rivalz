import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Copy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import gsap from 'gsap';
import { BRAND_CONFIG } from '../config/brand';
import { CONCEPT_LIST } from '../design-system/themes/concepts';
import { useAudio } from '../engine/audio/AudioContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { useIntro } from '../engine/intro/IntroContext';
import { globalMotionDirector } from '../engine/motion/GlobalMotionDirector';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { heroAmbientAudio } from '../scenes/hero/HeroAmbientAudio';
import {
  HERO_CONCEPT_LIGHTING,
  HERO_CONCEPT_ORDER,
} from '../scenes/hero/HeroConceptCarousel3D';
import {
  HERO_SEQUENCE_CHAPTERS,
  clamp01,
  computeHeroTimelineState,
  type HeroTimelineState,
} from '../scenes/hero/heroTimelineConfig';
import { MaskedSlideText } from '../components/corrupted/corruptions/MaskedSlideText';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

const RivalzHeroLogoSceneLazy = React.lazy(() =>
  import('../scenes/hero/RivalzHeroLogoScene').then((m) => ({
    default: m.RivalzHeroLogoScene,
  })),
);

const CONCEPT_DESCRIPTIONS: Record<string, string> = {
  corrupted:
    'Nine Corruptions, the dynamic Watt Engine (-3 to +5), Mythical Arsenal, and Obsidian Rebirth Altar.',
  ranked:
    'Competitive seasons calibrated with metallic silver precision, trophy gold hierarchy, and the Dragon Egg.',
  weapons:
    'Forged metallic silver blades and restrained amber weaponry inside the ARSENAL X spatial exhibition.',
};

export const HomePage: React.FC<{
  onHeroReady?: () => void;
}> = ({ onHeroReady }) => {
  const { capabilities } = usePerformance();
  const { introPhase, setHeroReady } = useIntro();
  const { preferences, setAudioEnabled, playSfx } = useAudio();
  const { menuOpen, preservedStateRef, updatePreservedState } =
    useCinematicDirector();
  const {
    registerHeroUiRetract,
    navigateWithTransition,
    prefetchRoute,
    isTransitioning,
  } = useRouteTransition();
  const isTransitioningRef = useRef(isTransitioning);
  isTransitioningRef.current = isTransitioning;
  const { serverAddress, copied, copyIp } = useCopyServerIp();

  const heroTrackRef = useRef<HTMLElement>(null);
  const heroScrollProgressRef = useRef<number>(
    preservedStateRef.current.homeScrollProgress,
  );
  const scrollTweenRef = useRef<gsap.core.Tween | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const conceptFloatRef = useRef<number>(
    preservedStateRef.current.homeConceptIndex,
  );

  // Direct DOM refs for 60fps compositor updates (zero per-frame React re-renders)
  const progressRailFillRef = useRef<HTMLDivElement>(null);
  const firstPanelRef = useRef<HTMLDivElement>(null);
  const conceptPanelRef = useRef<HTMLDivElement>(null);
  const secondPanelRef = useRef<HTMLDivElement>(null);
  const ctaGroupRef = useRef<HTMLDivElement>(null);

  const [heroUiRetracting, setHeroUiRetracting] = useState(false);
  const [discordDialogOpen, setDiscordDialogOpen] = useState(false);
  const [activeSequenceIndex, setActiveSequenceIndex] = useState(0);
  const [captionText, setCaptionText] = useState('BUILT FOR RIVALS.');
  const [conceptInteractive, setConceptInteractive] = useState(false);
  const [joiningInteractive, setJoiningInteractive] = useState(false);

  // Sequence 03: local Concept Carousel selection preserved across routes
  const [activeConceptIndex, setActiveConceptIndex] = useState<number>(
    () => preservedStateRef.current.homeConceptIndex,
  );
  const [conceptDirection, setConceptDirection] = useState<1 | -1>(1);

  const lastSeqRef = useRef(0);
  const lastCaptionTextRef = useRef('BUILT FOR RIVALS.');
  const lastConceptInteractiveRef = useRef(false);
  const lastJoiningInteractiveRef = useRef(false);
  const conceptSwipeRef = useRef<{ x: number; y: number } | null>(null);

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

  // Pointer-responsive subtle WebGL light & camera parallax via GlobalMotionDirector
  useEffect(() => {
    if (capabilities.isTouchDevice) return;
    return globalMotionDirector.subscribePointer((ptr) => {
      pointerRef.current.x = ptr.x;
      pointerRef.current.y = ptr.y;
    });
  }, [capabilities.isTouchDevice]);

  // Native smooth scroll progress across single unified Hero track
  useEffect(() => {
    const savedY = preservedStateRef.current.homeScrollY;
    let restoringMount = false;
    if (savedY > 2 && Math.abs(window.scrollY - savedY) > 2) {
      restoringMount = true;
      window.scrollTo(0, savedY);
      window.setTimeout(() => {
        restoringMount = false;
      }, 180);
    }

    const updateScrollProgress = () => {
      const el = heroTrackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = clamp01(-rect.top / scrollable);
      heroScrollProgressRef.current = raw;
      if (!restoringMount && !isTransitioningRef.current) {
        updatePreservedState({
          homeScrollY: window.scrollY,
          homeScrollProgress: raw,
        });
      }
    };

    updateScrollProgress();
    const cancelAutoScroll = () => {
      scrollTweenRef.current?.kill();
    };
    window.addEventListener('scroll', updateScrollProgress, { passive: true });
    window.addEventListener('resize', updateScrollProgress, { passive: true });
    window.addEventListener('wheel', cancelAutoScroll, { passive: true });
    window.addEventListener('touchstart', cancelAutoScroll, { passive: true });

    return () => {
      scrollTweenRef.current?.kill();
      window.removeEventListener('scroll', updateScrollProgress);
      window.removeEventListener('resize', updateScrollProgress);
      window.removeEventListener('wheel', cancelAutoScroll);
      window.removeEventListener('touchstart', cancelAutoScroll);
    };
  }, [preservedStateRef, updatePreservedState]);

  const selectConcept = useCallback(
    (nextIdx: number) => {
      const wrapped = ((nextIdx % HERO_CONCEPT_ORDER.length) + HERO_CONCEPT_ORDER.length) %
        HERO_CONCEPT_ORDER.length;
      if (wrapped === activeConceptIndex) return;
      const diff =
        (wrapped - activeConceptIndex + HERO_CONCEPT_ORDER.length) %
        HERO_CONCEPT_ORDER.length;
      setConceptDirection(diff === HERO_CONCEPT_ORDER.length - 1 ? -1 : 1);
      setActiveConceptIndex(wrapped);
      updatePreservedState({ homeConceptIndex: wrapped });
      playSfx('click');
    },
    [activeConceptIndex, playSfx, updatePreservedState],
  );

  // Direct DOM synchronization driven from damped WebGL animation frame
  const handleTimelineFrame = useCallback((st: HeroTimelineState) => {
    if (progressRailFillRef.current) {
      progressRailFillRef.current.style.transform = `scaleY(${Math.max(0.03, st.progress).toFixed(4)})`;
    }

    // Sequence 02: Introduction
    if (firstPanelRef.current) {
      const enter = st.firstPanelProgress;
      const exit = st.firstPanelExitProgress;
      const opacity = st.firstPanelOpacity;
      const yShift = (1 - enter) * 26 - exit * 22;
      firstPanelRef.current.style.opacity = opacity.toFixed(3);
      firstPanelRef.current.style.transform = `translate3d(0, ${yShift.toFixed(1)}px, 0)`;
      firstPanelRef.current.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
    }

    // Sequence 03: Concept Exhibition
    if (conceptPanelRef.current) {
      const enter = st.conceptsEnterProgress;
      const exit = st.conceptsExitProgress;
      const opacity = st.conceptsOpacity;
      const yShift = (1 - enter) * 26 - exit * 24;
      conceptPanelRef.current.style.opacity = opacity.toFixed(3);
      conceptPanelRef.current.style.transform = `translate3d(0, ${yShift.toFixed(1)}px, 0)`;
      conceptPanelRef.current.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
    }

    // Sequence 04: Joining Experience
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

    if (lastSeqRef.current !== st.activeChapterIndex) {
      lastSeqRef.current = st.activeChapterIndex;
      setActiveSequenceIndex(st.activeChapterIndex);
      if (st.progress < 0.72) {
        heroAmbientAudio.triggerChapterCue(st.activeChapterIndex);
      }
    }

    if (lastCaptionTextRef.current !== st.captionText) {
      lastCaptionTextRef.current = st.captionText;
      setCaptionText(st.captionText);
    }

    const canConcept = st.conceptsOpacity > 0.45;
    if (lastConceptInteractiveRef.current !== canConcept) {
      lastConceptInteractiveRef.current = canConcept;
      setConceptInteractive(canConcept);
    }

    const canJoin = st.ctaOpacity > 0.45;
    if (lastJoiningInteractiveRef.current !== canJoin) {
      lastJoiningInteractiveRef.current = canJoin;
      setJoiningInteractive(canJoin);
    }
  }, []);

  // Keyboard Left/Right navigation inside Concept Exhibition
  useEffect(() => {
    if (!conceptInteractive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectConcept(activeConceptIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectConcept(activeConceptIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [conceptInteractive, activeConceptIndex, selectConcept]);

  // Sync initial frame once cleanly for static / reducedMotion environments
  useEffect(() => {
    handleTimelineFrame(computeHeroTimelineState(heroScrollProgressRef.current));
  }, [handleTimelineFrame]);

  const scrollToSequence = useCallback(
    (targetProgress: number) => {
      playSfx('click');
      const el = heroTrackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const docTop = window.scrollY + rect.top;
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const clamped = clamp01(targetProgress);
      const targetY = docTop + clamped * scrollable;

      scrollTweenRef.current?.kill();
      if (capabilities.reducedMotion) {
        window.scrollTo(0, targetY);
        heroScrollProgressRef.current = clamped;
        return;
      }

      const proxy = { y: window.scrollY };
      scrollTweenRef.current = gsap.to(proxy, {
        y: targetY,
        duration: 0.34,
        ease: 'power2.out',
        onUpdate: () => {
          window.scrollTo(0, proxy.y);
        },
      });
    },
    [capabilities.reducedMotion, playSfx],
  );

  const heroAudioEnabled = !preferences.muted;

  const toggleHeroAudio = () => {
    const next = !heroAudioEnabled;
    setAudioEnabled(next);
    heroAmbientAudio.setEnabled(next);
  };

  const activeConceptId = HERO_CONCEPT_ORDER[activeConceptIndex] ?? 'corrupted';
  const activeConceptTheme =
    CONCEPT_LIST.find((c) => c.id === activeConceptId) ?? CONCEPT_LIST[0];
  const activeConceptLighting = HERO_CONCEPT_LIGHTING[activeConceptId];

  const overlayReady = introPhase !== 'active' && !heroUiRetracting;
  const trackHeightClass = capabilities.reducedMotion
    ? 'h-[135vh]'
    : 'h-[260vh] md:h-[310vh] lg:h-[340vh]';

  const quickJumpTarget = activeSequenceIndex < 2 ? 0.64 : 0.96;
  const quickJumpLabel = activeSequenceIndex < 2 ? 'Concepts' : 'Join Now';

  return (
    <>
      <DiscordInviteDialog
        open={discordDialogOpen}
        onClose={() => setDiscordDialogOpen(false)}
      />

      {/* UNIFIED PERSISTENT 100SVH HERO EXPERIENCE (SEQUENCES 01..04) */}
      <section
        ref={heroTrackRef}
        aria-label="Rivalz SMP unified cinematic hero experience"
        className={`relative w-full bg-[#050507] ${trackHeightClass}`}
      >
        <div className="sr-only">
          <h1>Rivalz SMP — Built for Rivals. No Limits. Your Legacy.</h1>
          <p>
            A semi-private Minecraft SMP built for rivals. Explore Corrupted SMP, Ranked
            SMP, and Weapons SMP at {BRAND_CONFIG.serverAddress}.
          </p>
        </div>

        {/* Single Persistent Sticky WebGL & Editorial Viewport Stage */}
        <div className="sticky top-0 h-[100svh] min-h-[480px] md:min-h-[600px] w-full overflow-hidden bg-[#050507]">
          {/* Subtle Atmospheric Film Grain */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] rivalz-grain opacity-60"
          />

          {/* Unified WebGL Stage: Void Backdrop + Particles + Ribbons + Rivalz 3D Logo + Concept Carousel */}
          <div
            className={`absolute inset-0 z-[2] transition-all duration-500 ${
              heroUiRetracting ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
            }`}
          >
            <Suspense fallback={null}>
              <RivalzHeroLogoSceneLazy
                pointerRef={pointerRef}
                externalScrollProgressRef={heroScrollProgressRef}
                freezeTimeline={heroUiRetracting || menuOpen}
                activeConceptIndex={activeConceptIndex}
                conceptFloatRef={conceptFloatRef}
                onSelectConcept={selectConcept}
                onOpenActiveConcept={(conceptId) => {
                  if (!conceptInteractive) return;
                  navigateWithTransition(`/concepts/${conceptId}`, {
                    realmCameraHint: conceptId,
                    sharedLogoId: conceptId,
                  });
                }}
                onTimelineFrame={handleTimelineFrame}
                onSceneReady={handleSceneReady}
              />
            </Suspense>
          </div>

          {/* Persistent Left Direct Sequence Navigator (01 Identity .. 04 Join) */}
          <nav
            aria-label="Hero experience sequences"
            className={`hidden md:flex absolute left-5 lg:left-6 top-1/2 -translate-y-1/2 z-30 flex-col gap-2.5 transition-opacity duration-300 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {HERO_SEQUENCE_CHAPTERS.map((seq, idx) => {
              const isActive = activeSequenceIndex === idx;
              return (
                <button
                  key={seq.id}
                  type="button"
                  onClick={() => scrollToSequence(seq.targetProgress)}
                  aria-label={`Jump to sequence ${seq.chapter}: ${seq.label}`}
                  aria-current={isActive ? 'step' : undefined}
                  className="group flex items-center gap-2 text-left py-1 rivalz-focus"
                >
                  <span
                    aria-hidden="true"
                    className={`h-[1px] transition-all duration-300 ${
                      isActive
                        ? 'w-4 bg-[#932EFF]'
                        : 'w-2 bg-white/25 group-hover:w-3.5 group-hover:bg-white/60'
                    }`}
                  />
                  <span
                    className={`font-mono-tech text-[10px] tracking-[0.14em] uppercase tabular-nums transition-colors duration-200 whitespace-nowrap ${
                      isActive
                        ? 'text-[#F5F2F8]'
                        : 'text-[#A8A3B5]/65 group-hover:text-[#F5F2F8]'
                    }`}
                  >
                    {seq.chapter} {seq.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Compact Top Sequence Strip for Mobile Viewports */}
          <nav
            aria-label="Mobile hero sequence selector"
            className={`md:hidden absolute top-[calc(58px+var(--safe-top))] left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-3 py-1 border-b border-white/10 transition-opacity duration-300 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {HERO_SEQUENCE_CHAPTERS.map((seq, idx) => {
              const isActive = activeSequenceIndex === idx;
              return (
                <button
                  key={seq.id}
                  type="button"
                  onClick={() => scrollToSequence(seq.targetProgress)}
                  aria-label={`Jump to mobile sequence ${seq.chapter}: ${seq.label}`}
                  aria-current={isActive ? 'step' : undefined}
                  className={`min-h-[44px] min-w-[44px] font-mono-tech text-[10px] tracking-[0.14em] uppercase py-1 px-1.5 transition-colors ${
                    isActive ? 'text-[#F5F2F8] border-b border-[#932EFF]' : 'text-[#A8A3B5]/75'
                  }`}
                >
                  {seq.chapter}
                </button>
              );
            })}
          </nav>

          {/* Right Minimal Vertical Scroll Progress Rail */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-20 transition-opacity duration-500 ${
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

          {/* SEQUENCE 02 — INTRODUCTION OVERLAY (Logo shifted right) */}
          <div
            ref={firstPanelRef}
            className="pointer-events-none absolute z-20 left-5 right-5 bottom-20 md:bottom-auto md:right-auto md:left-40 lg:left-48 md:top-1/2 md:-translate-y-1/2 max-w-[390px] will-change-transform"
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            <p className="font-mono-tech text-[11px] tracking-[0.18em] uppercase text-[#932EFF] mb-2.5">
              Semi-Private SMP
            </p>
            <h2
              data-motion-fragment-text="true"
              className="text-[clamp(1.75rem,3.4vw,3.05rem)] leading-[0.98] tracking-[-0.015em] uppercase text-[#F5F2F8]"
              style={{ fontFamily: "'Anton', var(--font-display)" }}
            >
              A Semi-Private Minecraft SMP Built For Rivals.
            </h2>
            <div className="mt-5 pt-4 border-t border-white/12 text-xs font-mono-tech tracking-[0.06em] text-[#A8A3B5]">
              <span>{BRAND_CONFIG.serverAddress}</span>
            </div>
          </div>

          {/* SEQUENCE 03 — INTERACTIVE CONCEPT EXHIBITION OVERLAY */}
          <div
            ref={conceptPanelRef}
            onTouchStart={(e) => {
              if (!conceptInteractive || e.touches.length !== 1) return;
              conceptSwipeRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
              };
            }}
            onTouchEnd={(e) => {
              if (!conceptInteractive || !conceptSwipeRef.current) return;
              const dx = e.changedTouches[0].clientX - conceptSwipeRef.current.x;
              const dy = e.changedTouches[0].clientY - conceptSwipeRef.current.y;
              conceptSwipeRef.current = null;
              if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
                selectConcept(activeConceptIndex + (dx < 0 ? 1 : -1));
              }
            }}
            className={`absolute z-30 left-5 right-5 bottom-16 md:bottom-auto md:right-auto md:left-40 lg:left-48 md:top-1/2 md:-translate-y-1/2 max-w-[385px] will-change-transform ${
              conceptInteractive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            <div className="flex items-center gap-3 mb-2">
              <span
                className="inline-block h-[2px] w-5 transition-colors duration-300"
                style={{ backgroundColor: activeConceptLighting.accent }}
              />
              <span
                className="font-mono-tech text-[11px] tracking-[0.18em] uppercase transition-colors duration-300"
                style={{ color: activeConceptLighting.accent }}
              >
                Concept {activeConceptTheme.code} / 03
              </span>
            </div>

            <MaskedSlideText
              textKey={`hero-concept-title-${activeConceptTheme.id}`}
              direction={conceptDirection}
              reducedMotion={capabilities.reducedMotion}
            >
              <h2
                className="text-[clamp(1.9rem,3.6vw,3.15rem)] leading-[0.98] tracking-[-0.015em] uppercase text-[#F5F2F8]"
                style={{ fontFamily: "'Anton', var(--font-display)" }}
              >
                {activeConceptTheme.name}
              </h2>
            </MaskedSlideText>

            <MaskedSlideText
              textKey={`hero-concept-desc-${activeConceptTheme.id}`}
              direction={conceptDirection}
              reducedMotion={capabilities.reducedMotion}
              className="mt-3"
            >
              <p className="rivalz-prose max-w-[38ch] text-xs sm:text-sm leading-relaxed text-[#A8A3B5]">
                {CONCEPT_DESCRIPTIONS[activeConceptTheme.id] ?? activeConceptTheme.tagline}
              </p>
            </MaskedSlideText>

            {/* Local Concept Selector Controls + Explore Concept Action */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center border border-white/15 bg-[#0A0910]/90">
                <button
                  type="button"
                  onClick={() => selectConcept(activeConceptIndex - 1)}
                  aria-label="Previous concept"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center px-2.5 py-2 text-[#A8A3B5] hover:text-[#F5F2F8] transition-colors rivalz-focus"
                >
                  <ChevronLeft size={14} />
                </button>
                {CONCEPT_LIST.map((c, idx) => {
                  const selected = idx === activeConceptIndex;
                  const cLight = HERO_CONCEPT_LIGHTING[c.id];
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectConcept(idx)}
                      aria-label={`Select ${c.name}`}
                      aria-pressed={selected}
                      className={`min-h-[44px] min-w-[38px] px-2.5 py-2 font-mono-tech text-[11px] tracking-[0.1em] transition-colors rivalz-focus ${
                        selected ? 'text-[#F5F2F8] bg-white/[0.06]' : 'text-[#8E8899] hover:text-[#F5F2F8]'
                      }`}
                      style={selected ? { borderBottom: `2px solid ${cLight.accent}` } : undefined}
                    >
                      {c.code}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => selectConcept(activeConceptIndex + 1)}
                  aria-label="Next concept"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center px-2.5 py-2 text-[#A8A3B5] hover:text-[#F5F2F8] transition-colors rivalz-focus"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <button
                type="button"
                onMouseEnter={() => prefetchRoute(`/concepts/${activeConceptTheme.id}`)}
                onFocus={() => prefetchRoute(`/concepts/${activeConceptTheme.id}`)}
                onClick={() =>
                  navigateWithTransition(`/concepts/${activeConceptTheme.id}`, {
                    realmCameraHint: activeConceptTheme.id,
                    sharedLogoId: activeConceptTheme.id,
                  })
                }
                data-cursor="explore"
                data-cursor-label={`Explore ${activeConceptTheme.name}`}
                className="group min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#050507] transition-colors rivalz-focus"
                style={{ backgroundColor: activeConceptLighting.accent }}
              >
                <span>Explore Concept</span>
                <ArrowDiagonalIcon
                  size={12}
                  className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </button>
            </div>
          </div>

          {/* SEQUENCE 04 — FINAL JOINING EXPERIENCE (Logo foreground left) */}
          <div
            ref={secondPanelRef}
            className="pointer-events-none absolute z-30 left-5 right-5 bottom-16 md:bottom-auto md:left-auto md:right-12 lg:right-20 md:top-1/2 md:-translate-y-1/2 max-w-[460px] will-change-transform"
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            <p className="font-mono-tech text-[11px] tracking-[0.18em] uppercase text-[#932EFF] mb-2.5">
              Ready to Compete
            </p>
            <h2
              data-motion-fragment-text="true"
              className="text-[clamp(1.95rem,3.8vw,3.35rem)] leading-[0.98] tracking-[-0.015em] uppercase text-[#F5F2F8]"
              style={{ fontFamily: "'Anton', var(--font-display)" }}
            >
              Built For Rivals.
            </h2>
            <p className="rivalz-prose mt-3 max-w-[38ch] text-sm md:text-base leading-relaxed text-[#A8A3B5]">
              Enter {BRAND_CONFIG.name} across three evolving competitive SMP formats.
            </p>

            <div
              ref={ctaGroupRef}
              className={`mt-6 flex flex-col items-start gap-4 will-change-transform ${
                joiningInteractive ? 'pointer-events-auto' : 'pointer-events-none'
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
            className={`pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 z-20 hidden sm:flex items-center transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span className="font-mono-tech text-[11px] tracking-[0.22em] uppercase text-[#A8A3B5] whitespace-nowrap">
              {captionText}
            </span>
          </div>

          {/* Bottom Left Optional Hero Ambient Audio Toggle (Default OFF) */}
          <div
            className={`absolute bottom-[max(1rem,var(--safe-bottom))] left-4 md:left-6 z-30 transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={toggleHeroAudio}
              aria-pressed={heroAudioEnabled}
              data-cursor="button-hover"
              aria-label={heroAudioEnabled ? 'Mute ambient hero sound' : 'Enable ambient hero sound'}
              className="inline-flex items-center gap-2 py-1.5 px-2 text-[11px] font-mono-tech tracking-[0.08em] uppercase text-[#A8A3B5] hover:text-[#F5F2F8] transition-colors min-h-[44px] min-w-[44px] rivalz-focus"
            >
              {heroAudioEnabled ? (
                <Volume2 size={13} className="text-[#932EFF]" />
              ) : (
                <VolumeX size={13} />
              )}
              <span>{heroAudioEnabled ? 'Audio On' : 'Audio Off'}</span>
            </button>
          </div>

          {/* Bottom Right Direct Sequence Jump (Concepts / Join) */}
          <div
            className={`absolute bottom-[max(1rem,var(--safe-bottom))] right-4 md:right-8 z-30 transition-opacity duration-500 ${
              overlayReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={() => scrollToSequence(quickJumpTarget)}
              data-cursor="clickable"
              aria-label={`Jump directly to ${quickJumpLabel}`}
              className="inline-flex items-center gap-1.5 py-1.5 px-2 text-[11px] font-mono-tech tracking-[0.12em] uppercase text-[#A8A3B5] hover:text-[#F5F2F8] transition-colors min-h-[44px] min-w-[44px] rivalz-focus"
            >
              <span>{quickJumpLabel}</span>
              <ArrowDown size={12} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
