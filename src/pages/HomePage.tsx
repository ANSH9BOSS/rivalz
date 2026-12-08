import React, { useCallback, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { CONCEPT_LIST } from '../design-system/themes/concepts';
import { useAudio } from '../engine/audio/AudioContext';
import { useIntro } from '../engine/intro/IntroContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { HeroMonolithScene } from '../scenes/hero/HeroMonolithScene';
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

  const heroSectionRef = useRef<HTMLElement>(null);
  const overviewRef = useRef<HTMLElement>(null);
  const heroScrollProgressRef = useRef<number>(0);

  const handleSceneReady = useCallback(() => {
    setHeroReady(true);
    onHeroReady?.();
  }, [setHeroReady, onHeroReady]);

  // Smooth GSAP ScrollTrigger scrub transitioning the hero scene deeper on scroll
  useEffect(() => {
    if (!heroSectionRef.current) return;
    const trigger = ScrollTrigger.create({
      trigger: heroSectionRef.current,
      start: 'top top',
      end: 'bottom top',
      scrub: true,
      onUpdate: (self) => {
        heroScrollProgressRef.current = self.progress;
      },
    });
    return () => {
      trigger.kill();
    };
  }, []);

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

  const headlineVisible = introPhase !== 'active';
  const actionsVisible = introPhase === 'done';

  return (
    <>
      {/* 1. RECONSTRUCTED MINECRAFT CINEMATIC HERO */}
      <section
        ref={heroSectionRef}
        aria-label="Rivalz SMP hero"
        className="relative min-h-[100dvh] w-full overflow-hidden flex flex-col justify-end"
      >
        {/* Background Minecraft Mountain Environment + Proportional 3D Logo */}
        <div className="absolute inset-0 z-0" data-cursor="artwork3d">
          <HeroMonolithScene
            externalScrollProgressRef={heroScrollProgressRef}
            onSceneReady={handleSceneReady}
          />
        </div>

        {/* Natural horizon vignette grounding typography into the dark valley */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[48vh] bg-gradient-to-t from-[#08080B] via-[#08080B]/78 to-transparent z-[1]"
        />

        {/* Centered Editorial Composition Supporting the Upper-Center Logo */}
        <div className="relative z-10 mx-auto w-full max-w-[1360px] px-5 pb-8 pt-[46vh] md:px-10 md:pb-11 md:pt-[48vh] flex flex-col items-center text-center">
          <div
            className={`space-y-3 transition-all duration-700 ${
              headlineVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-3 pointer-events-none'
            }`}
          >
            <h1 className="font-display text-[clamp(2.75rem,5.4vw,4.75rem)] font-bold tracking-[-0.015em] leading-[0.95] text-[#F5F4F7]">
              {BRAND_CONFIG.tagline}
            </h1>
            <p className="mx-auto max-w-[46ch] text-sm md:text-base leading-relaxed text-[#A3A0AA]">
              A semi-private Minecraft SMP built around focused survival,
              structured competition, and a curated community.
            </p>
          </div>

          <div
            className={`mt-6 flex flex-wrap items-center justify-center gap-3.5 transition-all duration-500 delay-75 ${
              actionsVisible
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-2 pointer-events-none'
            }`}
          >
            <Button variant="primary" to="/apply">
              Apply to Join
            </Button>

            <Button variant="outlined" to="/concepts">
              Explore Concepts
            </Button>
          </div>

          <button
            type="button"
            onClick={scrollToOverview}
            data-cursor="clickable"
            aria-label="Scroll to server overview"
            className={`mt-7 inline-flex flex-col items-center gap-1.5 text-xs font-medium text-[#76737D] hover:text-[#F5F4F7] transition-all duration-500 delay-150 rivalz-focus ${
              actionsVisible
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            <span>Scroll</span>
            <ArrowDown size={14} />
          </button>
        </div>
      </section>

      {/* 2. SEMI-PRIVATE SMP OVERVIEW */}
      <section
        id="overview"
        ref={overviewRef}
        className="relative border-t border-white/[0.08] bg-[#08080B]"
      >
        <div className="mx-auto max-w-[1360px] px-5 py-24 md:px-10 md:py-36">
          <div className="max-w-3xl space-y-6">
            <p
              data-gsap-reveal
              className="text-sm font-medium text-[#8B32E8]"
            >
              Semi-Private SMP
            </p>
            <EditorialReveal personality="luxury">
              <h2 className="font-display text-[clamp(2.25rem,4.5vw,4rem)] font-bold tracking-[-0.015em] leading-[0.96] text-[#F5F4F7]">
                Survival. Competition. Community.
              </h2>
            </EditorialReveal>
            <p
              data-gsap-reveal
              className="max-w-[52ch] text-base md:text-lg leading-relaxed text-[#A3A0AA]"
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
              <p className="text-xs text-[#76737D]">Server Address</p>
              <p className="mt-1.5 font-mono-tech text-sm text-[#F5F4F7]">
                {BRAND_CONFIG.serverAddress}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#76737D]">Team Limit</p>
              <p className="mt-1.5 text-sm text-[#F5F4F7] tabular-nums">
                {BRAND_CONFIG.teamLimit} Players Maximum
              </p>
            </div>
            <div>
              <p className="text-xs text-[#76737D]">Maces</p>
              <p className="mt-1.5 text-sm text-[#F5F4F7]">
                Unlimited under approved kit rules
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CONCEPT WORLDS */}
      <section className="relative border-t border-white/[0.08] bg-[#08080B]">
        <div className="mx-auto max-w-[1360px] px-5 py-24 md:px-10 md:py-32">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-10 border-b border-white/[0.08]">
            <div>
              <p className="text-sm font-medium text-[#8B32E8] mb-2">
                SMP Concepts
              </p>
              <EditorialReveal personality="luxury">
                <h2 className="font-display text-[clamp(2rem,4vw,3.5rem)] font-bold tracking-[-0.015em] leading-[0.96] text-[#F5F4F7]">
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
                onClick={() => playSfx('transition')}
                data-cursor="navigation"
                className="group grid grid-cols-1 md:grid-cols-12 gap-5 py-8 md:py-10 items-center transition-colors hover:bg-[#111116]/60 rivalz-focus"
              >
                <div className="md:col-span-2 flex items-center gap-4">
                  <span className="font-mono-tech text-xs text-[#76737D] tabular-nums">
                    {concept.code}
                  </span>
                  <span
                    className="h-2.5 w-2.5"
                    style={{ backgroundColor: concept.palette.accent }}
                    aria-hidden="true"
                  />
                </div>

                <div className="md:col-span-5">
                  <h3 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#F5F4F7] group-hover:text-[#8B32E8] transition-colors">
                    {concept.name}
                  </h3>
                </div>

                <div className="md:col-span-4">
                  <p className="text-sm text-[#A3A0AA] leading-relaxed">
                    {concept.tagline}
                  </p>
                </div>

                <div className="md:col-span-1 flex md:justify-end">
                  <ArrowDiagonalIcon
                    size={16}
                    className="text-[#76737D] group-hover:text-[#F5F4F7] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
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
