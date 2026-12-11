import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import gsap from 'gsap';
import { RotateCcw, ArrowRight } from 'lucide-react';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { assetPreloader } from '../../engine/assets/AssetPreloader';
import { useAudio } from '../../engine/audio/AudioContext';
import {
  useIntro,
  type LoadingEngineState,
  type LoadingStatusLabel,
} from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import type { ConceptId } from '../../types/brand';
import { ConceptMark } from '../brand/ConceptMark';
import { RivalzLogo } from '../brand/RivalzLogo';

type DirectConceptKind = ConceptId | 'generic';

function resolveDirectConcept(pathname: string): DirectConceptKind {
  if (pathname === '/concepts/corrupted') return 'corrupted';
  if (pathname === '/concepts/ranked') return 'ranked';
  if (pathname === '/concepts/weapons') return 'weapons';
  return 'generic';
}

const DIRECT_CONCEPT_THEME: Record<
  DirectConceptKind,
  { accent: string; title: string; eyebrow: string }
> = {
  corrupted: {
    accent: '#9B1DF5',
    title: 'Corrupted SMP',
    eyebrow: 'Entering Dimensional Rift',
  },
  ranked: {
    accent: '#D5DCEB',
    title: 'Ranked SMP',
    eyebrow: 'Calibrating Competitive Format',
  },
  weapons: {
    accent: '#E0A45B',
    title: 'Weapons SMP',
    eyebrow: 'Forging Arsenal Stage',
  },
  generic: {
    accent: '#9B1DF5',
    title: 'Rivalz SMP',
    eyebrow: 'Built For Rivals.',
  },
};

