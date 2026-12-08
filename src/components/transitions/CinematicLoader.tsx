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
    }, 1000);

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

  // Hard ceiling guarantee so intro and Skip Intro button can never linger
  useEffect(() => {
    if (completedRef.current) return;
    const hardTimeout = window.setTimeout(() => {
      completeIntro();
    }, 3400);
    return () => window.clearTimeout(hardTimeout);
  }, [completeIntro]);

  useEffect(() => {
    if (startedRef.current || completedRef.current) return;
    if (!fontsLoaded || !assetsReady) return;

    startedRef.current = true;

    if (capabilities.reducedMotion) {
      introProgressRef.current = 1;
      const t = window.setTimeout(completeIntro, 100);
      return () => window.clearTimeout(t);
    }

    // Returning visitors receive a swift ~0.65s reveal
    if (isRepeatVisit) {
      introProgressRef.current = 0.55;
      const tl = gsap.timeline({ onComplete: completeIntro });
      timelineRef.current = tl;
      tl.to(introProgressRef, {
        current: 0.85,
        duration: 0.35,
        ease: 'power2.out',
      })
        .call(() => setIntroPhase('completing'))
        .to(introProgressRef, {
          current: 1,
          duration: 0.3,
          ease: 'power3.out',
        });
      return;
    }

    // Reconstructed ~2.4s 6-beat cinematic loading sequence (no corner clutter)
    const speedFactor = capabilities.isMobileViewport ? 0.8 : 1.0;
    const tl = gsap.timeline({ onComplete: completeIntro });
    timelineRef.current = tl;

    // 1. Dark screen -> 2. Subtle violet light behind logo (0 -> 0.45s)
    tl.call(() => playSfx('intro-awakening'))
      .to(introProgressRef, {
        current: 0.18,
        duration: 0.45 * speedFactor,
        ease: 'power2.out',
      })
      // 3. Gradually reveal logo silhouette (0.45 -> 1.05s)
      .call(() => playSfx('intro-assemble'))
      .to(introProgressRef, {
        current: 0.48,
        duration: 0.6 * speedFactor,
        ease: 'power2.inOut',
      })
      // 4. Controlled moonlight sweep across logo -> 5. Transition into Minecraft mountains (1.05 -> 1.85s)
      .call(() => playSfx('intro-reveal'))
      .to(introProgressRef, {
        current: 0.82,
        duration: 0.8 * speedFactor,
        ease: 'power2.out',
      })
      // 6. Reveal headline & navigation seamlessly, unmount skip control (1.85 -> 2.4s)
      .call(() => setIntroPhase('completing'))
      .to(introProgressRef, {
        current: 1,
        duration: 0.55 * speedFactor,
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

  return (
    <AnimatePresence>
      <motion.div
        key="rivalz-intro-hud"
        role="dialog"
        aria-modal="false"
        aria-label="Rivalz SMP introduction"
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
        {/* Clean dark screen that opens smoothly into the violet backlight & logo */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{ opacity: !fontsLoaded || !assetsReady ? 0.98 : 0 }}
          transition={{ duration: 0.55, ease: spec.ease }}
          className="absolute inset-0 bg-[#08080B] -z-10"
        />

        <button
          type="button"
          onClick={completeIntro}
          className="pointer-events-auto px-4 py-2 text-xs font-medium text-[#A3A0AA] hover:text-[#F5F4F7] border border-white/12 bg-[#08080B]/75 hover:border-[#8B32E8] transition-colors min-h-[38px] rivalz-focus"
        >
          Skip Intro
        </button>
      </motion.div>
    </AnimatePresence>
  );
};
