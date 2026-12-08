import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import gsap from 'gsap';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { useAudio } from '../../engine/audio/AudioContext';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';

const VISIT_SESSION_KEY = 'rivalzsmp.visited.v1';

interface CinematicLoaderProps {
  assetsReady: boolean;
}

export const CinematicLoader: React.FC<CinematicLoaderProps> = ({
  assetsReady,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { introPhase, setIntroPhase, introProgressRef } = useIntro();

  const [fontsLoaded, setFontsLoaded] = useState(false);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const startedRef = useRef(false);
  const completedRef = useRef(introPhase === 'done');

  const isRepeatVisit = (() => {
    try {
      return window.sessionStorage.getItem(VISIT_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    let active = true;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontsLoaded(true);
      });
    } else {
      setFontsLoaded(true);
    }

    const safety = window.setTimeout(() => {
      if (active) setFontsLoaded(true);
    }, 900);

    return () => {
      active = false;
      window.clearTimeout(safety);
    };
  }, []);

  const completeIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
    }
    introProgressRef.current = 1;
    try {
      window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    playSfx('intro-enter');
    setIntroPhase('done');
  }, [introProgressRef, playSfx, setIntroPhase]);

  useEffect(() => {
    if (introPhase === 'done') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        completeIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [introPhase, completeIntro]);

  // Hard ceiling guarantee so intro and Skip Intro button never linger
  useEffect(() => {
    if (completedRef.current) return;
    const hardTimeout = window.setTimeout(() => {
      completeIntro();
    }, 4200);
    return () => window.clearTimeout(hardTimeout);
  }, [completeIntro]);

  useEffect(() => {
    if (startedRef.current || completedRef.current) return;
    if (!fontsLoaded || !assetsReady) return;

    startedRef.current = true;

    if (capabilities.reducedMotion) {
      introProgressRef.current = 1;
      const t = window.setTimeout(completeIntro, 80);
      return () => window.clearTimeout(t);
    }

    // Returning visitors receive a crisp ~0.68s reveal
    if (isRepeatVisit) {
      introProgressRef.current = 0.56;
      const tl = gsap.timeline({ onComplete: completeIntro });
      timelineRef.current = tl;
      tl.to(introProgressRef, {
        current: 0.91,
        duration: 0.36,
        ease: 'power2.out',
      })
        .call(() => setIntroPhase('completing'))
        .to(introProgressRef, {
          current: 1,
          duration: 0.32,
          ease: 'power3.out',
        });
      return;
    }

    // 5-Stage Cinematic Intro (~2.85s):
    // Stage I Void (0->0.15) -> Stage II World Awakening (0.15->0.52) ->
    // Stage III Rivalz Formation (0.52->0.76) -> Stage IV Three Realms Pull-Back (0.76->0.92) ->
    // Stage V Homepage Reveal (0.92->1.0)
    const speedFactor = capabilities.isMobileViewport ? 0.82 : 1.0;
    const tl = gsap.timeline({ onComplete: completeIntro });
    timelineRef.current = tl;

    tl.call(() => playSfx('intro-awakening'))
      .to(introProgressRef, {
        current: 0.15,
        duration: 0.34 * speedFactor,
        ease: 'power2.out',
      })
      .to(introProgressRef, {
        current: 0.52,
        duration: 0.82 * speedFactor,
        ease: 'power2.inOut',
      })
      .call(() => playSfx('intro-assemble'))
      .to(introProgressRef, {
        current: 0.76,
        duration: 0.66 * speedFactor,
        ease: 'power2.out',
      })
      .call(() => playSfx('intro-reveal'))
      .to(introProgressRef, {
        current: 0.92,
        duration: 0.58 * speedFactor,
        ease: 'power3.out',
      })
      .call(() => setIntroPhase('completing'))
      .to(introProgressRef, {
        current: 1,
        duration: 0.42 * speedFactor,
        ease: 'power3.out',
      });
  }, [
    fontsLoaded,
    assetsReady,
    capabilities.reducedMotion,
    capabilities.isMobileViewport,
    isRepeatVisit,
    introProgressRef,
    playSfx,
    setIntroPhase,
    completeIntro,
  ]);

  useEffect(() => {
    return () => {
      if (timelineRef.current) {
        timelineRef.current.kill();
        timelineRef.current = null;
      }
    };
  }, []);

  if (introPhase === 'done') {
    return null;
  }

  const spec = MOTION_PERSONALITIES.luxury;
  const waiting = !fontsLoaded || !assetsReady;

  return (
    <AnimatePresence>
      <motion.div
        key="rivalz-intro-hud"
        role="dialog"
        aria-modal="false"
        aria-label="Rivalz SMP Three Realms introduction"
        initial={{ opacity: 1 }}
        exit={{
          opacity: 0,
          transition: {
            duration: capabilities.reducedMotion ? 0.01 : 0.35,
            ease: spec.ease,
          },
        }}
        className="pointer-events-none fixed inset-0 z-[70] flex items-end justify-end px-6 py-6 md:px-10 md:py-8"
      >
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{ opacity: waiting ? 0.98 : 0 }}
          transition={{ duration: 0.55, ease: spec.ease }}
          className="absolute inset-0 bg-[#08070B] -z-10 flex items-center justify-center"
        >
          {/* Stage I Void thin purple dimensional light ray while assets settle */}
          <div
            className={`h-[1px] w-[min(36vw,260px)] bg-gradient-to-r from-transparent via-[#9B1DF5] to-transparent transition-opacity duration-500 ${
              waiting ? 'opacity-80' : 'opacity-0'
            }`}
          />
        </motion.div>

        <button
          type="button"
          onClick={completeIntro}
          className="pointer-events-auto px-4 py-2 text-xs font-medium text-[#A4A0AC] hover:text-[#F4F2F7] border border-white/12 bg-[#08070B]/80 hover:border-[#8429E8] transition-colors min-h-[38px] rivalz-focus"
        >
          Skip Intro
        </button>
      </motion.div>
    </AnimatePresence>
  );
};
