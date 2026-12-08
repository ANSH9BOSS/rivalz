import React, { useCallback, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown } from 'lucide-react';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../config/brand';
import { CONCEPT_LIST } from '../design-system/themes/concepts';
import { useAudio } from '../engine/audio/AudioContext';
import { useIntro } from '../engine/intro/IntroContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { RivalzHeroLogoScene } from '../scenes/hero/RivalzHeroLogoScene';
import { AnimatedInfinityBackground } from '../components/ui/animated-infinity-background';
import { EditorialReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

gsap.registerPlugin(ScrollTrigger);

export const HomePage: React.FC<{
  onHeroReady?: () => void;
}> = ({ onHeroReady }) => {
  const { capabilities, qualityLevel } = usePerformance();
  const { introPhase, setHeroReady } = useIntro();
  const { playSfx } = useAudio();

  const heroSectionRef = useRef<HTMLElement>(null);
  const overviewRef = useRef<HTMLElement>(null);
  const heroScrollProgressRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleSceneReady = useCallback(() => {
    setHeroReady(true);
    onHeroReady?.();
  }, [setHeroReady, onHeroReady]);

  // Pointer normalization across hero viewport for synchronized SVG infinity + 3D parallax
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

  // Smooth GSAP ScrollTrigger scrub transitioning the 3D logo gently as user scrolls down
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
  const lowPerf = qualityLevel === 'low' || qualityLevel === 'minimal';

  return (
    <>
      {/* 1. RIVALZ SMP 3D LOGO HERO */}
      <section
        ref={heroSectionRef}
        aria-label="Rivalz SMP hero"
        className="relative min-h-[100dvh] w-full overflow-hidden bg-[#08070B] flex flex-col justify-between pt-[84px] pb-8 md:pt-[92px] md:pb-11"
      >
        {/* Animated Infinity SVG Backdrop (strictly behind the 3D logo canvas) */}
        <AnimatedInfinityBackground
          pointerRef={pointerRef}
          isMobile={capabilities.isMobileViewport}
          lowPerf={lowPerf}
          reducedMotion={capabilities.reducedMotion}
          activeConcept="corrupted"
          visible={true}
        />

        {/* Horizontally Centered 3D Rivalz SMP Logo with Generous Negative Space */}
        <div className="relative z-10 w-full flex-1 min-h-[290px] max-h-[52vh] flex items-center justify-center my-auto">
          <div className="w-full h-full max-w-[1200px] mx-auto px-4">
            <RivalzHeroLogoScene
              pointerRef={pointerRef}
              externalScrollProgressRef={heroScrollProgressRef}
              onSceneReady={handleSceneReady}
            />
          </div>
        </div>

        {/* Centered Editorial Headline, Description & Primary Actions */}
        <div className="relative z-20 mx-auto w-full max-w-[1040px] px-5 pt-4 md:px-10 md:pt-6 flex flex-col items-center text-center">
          <div
            className={`space-y-3.5 transition-all duration-700 ${
              headlineVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-3 pointer-events-none'
            }`}
          >
            <h1 className="font-editorial text-[clamp(2.35rem,5.1vw,4.35rem)] font-semibold tracking-[0.02em] leading-[1.02] text-[#F4F2F7]">
              BUILT FOR <span className="text-[#8429E8]">RIVALS.</span>
            </h1>

            <p className="mx-auto max-w-[54ch] text-sm md:text-[15px] leading-relaxed text-[#A4A0AC]">
              A semi-private Minecraft SMP where survival, creativity and
              competition collide.
            </p>
          </div>

          <div
            className={`mt-7 flex flex-wrap items-center justify-center gap-3.5 transition-all duration-500 delay-75 ${
              actionsVisible
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-2 pointer-events-none'
            }`}
          >
            <Button variant="primary" to="/apply" className="group">
              <span>APPLY TO JOIN</span>
            </Button>

            <Button variant="outlined" to="/concepts" className="group">
              <span>EXPLORE CONCEPTS</span>
              <ArrowDiagonalIcon
                size={13}
                className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </Button>
          </div>

          <button
            type="button"
            onClick={scrollToOverview}
            data-cursor="clickable"
            aria-label="Scroll to server overview"
            className={`mt-7 inline-flex flex-col items-center gap-1 text-[11px] font-medium tracking-[0.14em] uppercase text-[#726E7C] hover:text-[#F4F2F7] transition-all duration-500 delay-150 rivalz-focus ${
              actionsVisible
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            <span>Scroll</span>
            <ArrowDown size={13} />
          </button>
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
              <h2 className="font-editorial text-[clamp(2.15rem,4.3vw,3.75rem)] font-semibold tracking-[0.01em] leading-[1.04] text-[#F4F2F7]">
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
                <h2 className="font-editorial text-[clamp(2rem,3.9vw,3.35rem)] font-semibold tracking-[0.01em] leading-[1.04] text-[#F4F2F7]">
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
                  <h3 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight text-[#F4F2F7] group-hover:text-[#A855F7] transition-colors">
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