export const CinematicLoader: React.FC = () => {
  const { capabilities, qualityLevel } = usePerformance();
  const { playSfx } = useAudio();
  const {
    entryPath,
    isHomeEntry,
    isReturningVisitor,
    loadingState,
    setLoadingState,
    statusLabel,
    setStatusLabel,
    loadingPercent,
    setLoadingPercent,
    scenePrep,
    errorDetail,
    setErrorDetail,
    retryToken,
    triggerRetry,
    continueRecoveryToken,
    triggerContinueRecovery,
    webglContextLost,
    introProgressRef,
    awakeningBeamRef,
    shaderSweepRef,
    heroEmergeRef,
  } = useIntro();

  const [hudVisible, setHudVisible] = useState(true);
  const [staticRevealRatio, setStaticRevealRatio] = useState(0);

  const isStaticVisual =
    !isHomeEntry ||
    qualityLevel === 'static' ||
    !capabilities.webglSupported ||
    webglContextLost;

  const scenePrepRef = useRef(scenePrep);
  scenePrepRef.current = scenePrep;
  const isStaticVisualRef = useRef(isStaticVisual);
  isStaticVisualRef.current = isStaticVisual;

  const activeTlRef = useRef<gsap.core.Timeline | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const completedRef = useRef(false);

  const directConcept = useMemo(
    () => resolveDirectConcept(entryPath),
    [entryPath],
  );
  const theme = DIRECT_CONCEPT_THEME[directConcept];

  const killActiveTimeline = useCallback(() => {
    if (activeTlRef.current) {
      activeTlRef.current.kill();
      activeTlRef.current = null;
    }
  }, []);

  const finalizeComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    killActiveTimeline();
    introProgressRef.current = 1;
    awakeningBeamRef.current = 1;
    shaderSweepRef.current = 0;
    heroEmergeRef.current = 1;
    setStaticRevealRatio(1);
    setLoadingPercent(100);
    setStatusLabel('READY');
    assetPreloader.markSessionComplete();
    setLoadingState('COMPLETE');
  }, [
    awakeningBeamRef,
    heroEmergeRef,
    introProgressRef,
    killActiveTimeline,
    setLoadingPercent,
    setLoadingState,
    setStatusLabel,
    shaderSweepRef,
  ]);

  const runRevealSequence = useCallback(
    (isFast: boolean) => {
      if (completedRef.current) return;
      killActiveTimeline();

      setLoadingPercent(100);
      setStatusLabel('READY');
      setLoadingState('READY');

      if (capabilities.reducedMotion) {
        introProgressRef.current = 1;
        heroEmergeRef.current = 1;
        setHudVisible(false);
        const t = window.setTimeout(finalizeComplete, 55);
        return () => window.clearTimeout(t);
      }

      const beat = isFast ? 0.01 : 0.04;
      const sweepDur = isFast ? 0.16 : 0.24;
      const revealDur = isFast ? 0.18 : 0.28;
      const ceilingMs = Math.round((beat + Math.max(sweepDur, revealDur) + 0.12) * 1000);
      const revealCeiling = window.setTimeout(() => {
        finalizeComplete();
      }, ceilingMs);

      const tl = gsap.timeline({
        onComplete: () => {
          window.clearTimeout(revealCeiling);
          finalizeComplete();
        },
      });
      activeTlRef.current = tl;

      tl.to({}, { duration: beat })
        .call(() => {
          setHudVisible(false);
          setLoadingState('CINEMATIC_REVEAL');
          playSfx('intro-reveal');
        })
        .to(
          shaderSweepRef,
          {
            current: 1,
            duration: sweepDur,
            ease: 'power2.inOut',
          },
          beat,
        )
        .to(
          introProgressRef,
          {
            current: 1,
            duration: revealDur,
            ease: 'power3.out',
            onUpdate: () => {
              if (isStaticVisualRef.current) {
                setStaticRevealRatio(introProgressRef.current);
              }
            },
          },
          beat,
        )
        .call(
          () => {
            playSfx('intro-enter');
          },
          undefined,
          beat + sweepDur * 0.5,
        );
    },
    [
      capabilities.reducedMotion,
      finalizeComplete,
      heroEmergeRef,
      introProgressRef,
      killActiveTimeline,
      playSfx,
      setLoadingPercent,
      setLoadingState,
      setStatusLabel,
      shaderSweepRef,
    ],
  );

  // Skip Action (Esc, Space, or Skip Intro button) — only when not halted on an essential ERROR
  const handleSkipIntro = useCallback(() => {
    if (completedRef.current || loadingState === 'ERROR') return;
    abortRef.current?.abort();
    runIdRef.current += 1;
    setHudVisible(false);
    playSfx('intro-enter');
    finalizeComplete();
  }, [finalizeComplete, loadingState, playSfx]);

  useEffect(() => {
    if (loadingState === 'COMPLETE') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (loadingState === 'ERROR') return;
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        handleSkipIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loadingState, handleSkipIntro]);

  // Handle explicit Continue Anyway recovery action
  useEffect(() => {
    if (continueRecoveryToken === 0) return;
    completedRef.current = false;
    runRevealSequence(true);
  }, [continueRecoveryToken, runRevealSequence]);

  // Fast non-blocking entry reveal (subpages bypass completely; Home reveals within ~300ms)
  useEffect(() => {
    if (completedRef.current) return;
    if (!isHomeEntry) {
      finalizeComplete();
      return;
    }

    const runId = ++runIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    killActiveTimeline();

    const isReduced = capabilities.reducedMotion;
    const fastMode = isReturningVisitor;

    introProgressRef.current = fastMode ? 0.64 : 0.25;
    awakeningBeamRef.current = 1;
    shaderSweepRef.current = 0;
    heroEmergeRef.current = 0;
    setHudVisible(!fastMode && !isReduced);

    const isStale = () => runId !== runIdRef.current || controller.signal.aborted;

    const executePipeline = async () => {
      setLoadingState('INITIALIZING');
      setStatusLabel('READY');
      setLoadingPercent(100);

      // Warm initial Home assets silently in background; race against a tight ceiling
      await Promise.race([
        assetPreloader.preloadInitialEntry(entryPath, {
          signal: controller.signal,
          essentialTimeoutMs: 400,
          optionalTimeoutMs: 400,
          maxRetries: 0,
        }),
        new Promise<void>((resolve) =>
          window.setTimeout(resolve, isReduced ? 20 : fastMode ? 60 : 180),
        ),
      ]);

      if (isStale()) return;

      // Wait briefly only if first-frame WebGL materials aren't marked ready yet
      if (!isReduced && !isStaticVisualRef.current && !scenePrepRef.current.materialsReady) {
        await new Promise<void>((resolve) => {
          const startedAt = performance.now();
          const maxWait = fastMode ? 100 : 220;
          const poll = window.setInterval(() => {
            if (isStale() || scenePrepRef.current.materialsReady || performance.now() - startedAt >= maxWait) {
              window.clearInterval(poll);
              resolve();
            }
          }, 20);
        });
      }

      if (isStale()) return;
      runRevealSequence(true);
    };

    void executePipeline();

    return () => {
      controller.abort();
      killActiveTimeline();
    };
  }, [
    retryToken,
    awakeningBeamRef,
    capabilities.reducedMotion,
    entryPath,
    finalizeComplete,
    heroEmergeRef,
    introProgressRef,
    isHomeEntry,
    isReturningVisitor,
    killActiveTimeline,
    runRevealSequence,
    setLoadingPercent,
    setLoadingState,
    setStatusLabel,
    shaderSweepRef,
  ]);

  if (loadingState === 'COMPLETE') {
    return null;
  }

  const spec = MOTION_PERSONALITIES.luxury;
  const isError = loadingState === 'ERROR';
  const showBlackVoidBacking =
    isStaticVisual ||
    loadingState === 'BOOT' ||
    (isHomeEntry && !scenePrep.materialsReady);

  return (
    <AnimatePresence>
      <motion.div
        key="rivalz-cinematic-loader"
        role="dialog"
        aria-modal="false"
        aria-label={`${theme.title} cinematic loading sequence`}
        aria-busy={!isError}
        data-loading-state={loadingState}
        initial={{ opacity: 1 }}
        exit={{
          opacity: 0,
          transition: {
            duration: capabilities.reducedMotion ? 0.01 : 0.32,
            ease: spec.ease,
          },
        }}
        className="pointer-events-none fixed inset-0 z-[70] flex flex-col items-center justify-end px-6 pb-10 md:pb-12"
      >
        {/* Backdrop veil: solid #050507 on direct concept / non-WebGL fallback, transparent over live Home WebGL stage once canvas materials exist */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1, scale: 1 }}
          animate={{
            opacity: showBlackVoidBacking ? 1 : 0,
            scale:
              loadingState === 'CINEMATIC_REVEAL' && !isHomeEntry ? 1.04 : 1,
          }}
          transition={{ duration: 0.35, ease: spec.ease }}
          className="pointer-events-none absolute inset-0 -z-10 bg-[#050507] flex items-center justify-center overflow-hidden"
        >
          {/* Concept-Specific Direct Entry Backdrop or WebGL-Fallback Official Logo */}
          {!isHomeEntry ? (
            <div className="relative flex flex-col items-center justify-center gap-6 px-6">
              {/* Direct Corrupted SMP Visual Choreography */}
              {directConcept === 'corrupted' && (
                <>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 800 500"
                    className="pointer-events-none absolute w-[min(92vw,760px)] h-auto opacity-60"
                  >
                    <path
                      d="M420 20 L392 145 L414 235 L370 340 L395 480"
                      fill="none"
                      stroke="#9B1DF5"
                      strokeWidth="2"
                      strokeOpacity="0.85"
                    />
                    <path
                      d="M392 145 L305 200 M414 235 L505 280 M370 340 L290 380"
                      fill="none"
                      stroke="#C084FC"
                      strokeWidth="1.2"
                      strokeOpacity="0.55"
                    />
                  </svg>
                  <ConceptMark
                    id="corrupted"
                    sizeClassName="relative z-10 w-24 h-24 md:w-28 md:h-28"
                  />
                </>
              )}

              {/* Direct Ranked SMP Visual Choreography */}
              {directConcept === 'ranked' && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-[-140px] w-[1px] left-1/2 -translate-x-24 bg-gradient-to-b from-transparent via-[#D5DCEB]/55 to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-[-140px] w-[1px] left-1/2 translate-x-24 bg-gradient-to-b from-transparent via-[#C7AB6C]/55 to-transparent"
                  />
                  <ConceptMark
                    id="ranked"
                    sizeClassName="relative z-10 w-24 h-24 md:w-28 md:h-28"
                  />
                </>
              )}

              {/* Direct Weapons SMP Visual Choreography */}
              {directConcept === 'weapons' && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-[min(78vw,460px)] h-[1.5px] -rotate-12 bg-gradient-to-r from-transparent via-[#E0A45B] to-transparent opacity-80"
                  />
                  <ConceptMark
                    id="weapons"
                    sizeClassName="relative z-10 w-24 h-24 md:w-28 md:h-28"
                  />
                </>
              )}

              {directConcept === 'generic' && (
                <RivalzLogo
                  size="lg"
                  priority
                  className="relative z-10 w-[min(68vw,340px)] h-auto"
                />
              )}

              <div className="relative z-10 text-center space-y-1">
                <p
                  className="font-mono-tech text-[10px] tracking-[0.22em] uppercase"
                  style={{ color: theme.accent }}
                >
                  {theme.eyebrow}
                </p>
                <p className="font-minecraft text-2xl md:text-3xl font-bold tracking-[0.02em] text-[#F5F3F8]">
                  {theme.title}
                </p>
              </div>
            </div>
          ) : (
            /* WebGL-Fallback or Early Boot Pre-Canvas Stage: Official RivalzLogo + CSS Awakening Sweep */
            <div className="relative flex items-center justify-center px-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-[1px] w-[min(56vw,420px)] bg-gradient-to-r from-transparent via-[#9B1DF5] to-transparent transition-opacity duration-500"
                style={{
                  opacity: isStaticVisual
                    ? Math.max(0.15, 1 - staticRevealRatio * 0.85)
                    : 0.75,
                }}
              />
              <div
                className="relative z-10 transition-[opacity,filter,transform] duration-500"
                style={{
                  opacity: isStaticVisual
                    ? Math.max(0.14, Math.min(1, staticRevealRatio * 1.25))
                    : 0.16,
                  transform: isStaticVisual
                    ? `scale(${(0.94 + staticRevealRatio * 0.06).toFixed(3)})`
                    : 'scale(0.96)',
                  filter: 'drop-shadow(0 0 28px rgba(155, 29, 245, 0.25))',
                }}
              >
                <RivalzLogo
                  size="hero"
                  priority
                  className="w-[min(74vw,420px)] md:w-[460px] h-auto"
                />
              </div>
            </div>
          )}
        </motion.div>

        {/* Stage 03: Restrained Minimal Initialization HUD Under Official Logo */}
        <motion.div
          animate={{
            opacity: hudVisible || isError ? 1 : 0,
            y: hudVisible || isError ? 0 : 12,
          }}
          transition={{ duration: capabilities.reducedMotion ? 0.05 : 0.34, ease: spec.ease }}
          className="relative z-20 flex flex-col items-center gap-3 w-full max-w-[340px]"
        >
          {!isError ? (
            <p className="font-mono-tech text-[10px] tracking-[0.26em] uppercase text-[#8D8996]">
              {isHomeEntry ? 'BUILT FOR RIVALS.' : theme.title}
            </p>
          ) : (
            /* Accessible Recovery Controls when Essential Resources Fail */
            <div
              role="alert"
              className="pointer-events-auto flex flex-col items-center gap-3.5 px-5 py-4 bg-[#0B0910]/95 border border-white/12 text-center"
            >
              <p className="font-mono-tech text-[10px] tracking-[0.2em] uppercase text-[#C084FC]">
                RECOVERY REQUIRED
              </p>
              <p className="text-xs leading-relaxed text-[#A8A3B5]">
                {errorDetail ||
                  'Essential world resources could not be verified.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={triggerRetry}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] bg-[#9D4EDD] text-[#050507] hover:bg-[#B26EEB] transition-colors min-h-[38px] rivalz-focus"
                >
                  <RotateCcw size={13} />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={triggerContinueRecovery}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium uppercase tracking-[0.1em] border border-white/15 text-[#F1EEF5] hover:border-[#9D4EDD] transition-colors min-h-[38px] rivalz-focus"
                >
                  <span>Continue</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </motion.div>

        {/* Subtle Skip Control: Top-Right on mobile (avoids HUD overlap), Bottom-Right on desktop */}
        {!isError && hudVisible && (
          <button
            type="button"
            onClick={handleSkipIntro}
            className="pointer-events-auto fixed top-5 right-5 md:top-auto md:bottom-7 md:right-8 px-3.5 py-2 font-mono-tech text-[11px] tracking-[0.14em] uppercase text-[#8D8996] hover:text-[#F1EEF5] border border-white/10 bg-[#050507]/75 hover:border-[#9D4EDD]/60 transition-colors min-h-[36px] rivalz-focus"
          >
            Skip Intro
          </button>
        )}
      </motion.div>
    </AnimatePresence>
  );
};
