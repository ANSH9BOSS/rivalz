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

      const beat = isFast ? 0.04 : 0.12;
      const sweepDur = isFast ? 0.22 : 0.42;
      const revealDur = isFast ? 0.24 : 0.48;
      const ceilingMs = Math.round((beat + Math.max(sweepDur, revealDur) + 0.25) * 1000);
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
          beat + sweepDur * 0.55,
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

  // Deterministic Loading Engine Pipeline (re-runs on mount or explicit Retry)
  useEffect(() => {
    if (completedRef.current) return;

    const runId = ++runIdRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    killActiveTimeline();

    const isReduced = capabilities.reducedMotion;
    const isMobile = capabilities.isMobileViewport;
    const speedFactor = isMobile ? 0.8 : 1.0;
    const fastMode = isReturningVisitor && isHomeEntry;

    introProgressRef.current = isHomeEntry ? (fastMode ? 0.54 : 0.02) : 1;
    awakeningBeamRef.current = fastMode ? 1 : 0;
    shaderSweepRef.current = 0;
    heroEmergeRef.current = isHomeEntry ? 0 : 1;
    setHudVisible(true);

    const isStale = () => runId !== runIdRef.current || controller.signal.aborted;

    const executePipeline = async () => {
      // 1. BOOT -> INITIALIZING + Stage 01 Awakening (on Home)
      setLoadingState('INITIALIZING');
      setStatusLabel('INITIALIZING EXPERIENCE');
      setLoadingPercent(isReduced ? 20 : 6);

      if (isHomeEntry && !isReduced) {
        playSfx('intro-awakening');
        const awakeTl = gsap.timeline();
        activeTlRef.current = awakeTl;
        awakeTl
          .to(
            awakeningBeamRef,
            {
              current: 1,
              duration: (fastMode ? 0.14 : 0.42) * speedFactor,
              ease: 'power2.inOut',
            },
            0,
          )
          .to(
            introProgressRef,
            {
              current: fastMode ? 0.68 : 0.24,
              duration: (fastMode ? 0.14 : 0.42) * speedFactor,
              ease: 'power2.out',
              onUpdate: () => {
                if (isStaticVisualRef.current) {
                  setStaticRevealRatio(introProgressRef.current);
                }
              },
            },
            0,
          );
        await new Promise<void>((resolve) => {
          awakeTl.eventCallback('onComplete', () => resolve());
        });
      } else {
        await new Promise<void>((resolve) => window.setTimeout(resolve, isReduced ? 10 : 40));
      }

      if (isStale()) return;

      // 2. ASSET_LOADING + Stage 02 Materialization tracking real tasks
      setLoadingState('ASSET_LOADING');
      setStatusLabel('LOADING WORLD ASSETS');
      setLoadingPercent(18);

      const preloadResult = await assetPreloader.preloadInitialEntry(entryPath, {
        signal: controller.signal,
        essentialTimeoutMs: 4200,
        optionalTimeoutMs: 2200,
        maxRetries: 2,
        onProgress: (loaded, total) => {
          if (isStale()) return;
          const ratio = total > 0 ? loaded / total : 1;
          const pct = 18 + ratio * 44; // [18% .. 62%] real asset progress
          setLoadingPercent(pct);

          if (isHomeEntry && !isReduced) {
            const targetRecon = fastMode ? 0.74 : 0.24 + ratio * 0.36;
            gsap.to(introProgressRef, {
              current: Math.max(introProgressRef.current, targetRecon),
              duration: 0.22 * speedFactor,
              ease: 'power2.out',
              overwrite: true,
              onUpdate: () => {
                if (isStaticVisualRef.current) {
                  setStaticRevealRatio(introProgressRef.current);
                }
              },
            });
          }
        },
      });

      if (isStale()) return;

      if (preloadResult.failedOptionalCount > 0) {
        console.warn(
          `[CinematicLoader] ${preloadResult.failedOptionalCount} optional asset(s) failed to preload cleanly; continuing with fallback surface.`,
        );
      }

      if (preloadResult.essentialFailed) {
        setErrorDetail(
          `Could not verify required resources (${preloadResult.failedEssentialUrls.join(', ')}).`,
        );
        setStatusLabel('RECOVERY REQUIRED');
        setLoadingState('ERROR');
        return;
      }

      // 3. SCENE_PREPARATION (Materials -> Shaders -> Establishing Scene)
      setLoadingState('SCENE_PREPARATION');

      const waitForSubstage = (
        label: LoadingStatusLabel,
        targetPct: number,
        targetIntroP: number,
        predicate: () => boolean,
        maxWaitMs: number,
      ) =>
        new Promise<void>((resolve) => {
          if (isStale()) {
            resolve();
            return;
          }
          setStatusLabel(label);
          setLoadingPercent(targetPct);

          if (isHomeEntry && !isReduced) {
            gsap.to(introProgressRef, {
              current: Math.max(introProgressRef.current, targetIntroP),
              duration: (fastMode ? 0.1 : 0.24) * speedFactor,
              ease: 'power2.out',
              overwrite: true,
              onUpdate: () => {
                if (isStaticVisualRef.current) {
                  setStaticRevealRatio(introProgressRef.current);
                }
              },
            });
          }

          if (predicate()) {
            if (isReduced) {
              resolve();
              return;
            }
            window.setTimeout(resolve, fastMode ? 12 : 85);
            return;
          }

          const startedAt = performance.now();
          const poll = window.setInterval(() => {
            if (isStale()) {
              window.clearInterval(poll);
              resolve();
              return;
            }
            if (predicate() || performance.now() - startedAt >= maxWaitMs) {
              window.clearInterval(poll);
              resolve();
            }
          }, 28);
        });

      const prepLimit = isReduced ? 150 : fastMode ? 420 : 950;
      const compLimit = isReduced ? 150 : prepLimit + 250;

      await waitForSubstage(
        'PREPARING MATERIALS',
        72,
        0.64,
        () => !isHomeEntry || isStaticVisualRef.current || scenePrepRef.current.materialsReady,
        prepLimit,
      );
      if (isStale()) return;

      if (isHomeEntry && !isReduced) {
        playSfx('intro-assemble');
      }

      await waitForSubstage(
        'COMPILING SHADERS',
        84,
        0.74,
        () => !isHomeEntry || isStaticVisualRef.current || scenePrepRef.current.shadersCompiled,
        compLimit,
      );
      if (isStale()) return;

      await waitForSubstage(
        'ESTABLISHING SCENE',
        94,
        0.8,
        () => !isHomeEntry || isStaticVisualRef.current || scenePrepRef.current.atlasReady,
        prepLimit,
      );
      if (isStale()) return;

      // 4. READY -> Stage 04 CINEMATIC_REVEAL -> COMPLETE
      runRevealSequence(fastMode || !isHomeEntry);
    };

    void executePipeline();

    return () => {
      controller.abort();
      killActiveTimeline();
    };
  }, [
    retryToken,
    awakeningBeamRef,
    capabilities.isMobileViewport,
    capabilities.reducedMotion,
    entryPath,
    heroEmergeRef,
    introProgressRef,
    isHomeEntry,
    isReturningVisitor,
    killActiveTimeline,
    playSfx,
    runRevealSequence,
    setErrorDetail,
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
                <p
                  className="text-2xl md:text-3xl tracking-[0.04em] uppercase text-[#F1EEF5]"
                  style={{ fontFamily: "'Anton', var(--font-display)" }}
                >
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
            <>
              <p className="font-mono-tech text-[10px] tracking-[0.26em] uppercase text-[#8D8996]">
                {isHomeEntry ? 'BUILT FOR RIVALS.' : theme.title}
              </p>

              {/* Thin Horizontal Progress Line */}
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={loadingPercent}
                aria-label="Initialization progress"
                className="w-[min(68vw,260px)] h-[2px] bg-white/10 overflow-hidden"
              >
                <div
                  className="h-full w-full origin-left transition-transform duration-150 ease-out"
                  style={{
                    backgroundColor: theme.accent,
                    transform: `scaleX(${Math.max(0.02, loadingPercent / 100)})`,
                  }}
                />
              </div>

              {/* Real Initialization Task Label + Exact Percentage */}
              <div className="flex items-center justify-between w-[min(68vw,260px)] font-mono-tech text-[10px] tracking-[0.16em] uppercase">
                <span className="text-[#A8A3B5]" data-testid="loader-status-label">
                  {statusLabel}
                </span>
                <span
                  className="text-[#F1EEF5] tabular-nums"
                  data-testid="loader-percent"
                >
                  {loadingPercent}%
                </span>
              </div>
            </>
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
