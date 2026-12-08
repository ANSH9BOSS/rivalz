import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, Check, Copy } from 'lucide-react';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../config/brand';
import { CONCEPT_LIST } from '../design-system/themes/concepts';
import { useAudio } from '../engine/audio/AudioContext';
import { useIntro } from '../engine/intro/IntroContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import type { ConceptId } from '../types/brand';
import { ThreeRealmsHeroScene } from '../scenes/hero/ThreeRealmsHeroScene';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { EditorialReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

gsap.registerPlugin(ScrollTrigger);

const REALM_META: Record<
  ConceptId,
  { label: string; accent: string; path: string; positionClass: string }
> = {
  corrupted: {
    label: 'Corrupted SMP',
    accent: '#A855F7',
    path: '/concepts/corrupted',
    positionClass: 'left-6 md:left-12 bottom-[29%] md:bottom-[34%] text-left',
  },
  ranked: {
    label: 'Ranked SMP',
    accent: '#E2E8F8',
    path: '/concepts/ranked',
    positionClass: 'left-1/2 -translate-x-1/2 top-[84px] md:top-[92px] text-center',
  },
  weapons: {
    label: 'Weapons SMP',
    accent: '#FF7830',
    path: '/concepts/weapons',
    positionClass: 'right-6 md:right-12 bottom-[29%] md:bottom-[34%] text-right',
  },
};

export const HomePage: React.FC<{
  onHeroReady?: () => void;
}> = ({ onHeroReady }) => {
  const { capabilities } = usePerformance();
  const { introPhase, setHeroReady } = useIntro();
  const { playSfx } = useAudio();
  const {
    navigateWithTransition,
    registerRealmFlightDriver,
    registerHeroUiRetract,
  } = useRouteTransition();
  const { serverAddress, copied, copyIp } = useCopyServerIp();

  const heroSectionRef = useRef<HTMLElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const overviewRef = useRef<HTMLElement>(null);
  const heroScrollProgressRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoveredRealmRef = useRef<ConceptId | null>(null);
  const flightRealmRef = useRef<ConceptId | null>(null);

  const [hoveredRealm, setHoveredRealm] = useState<ConceptId | null>(null);
  const [heroUiRetracting, setHeroUiRetracting] = useState(false);
  const [discordDialogOpen, setDiscordDialogOpen] = useState(false);

  const handleSceneReady = useCallback(() => {
    setHeroReady(true);
    onHeroReady?.();
  }, [setHeroReady, onHeroReady]);

  // Register 3D realm camera flight + hero UI retraction drivers with TransitionContext
  useEffect(() => {
    registerRealmFlightDriver({
      startFlight: (realm) => {
        flightRealmRef.current = realm;
      },
      clearFlight: () => {
        flightRealmRef.current = null;
      },
    });
    registerHeroUiRetract((retracting) => {
      setHeroUiRetracting(retracting);
    });

    return () => {
      registerRealmFlightDriver(null);
      registerHeroUiRetract(null);
      flightRealmRef.current = null;
    };
  }, [registerRealmFlightDriver, registerHeroUiRetract]);

  const setActiveHoverRealm = useCallback((next: ConceptId | null) => {
    if (hoveredRealmRef.current !== next) {
      hoveredRealmRef.current = next;
      setHoveredRealm(next);
    }
  }, []);

  // Normalized pointer tracking for camera & layered parallax across desktop hero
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
      setActiveHoverRealm(null);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [capabilities.isTouchDevice, setActiveHoverRealm]);

  // Scroll-driven camera depth choreography without hijacking page scroll
  useEffect(() => {
    if (!heroSectionRef.current) return;
    const trigger = ScrollTrigger.create({
      trigger: heroSectionRef.current,
      start: 'top top',
      end: 'bottom top',
      scrub: true,
      onUpdate: (self) => {
        heroScrollProgressRef.current = self.progress;
        if (heroCopyRef.current && !capabilities.reducedMotion) {
          const p = self.progress;
          heroCopyRef.current.style.opacity = String(Math.max(0, 1 - p * 1.65));
          heroCopyRef.current.style.transform = `translate3d(0, ${(p * -22).toFixed(1)}px, 0)`;
        }
      },
    });
    return () => {
      trigger.kill();
    };
  }, [capabilities.reducedMotion]);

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

  const navigateToRealm = (realm: ConceptId) => {
    playSfx('click');
    navigateWithTransition(REALM_META[realm].path, { realmCameraHint: realm });
  };

  const handleConceptClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string,
    realm: ConceptId,
  ) => {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    navigateWithTransition(path, { realmCameraHint: realm });
  };

  const headlineVisible = introPhase !== 'active' && !heroUiRetracting;
  const actionsVisible = introPhase === 'done' && !heroUiRetracting;

  const activeRealmSpec = hoveredRealm ? REALM_META[hoveredRealm] : null;

  return (
    <>
      <DiscordInviteDialog
        open={discordDialogOpen}
        onClose={() => setDiscordDialogOpen(false)}
      />

      {/* 1. RIVALZ SMP THREE REALMS 3D HERO */}
      <section
        ref={heroSectionRef}
        aria-label="Rivalz SMP Three Realms hero"
        className="relative h-[100dvh] min-h-[680px] w-full overflow-hidden bg-[#08070B] flex flex-col justify-end"
      >
        {/* Fullscreen Interactive Three Realms 3D Stage + Centered Box3 Rivalz Logo */}
        <div className="absolute inset-0 z-0">
          <ThreeRealmsHeroScene
            pointerRef={pointerRef}
            hoveredRealmRef={hoveredRealmRef}
            flightRealmRef={flightRealmRef}
            externalScrollProgressRef={heroScrollProgressRef}
            onSceneReady={handleSceneReady}
          />
        </div>

        {/* Lower cinematic readability gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] z-[5] bg-gradient-to-t from-[#08070B] via-[#08070B]/62 to-transparent"
        />

        {/* Desktop Interactive Realm Zones (preserve center 3D logo drag space) */}
        {actionsVisible && (
          <div className="pointer-events-none absolute inset-0 z-10 hidden md:block">
            <button
              type="button"
              onMouseEnter={() => {
                setActiveHoverRealm('corrupted');
                playSfx('hover');
              }}
              onMouseLeave={() => setActiveHoverRealm(null)}
              onFocus={() => setActiveHoverRealm('corrupted')}
              onBlur={() => setActiveHoverRealm(null)}
              onClick={() => navigateToRealm('corrupted')}
              data-cursor="navigation"
              aria-label="Enter Corrupted SMP realm"
              className="pointer-events-auto absolute left-0 top-[72px] bottom-36 w-[26%] bg-transparent border-0 outline-none rivalz-focus"
            />
            <button
              type="button"
              onMouseEnter={() => {
                setActiveHoverRealm('ranked');
                playSfx('hover');
              }}
              onMouseLeave={() => setActiveHoverRealm(null)}
              onFocus={() => setActiveHoverRealm('ranked')}
              onBlur={() => setActiveHoverRealm(null)}
              onClick={() => navigateToRealm('ranked')}
              data-cursor="navigation"
              aria-label="Enter Ranked SMP realm"
              className="pointer-events-auto absolute left-[28%] right-[28%] top-[72px] h-[22%] bg-transparent border-0 outline-none rivalz-focus"
            />
            <button
              type="button"
              onMouseEnter={() => {
                setActiveHoverRealm('weapons');
                playSfx('hover');
              }}
              onMouseLeave={() => setActiveHoverRealm(null)}
              onFocus={() => setActiveHoverRealm('weapons')}
              onBlur={() => setActiveHoverRealm(null)}
              onClick={() => navigateToRealm('weapons')}
              data-cursor="navigation"
              aria-label="Enter Weapons SMP realm"
              className="pointer-events-auto absolute right-0 top-[72px] bottom-36 w-[26%] bg-transparent border-0 outline-none rivalz-focus"
            />
          </div>
        )}

        {/* Single Contextual Subtle Realm Label (visible ONLY when a realm is actively hovered/focused) */}
        {actionsVisible && activeRealmSpec && (
          <div
            aria-live="polite"
            className={`pointer-events-none absolute z-20 transition-all duration-300 ${activeRealmSpec.positionClass}`}
          >
            <span className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.16em] uppercase text-[#F4F2F7]">
              <span
                className="h-1.5 w-1.5"
                style={{ backgroundColor: activeRealmSpec.accent }}
                aria-hidden="true"
              />
              <span>{activeRealmSpec.label}</span>
              <ArrowDiagonalIcon size={12} className="opacity-80" />
            </span>
          </div>
        )}

        {/* Centered Lower Interface Hierarchy: Tagline -> Primary Buttons -> Server IP */}
        <div
          ref={heroCopyRef}
          className="pointer-events-none relative z-20 mx-auto w-full max-w-[920px] px-5 pb-6 md:px-10 md:pb-8 flex flex-col items-center text-center will-change-transform"
        >
          {/* Touch/mobile subtle realm quick jump links (single clean row, minimal ink) */}
          {actionsVisible && (
            <div className="pointer-events-auto mb-3.5 flex md:hidden items-center justify-center gap-5 text-[11px] font-medium tracking-[0.12em] uppercase text-[#A4A0AC]">
              {(['corrupted', 'ranked', 'weapons'] as ConceptId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateToRealm(id)}
                  className="hover:text-[#F4F2F7] transition-colors py-1 rivalz-focus"
                >
                  {id}
                </button>
              ))}
            </div>
          )}

          <div
            className={`transition-all duration-500 ${
              headlineVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-3'
            }`}
          >
            <h1 className="font-display text-[clamp(1.75rem,3.4vw,2.85rem)] font-bold tracking-[-0.02em] leading-[1.06] text-[#FFFFFF]">
              {BRAND_CONFIG.tagline}
            </h1>
          </div>

          <div
            onMouseEnter={() => setActiveHoverRealm(null)}
            className={`mt-5 flex flex-wrap items-center justify-center gap-3.5 transition-all duration-500 ${
              actionsVisible
                ? 'pointer-events-auto opacity-100 translate-y-0'
                : 'pointer-events-none opacity-0 translate-y-2'
            }`}
          >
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

          {/* Copyable Server Address + Minimal Scroll Hint */}
          <div
            onMouseEnter={() => setActiveHoverRealm(null)}
            className={`mt-4 flex flex-col items-center gap-3 transition-all duration-500 delay-75 ${
              actionsVisible
                ? 'pointer-events-auto opacity-100'
                : 'pointer-events-none opacity-0'
            }`}
          >
            <button
              type="button"
              onClick={() => void copyIp()}
              data-cursor="copy"
              aria-label={`Copy server address ${serverAddress}`}
              className="group inline-flex items-center gap-2.5 py-1 px-2 text-xs font-mono-tech tracking-[0.06em] text-[#C4C0CE] hover:text-[#FFFFFF] transition-colors rivalz-focus"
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
                  className="text-[#726E7C] group-hover:text-[#F4F2F7] transition-colors"
                />
              )}
            </button>

            <button
              type="button"
              onClick={scrollToOverview}
              data-cursor="clickable"
              aria-label="Scroll to server overview"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#726E7C] hover:text-[#F4F2F7] transition-colors rivalz-focus"
            >
              <span>Scroll</span>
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

      {/* 3. CONCEPT WORLDS */}
      <section className="relative border-t border-white/[0.08] bg-[#08070B]">
        <div className="mx-auto max-w-[1360px] px-5 py-24 md:px-10 md:py-32">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-10 border-b border-white/[0.08]">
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

          <div className="divide-y divide-white/[0.08]">
            {CONCEPT_LIST.map((concept) => (
              <Link
                key={concept.id}
                to={`/concepts/${concept.id}`}
                onClick={(e) =>
                  handleConceptClick(e, `/concepts/${concept.id}`, concept.id)
                }
                onMouseEnter={() => playSfx('hover')}
                data-cursor="navigation"
                className="group grid grid-cols-1 md:grid-cols-12 gap-5 py-8 md:py-10 items-center transition-colors hover:bg-[#121017]/65 rivalz-focus"
              >
                <div className="md:col-span-2 flex items-center gap-4">
                  <span className="font-mono-tech text-xs text-[#726E7C] tabular-nums">
                    {concept.code}
                  </span>
                  <span
                    className="h-2.5 w-2.5"
                    style={{ backgroundColor: concept.palette.accent }}
                    aria-hidden="true"
                  />
                </div>

                <div className="md:col-span-5">
                  <h3 className="font-display text-2xl md:text-3xl font-bold tracking-[-0.02em] text-[#F4F2F7] group-hover:text-[#A855F7] transition-colors">
                    {concept.name}
                  </h3>
                </div>

                <div className="md:col-span-4">
                  <p className="text-sm text-[#A4A0AC] leading-relaxed">
                    {concept.tagline}
                  </p>
                </div>

                <div className="md:col-span-1 flex md:justify-end">
                  <ArrowDiagonalIcon
                    size={16}
                    className="text-[#726E7C] group-hover:text-[#F4F2F7] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
};
