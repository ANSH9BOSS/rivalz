import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  buildConfiguredRanks,
  RANKED_CHAPTERS,
  RANKED_PLUGIN_CONFIG,
  type RankedChapterDef,
} from '../data/rankedSmpRegistry';
import {
  AbilitySimulationEngine,
  type SimulationSnapshot,
  type SimulationTimeScale,
} from '../engine/abilities/AbilitySimulationEngine';
import { minecraftAbilitySoundSynth } from '../engine/abilities/MinecraftSoundSynth';
import { HierarchyHammerAbilityController } from '../engine/abilities/ParticleAndDebrisBuffer';
import { useAudio } from '../engine/audio/AudioContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { hapticFeedbackController } from '../engine/interaction/HapticFeedbackController';
import { useInteractionDirector } from '../engine/interaction/InteractionDirector';
import { bindInteractiveDisplayHeading } from '../engine/interaction/InteractiveTypographyController';
import { globalMotionDirector } from '../engine/motion/GlobalMotionDirector';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { ConceptMark } from '../components/brand/ConceptMark';
import {
  createInitialHierarchyEngineState,
  RankedStage3D,
  type HierarchyArchiveEngineState,
  type RankedStageInteractiveState,
} from '../components/ranked/RankedStage3D';
import { shortestRankLoopDelta } from '../components/ranked/rankedArchiveMath';
import {
  clamp01,
  computeRankedDirectorState,
  updateDampedScroll,
  type RankedDirectorState,
} from '../components/ranked/rankedTimelineConfig';
import { RankedNavRail } from '../components/ranked/chapters/RankedNavRail';
import { HierarchyChapterHud } from '../components/ranked/chapters/HierarchyChapterHud';
import {
  HierarchyHammerChapterHud,
  type HammerViewMode,
} from '../components/ranked/chapters/HierarchyHammerChapterHud';
import { DiamondSpearChapterHud } from '../components/ranked/chapters/DiamondSpearChapterHud';
import { DragonEggChapterHud } from '../components/ranked/chapters/DragonEggChapterHud';
import {
  computeDragonEggLocatorState,
  wrapAngleDeg,
  type DragonEggLocatorFrame,
} from '../components/ranked/dragon-egg/dragonEggLocator';

gsap.registerPlugin(ScrollTrigger);

export const RankedExperiencePage: React.FC = () => {
  const { capabilities } = usePerformance();
  const { preferences, playSfx } = useAudio();
  const { isTransitioning } = useRouteTransition();
  const { menuOpen } = useCinematicDirector();
  const { setAccentOverride, setTransientInteraction, clearTransientIfSource, emitClickFeedback } =
    useInteractionDirector();

  const isTransitioningRef = useRef(isTransitioning);
  isTransitioningRef.current = isTransitioning;

  const tiers = useMemo(
    () => buildConfiguredRanks(RANKED_PLUGIN_CONFIG.totalRanks),
    [],
  );

  // 5-Chapter Director State (01 Arrival -> 05 Dragon Egg)
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [stageVisible, setStageVisible] = useState(true);

  const trackRef = useRef<HTMLDivElement>(null);
  const stageAreaRef = useRef<HTMLDivElement>(null);
  const targetProgressRef = useRef(0);
  const dampedProgressRef = useRef(0);
  const lastChapterRef = useRef(0);
  const scrollTweenRef = useRef<gsap.core.Tween | null>(null);
  const jumpingLockRef = useRef(false);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const conduitBeamRef = useRef<HTMLDivElement>(null);
  const arrivalLayerRef = useRef<HTMLDivElement>(null);
  const arrivalTitleRef = useRef<HTMLParagraphElement>(null);
  const chapterLayerRef = useRef<HTMLDivElement>(null);

  const directorRef = useRef<RankedDirectorState>(
    computeRankedDirectorState(0),
  );

  // Chapter 02 Hierarchy Carousel State
  const [selectedRankIndex, setSelectedRankIndex] = useState(0);
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const hierarchyEngineRef = useRef<HierarchyArchiveEngineState>(
    createInitialHierarchyEngineState(0),
  );
  const diamondRef = useRef<HTMLDivElement>(null);

  const dragMetaRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    totalMovePx: number;
    horizontalLocked: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    totalMovePx: 0,
    horizontalLocked: false,
  });

  // Chapters 03–05 Interactive States
  const [hammerView, setHammerView] = useState<HammerViewMode>('inspect');
  const [hammerZoom, setHammerZoom] = useState(3.85);
  const [spearInspectOrbit, setSpearInspectOrbit] = useState(false);
  const [spearInHandPreview, setSpearInHandPreview] = useState(false);

  const eggTargetYawRef = useRef(0);
  const [eggResetSignal, setEggResetSignal] = useState(0);
  const [eggLocatorFrame, setEggLocatorFrame] = useState<DragonEggLocatorFrame>(() => ({
    ...computeDragonEggLocatorState(0, 0),
    titleReveal: 0,
    eggEmergence: 0,
    locatorReveal: 0,
    indicatorReveal: 0,
    interactiveReady: false,
  }));

  // 20 TPS Ability Simulation Engine
  const simEngine = useMemo(() => new AbilitySimulationEngine(1337), []);
  const hammerController = useMemo(
    () => new HierarchyHammerAbilityController(simEngine),
    [simEngine],
  );
  const [simSnapshot, setSimSnapshot] = useState<SimulationSnapshot>(() =>
    simEngine.getSnapshot(),
  );

  // Shared 60fps ref synced with React state
  const interactiveRef = useRef<RankedStageInteractiveState>({
    tiers,
    selectedRankIndex: 0,
    hammerView: 'inspect',
    hammerZoom: 3.85,
    spearInspectMode: false,
    spearInHandPreview: false,
    lungePulseTime: -99999,
    eggResetSignal: 0,
    revealFrame: 0,
    revealRunning: false,
    verdictShockwaveTime: -99999,
  });

  useEffect(() => {
    const cur = interactiveRef.current;
    cur.tiers = tiers;
    cur.selectedRankIndex = Math.min(selectedRankIndex, Math.max(0, tiers.length - 1));
    cur.hammerView = hammerView;
    cur.hammerZoom = hammerZoom;
    cur.spearInspectMode = spearInspectOrbit;
    cur.spearInHandPreview = spearInHandPreview;
    cur.eggResetSignal = eggResetSignal;
  }, [
    tiers,
    selectedRankIndex,
    hammerView,
    hammerZoom,
    spearInspectOrbit,
    spearInHandPreview,
    eggResetSignal,
  ]);

  useEffect(() => {
    const el = arrivalTitleRef.current;
    if (!el || capabilities.isTouchDevice || capabilities.reducedMotion) return;
    return bindInteractiveDisplayHeading(el, {
      maxTrackingShiftPx: 1.6,
      maxDisplacementPx: 2.5,
      maxScaleBoost: 0.018,
    });
  }, [capabilities.isTouchDevice, capabilities.reducedMotion]);

  useEffect(() => {
    return () => {
      clearTransientIfSource('ranked-drag');
    };
  }, [clearTransientIfSource]);

  useEffect(() => {
    minecraftAbilitySoundSynth.syncSettings(
      !preferences.muted,
      preferences.masterVolume * preferences.sfxVolume,
    );
  }, [preferences.muted, preferences.masterVolume, preferences.sfxVolume]);

  useEffect(() => {
    const unsubAudio = simEngine.onAudio((cue) => {
      minecraftAbilitySoundSynth.playCue(cue);
      if (cue.sound === 'ENTITY_GENERIC_EXPLODE') {
        interactiveRef.current.verdictShockwaveTime = performance.now();
      }
    });
    return () => {
      unsubAudio();
      hammerController.dispose();
      minecraftAbilitySoundSynth.dispose();
    };
  }, [simEngine, hammerController]);

  // Reversible ScrollTrigger + Damped Timeline Director
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const st = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        if (!jumpingLockRef.current && !isTransitioningRef.current) {
          targetProgressRef.current = clamp01(self.progress);
        }
      },
    });

    const onResizeSync = () => {
      st.refresh();
    };

    const cancelAutoScroll = () => {
      jumpingLockRef.current = false;
      scrollTweenRef.current?.kill();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        setStageVisible(entry.isIntersecting);
      },
      { threshold: 0.01 },
    );
    observer.observe(track);

    window.addEventListener('resize', onResizeSync, { passive: true });
    window.addEventListener('wheel', cancelAutoScroll, { passive: true });
    window.addEventListener('touchstart', cancelAutoScroll, { passive: true });

    const unsubTick = globalMotionDirector.subscribeTick((dt) => {
      if (capabilities.reducedMotion) {
        dampedProgressRef.current = targetProgressRef.current;
      } else {
        dampedProgressRef.current = updateDampedScroll(
          dampedProgressRef.current,
          targetProgressRef.current,
          dt,
          12.0,
        );
        if (Math.abs(targetProgressRef.current - dampedProgressRef.current) < 0.002) {
          dampedProgressRef.current = targetProgressRef.current;
        }
      }

      const nextDirector = computeRankedDirectorState(dampedProgressRef.current);
      directorRef.current = nextDirector;

      if (arrivalLayerRef.current) {
        arrivalLayerRef.current.style.opacity = nextDirector.arrivalWeight.toFixed(3);
        arrivalLayerRef.current.style.visibility =
          nextDirector.arrivalWeight > 0.02 ? 'visible' : 'hidden';
      }

      if (chapterLayerRef.current) {
        chapterLayerRef.current.style.opacity = nextDirector.t12.toFixed(3);
        chapterLayerRef.current.style.visibility =
          nextDirector.t12 > 0.02 ? 'visible' : 'hidden';
      }

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleY(${Math.max(
          0.03,
          nextDirector.progress,
        ).toFixed(4)})`;
      }

      if (conduitBeamRef.current) {
        conduitBeamRef.current.style.opacity = (
          nextDirector.conduitPulse * 0.65
        ).toFixed(3);
        conduitBeamRef.current.style.transform = `scaleX(${(
          0.35 +
          nextDirector.conduitPulse * 0.65
        ).toFixed(3)})`;
      }

      if (lastChapterRef.current !== nextDirector.activeChapterIndex) {
        lastChapterRef.current = nextDirector.activeChapterIndex;
        setActiveChapterIndex(nextDirector.activeChapterIndex);
      }
    });

    return () => {
      unsubTick();
      st.kill();
      observer.disconnect();
      scrollTweenRef.current?.kill();
      window.removeEventListener('resize', onResizeSync);
      window.removeEventListener('wheel', cancelAutoScroll);
      window.removeEventListener('touchstart', cancelAutoScroll);
    };
  }, [capabilities.reducedMotion]);

  const jumpToChapter = useCallback(
    (chapter: RankedChapterDef) => {
      const track = trackRef.current;
      if (!track) return;
      playSfx('transition');
      const rect = track.getBoundingClientRect();
      const docTop = window.scrollY + rect.top;
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const clampedTarget = clamp01(chapter.targetProgress);
      const targetY = docTop + clampedTarget * scrollable;

      scrollTweenRef.current?.kill();
      if (capabilities.reducedMotion) {
        jumpingLockRef.current = true;
        window.scrollTo(0, targetY);
        targetProgressRef.current = clampedTarget;
        dampedProgressRef.current = clampedTarget;
        window.setTimeout(() => {
          jumpingLockRef.current = false;
        }, 80);
        return;
      }

      jumpingLockRef.current = true;
      const proxy = { y: window.scrollY, p: dampedProgressRef.current };
      scrollTweenRef.current = gsap.to(proxy, {
        y: targetY,
        p: clampedTarget,
        duration: 0.42,
        ease: 'power2.out',
        onUpdate: () => {
          window.scrollTo(0, proxy.y);
          targetProgressRef.current = proxy.p;
          dampedProgressRef.current = proxy.p;
        },
        onComplete: () => {
          window.scrollTo(0, targetY);
          targetProgressRef.current = clampedTarget;
          dampedProgressRef.current = clampedTarget;
          jumpingLockRef.current = false;
        },
      });
    },
    [capabilities.reducedMotion, playSfx],
  );

  // Chapter 02 Hierarchy Carousel Helpers
  const navigateToRankIndex = useCallback(
    (targetIdx: number) => {
      const eng = hierarchyEngineRef.current;
      const total = tiers.length;
      const wrappedTarget = ((targetIdx % total) + total) % total;
      const delta = shortestRankLoopDelta(eng.s, wrappedTarget, total);
      const dir: 1 | -1 = delta >= 0 ? 1 : -1;
      eng.lastDirection = dir;
      eng.settledIndex = wrappedTarget;
      eng.T = Math.round(eng.s + delta);
      setNavDirection(dir);
      setSelectedRankIndex(wrappedTarget);
      emitClickFeedback({
        kind: 'rank-select',
        accentHex: tiers[wrappedTarget]?.gradient.from ?? '#F2BC45',
      });
      hapticFeedbackController.triggerHaptic('select');
    },
    [emitClickFeedback, tiers],
  );

  const stepHierarchyCarousel = useCallback(
    (stepDelta: number) => {
      const eng = hierarchyEngineRef.current;
      const total = tiers.length;
      const dir: 1 | -1 = stepDelta >= 0 ? 1 : -1;
      const nextTargetSlot = Math.round(eng.T) + stepDelta;
      const wrappedTarget = ((nextTargetSlot % total) + total) % total;
      eng.lastDirection = dir;
      eng.settledIndex = wrappedTarget;
      eng.T = nextTargetSlot;
      setNavDirection(dir);
      setSelectedRankIndex(wrappedTarget);
      emitClickFeedback({
        kind: 'rank-select',
        accentHex: tiers[wrappedTarget]?.gradient.from ?? '#F2BC45',
      });
      hapticFeedbackController.triggerHaptic('select');
    },
    [emitClickFeedback, tiers],
  );

  const handleSelectRankFrom3D = useCallback(
    (idx: number, dir: 1 | -1) => {
      setNavDirection(dir);
      setSelectedRankIndex(idx);
      emitClickFeedback({
        kind: 'rank-select',
        accentHex: tiers[idx]?.gradient.from ?? '#F2BC45',
      });
      hapticFeedbackController.triggerHaptic('select');
    },
    [emitClickFeedback, tiers],
  );

  // Horizontal drag + pointer parallax + keyboard controls (Chapter 02 Hierarchy & Chapter 05 Dragon Egg viewing direction)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((activeChapterIndex !== 1 && activeChapterIndex !== 4) || menuOpen) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button, input, select, a, label, [role="slider"]')) {
      return;
    }

    const meta = dragMetaRef.current;
    meta.active = true;
    meta.pointerId = e.pointerId;
    meta.startX = e.clientX;
    meta.startY = e.clientY;
    meta.lastX = e.clientX;
    meta.lastTime = performance.now();
    meta.totalMovePx = 0;
    meta.horizontalLocked = false;

    if (activeChapterIndex === 1) {
      hierarchyEngineRef.current.dragging = true;
      hierarchyEngineRef.current.dragVelocity = 0;
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageAreaRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      hierarchyEngineRef.current.pointerNdc.x =
        ((e.clientX - rect.left) / rect.width) * 2 - 1;
      hierarchyEngineRef.current.pointerNdc.y = -(
        ((e.clientY - rect.top) / rect.height) * 2 -
        1
      );
    }

    const meta = dragMetaRef.current;
    if (!meta.active) return;

    const dxTotal = e.clientX - meta.startX;
    const dyTotal = e.clientY - meta.startY;
    if (!meta.horizontalLocked) {
      if (Math.abs(dyTotal) > Math.abs(dxTotal) + 6) {
        meta.active = false;
        hierarchyEngineRef.current.dragging = false;
        return;
      }
      if (Math.abs(dxTotal) > 6) {
        meta.horizontalLocked = true;
        setTransientInteraction({
          mode: 'horizontal-dragging',
          accentHex:
            activeChapterIndex === 4
              ? '#9D5CFF'
              : tiers[selectedRankIndex]?.gradient.from ?? '#F2BC45',
          label: activeChapterIndex === 4 ? 'View' : 'Drag',
          source: 'ranked-drag',
        });
      } else {
        return;
      }
    }

    const now = performance.now();
    const dx = e.clientX - meta.lastX;
    const dtMs = Math.max(1, now - meta.lastTime);
    meta.totalMovePx += Math.abs(dx);
    meta.lastX = e.clientX;
    meta.lastTime = now;

    const stageWidth = rect?.width || 1000;

    if (activeChapterIndex === 4) {
      const degPerPx = 180 / Math.max(240, stageWidth * 0.45);
      eggTargetYawRef.current = wrapAngleDeg(
        eggTargetYawRef.current + dx * degPerPx,
      );
      return;
    }

    const pxPerSlot = capabilities.isMobileViewport
      ? Math.max(96, stageWidth * 0.24)
      : Math.max(120, stageWidth * 0.125);

    const deltaSlots = -dx / pxPerSlot;
    hierarchyEngineRef.current.T += deltaSlots;
    const instVel = (deltaSlots / dtMs) * 1000;
    hierarchyEngineRef.current.dragVelocity =
      hierarchyEngineRef.current.dragVelocity * 0.6 + instVel * 0.4;
  };

  const finishStageDrag = () => {
    const meta = dragMetaRef.current;
    clearTransientIfSource('ranked-drag');
    if (!meta.active) return;
    meta.active = false;

    if (activeChapterIndex !== 1) return;

    const eng = hierarchyEngineRef.current;
    eng.dragging = false;

    if (meta.totalMovePx < 7) {
      eng.T = Math.round(eng.T);
      return;
    }

    const throwSlots = Math.max(-3.0, Math.min(3.0, eng.dragVelocity * 0.18));
    eng.T = Math.round(eng.T + throwSlots);
    eng.dragVelocity = 0;
    playSfx('transition');
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (activeChapterIndex !== 1 || menuOpen) return;
    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    const isHorizontal = absX > absY && absX > 4;
    const isShift = e.shiftKey && absY > 2;
    if (!isHorizontal && !isShift) return;

    e.preventDefault();
    const raw = isHorizontal ? e.deltaX : e.deltaY;
    stepHierarchyCarousel(raw > 0 ? 1 : -1);
  };

  // Chapter 05 Dragon Egg 60 FPS Locator synchronization & smooth reset
  const handleEggLocatorFrame = useCallback((frame: DragonEggLocatorFrame) => {
    setEggLocatorFrame(frame);
  }, []);

  const handleDragEggYaw = useCallback((deltaDeg: number) => {
    eggTargetYawRef.current = wrapAngleDeg(eggTargetYawRef.current + deltaDeg);
  }, []);

  const handleResetDragonEgg = useCallback(() => {
    eggTargetYawRef.current = 0;
    setEggResetSignal((s) => s + 1);
  }, []);

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (menuOpen) return;
    if (activeChapterIndex === 4) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        eggTargetYawRef.current = wrapAngleDeg(eggTargetYawRef.current + 12);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        eggTargetYawRef.current = wrapAngleDeg(eggTargetYawRef.current - 12);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleResetDragonEgg();
      }
      return;
    }
    if (activeChapterIndex !== 1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepHierarchyCarousel(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepHierarchyCarousel(-1);
    }
  };

  const handleSyncHudSnapshot = useCallback(() => {
    setSimSnapshot(simEngine.getSnapshot());
  }, [simEngine]);

  // Chapter 03 Ability Triggers
  const handleActivateSentencing = useCallback(
    (speed: number, missCooldown: boolean) => {
      const res = hammerController.activateSentencing({
        speedSetting: speed,
        triggerMissCooldown: missCooldown,
        eyeDirection: [1, 0.14, 0],
      });
      setSimSnapshot(simEngine.getSnapshot());
      return res.reason;
    },
    [hammerController, simEngine],
  );

  const handlePerformQualifyingAttack = useCallback(
    (
      kind: 'mace_smash' | 'airborne_hit' | 'sentencing_hit',
      fallDistance: number,
      resistanceAmp: number | null,
    ) => {
      const res = hammerController.performQualifyingAttack(kind, fallDistance, {
        resistanceAmplifier: resistanceAmp,
      });
      setSimSnapshot(simEngine.getSnapshot());
      return res.message;
    },
    [hammerController, simEngine],
  );

  const handleTriggerVerdictPreview = useCallback(
    (resistanceAmp: number | null) => {
      hammerController.triggerVerdict(
        { resistanceAmplifier: resistanceAmp, isPreviewOnly: true },
        true,
      );
      setSimSnapshot(simEngine.getSnapshot());
    },
    [hammerController, simEngine],
  );

  const handleTriggerExecutionSkull = useCallback(() => {
    hammerController.triggerExecutionSkull();
    setSimSnapshot(simEngine.getSnapshot());
  }, [hammerController, simEngine]);

  const handleSetTimeScale = useCallback(
    (scale: SimulationTimeScale) => {
      simEngine.timeScale = scale;
      setSimSnapshot(simEngine.getSnapshot());
    },
    [simEngine],
  );

  const handleTogglePause = useCallback(() => {
    simEngine.paused = !simEngine.paused;
    setSimSnapshot(simEngine.getSnapshot());
  }, [simEngine]);

  const handleResetSimulation = useCallback(() => {
    simEngine.resetAll(40);
    setSimSnapshot(simEngine.getSnapshot());
  }, [simEngine]);

  // Chapter 04 Lunge III visual pulse
  const handleTriggerLungePreview = useCallback(() => {
    interactiveRef.current.lungePulseTime = performance.now();
    minecraftAbilitySoundSynth.playCue({
      sound: 'SPEAR_LUNGE',
      volume: 0.8,
      pitch: 1.05,
      tick: simEngine.tick,
    });
    for (let i = 0; i < 18; i++) {
      simEngine.spawnParticle({
        kind: 'LUNGE_TRAIL',
        x: -0.4 + i * 0.14,
        y: 1.35 + (Math.random() - 0.5) * 0.2,
        z: (Math.random() - 0.5) * 0.25,
        vx: 0.08,
        vy: 0.01,
        vz: 0,
        r: 0.29,
        g: 0.93,
        b: 0.85,
        size: 1.15,
        maxAgeTicks: 16,
        gravity: 0,
        drag: 0.92,
      });
    }
  }, [simEngine]);


  // Right-click shortcut for Sentencing in Chapter 03 Sentencing view
  const handleCanvasContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (activeChapterIndex === 2 && hammerView === 'sentencing') {
        e.preventDefault();
        handleActivateSentencing(1.0, false);
      }
    },
    [activeChapterIndex, hammerView, handleActivateSentencing],
  );

  const inspectOrbitActive =
    (activeChapterIndex === 2 && hammerView === 'inspect') ||
    (activeChapterIndex === 3 && spearInspectOrbit);

  const selectedTier = tiers[selectedRankIndex] ?? tiers[0];
  const dynamicAccentHex =
    activeChapterIndex === 1
      ? selectedTier.gradient.from
      : activeChapterIndex === 3
        ? '#4AEDD9'
        : activeChapterIndex === 4
          ? '#C04AE8'
          : '#F2BC45';

  useEffect(() => {
    setAccentOverride(dynamicAccentHex);
  }, [dynamicAccentHex, setAccentOverride]);

  const trackHeightClass = capabilities.reducedMotion
    ? 'h-[160vh]'
    : 'h-[380vh] md:h-[420vh]';

  return (
    <div
      ref={trackRef}
      data-concept="ranked"
      aria-label="Ranked SMP Experience"
      className={`relative w-full bg-[#050507] text-[#E2E6EF] ${trackHeightClass}`}
    >

      {/* PERSISTENT CINEMATIC VIEWPORT */}
      <div
        ref={stageAreaRef}
        tabIndex={0}
        onKeyDown={handleStageKeyDown}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={finishStageDrag}
        onPointerCancel={finishStageDrag}
        onWheel={handleStageWheel}
        onContextMenu={handleCanvasContextMenu}
        className="sticky top-0 h-[100svh] min-h-[460px] lg:min-h-[620px] w-full overflow-hidden bg-[#050507] touch-pan-y select-none focus:outline-none"
      >
        {/* Full-bleed Unified 3D WebGL Arena */}
        <div className="absolute inset-0 z-0">
          <RankedStage3D
            tiers={tiers}
            directorRef={directorRef}
            interactiveRef={interactiveRef}
            hierarchyEngineRef={hierarchyEngineRef}
            diamondRef={diamondRef}
            simEngine={simEngine}
            eggTargetYawRef={eggTargetYawRef}
            onSyncHudSnapshot={handleSyncHudSnapshot}
            onSelectRankFrom3D={handleSelectRankFrom3D}
            onEggLocatorFrame={handleEggLocatorFrame}
            inspectOrbitActive={inspectOrbitActive}
            isVisible={stageVisible && !menuOpen}
            isMobile={capabilities.isMobileViewport}
            isSoftwareGl={capabilities.isSoftwareGl}
            reducedMotion={capabilities.reducedMotion}
            zoomDistance={hammerZoom}
          />
        </div>

        {/* CHAPTER 01 ARRIVAL — Official Logo & "RANKED SMP" Only */}
        <div
          ref={arrivalLayerRef}
          aria-hidden={activeChapterIndex !== 0}
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-end pb-[max(3.5rem,calc(1.5rem+var(--safe-bottom)))] sm:pb-20 will-change-[opacity]"
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <div
              data-shared-target="ranked"
              data-cursor="logo-interaction"
              className="pointer-events-auto"
            >
              <ConceptMark id="ranked" sizeClassName="w-16 h-16 sm:w-20 sm:h-20" />
            </div>
            <p
              ref={arrivalTitleRef}
              data-interactive-typo="true"
              data-motion-fragment-text="true"
              className="font-minecraft text-3xl sm:text-5xl font-bold tracking-[0.06em] text-[#E2E6EF] uppercase will-change-transform"
            >
              RANKED SMP
            </p>
            <button
              type="button"
              onClick={() => jumpToChapter(RANKED_CHAPTERS[1])}
              data-cursor="button-hover"
              data-cursor-accent="#F2BC45"
              className="pointer-events-auto mt-1 min-h-[44px] px-4 font-mono-tech text-[10px] uppercase tracking-[0.28em] text-[#8D95A5] hover:text-[#F2BC45] transition-colors rivalz-focus"
            >
              01 · Arrival ↓
            </button>
          </div>
        </div>

        {/* CHAPTER NAV RAIL (01..06) */}
        <RankedNavRail
          activeChapterIndex={activeChapterIndex}
          visible={activeChapterIndex > 0}
          accentHex={dynamicAccentHex}
          onSelectChapter={jumpToChapter}
        />

        {/* Right Minimal Vertical Scroll Rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:block absolute right-4 top-1/2 -translate-y-1/2 z-30"
        >
          <div className="h-28 w-[2px] bg-white/12 overflow-hidden">
            <div
              ref={progressFillRef}
              className="h-full w-full origin-top will-change-transform transition-colors duration-300"
              style={{
                backgroundColor: dynamicAccentHex,
                transform: 'scaleY(0.03)',
              }}
            />
          </div>
        </div>

        {/* Metallic Seam Conduit Pulse */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center"
        >
          <div
            ref={conduitBeamRef}
            className="h-[2px] w-[min(56vw,540px)] opacity-0 will-change-transform"
            style={{
              background: `linear-gradient(90deg, transparent, ${dynamicAccentHex}, transparent)`,
            }}
          />
        </div>

        {/* ACTIVE CHAPTER PERIMETER OVERLAYS (02..05) */}
        <div
          ref={chapterLayerRef}
          className="pointer-events-none absolute inset-0 z-30 will-change-[opacity]"
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          {activeChapterIndex === 1 && (
            <HierarchyChapterHud
              tiers={tiers}
              selectedIndex={Math.min(selectedRankIndex, Math.max(0, tiers.length - 1))}
              navDirection={navDirection}
              reducedMotion={capabilities.reducedMotion}
              diamondRef={diamondRef}
              onSelectIndex={navigateToRankIndex}
              onStepCarousel={stepHierarchyCarousel}
              onRevealStateChange={(running, frame) => {
                interactiveRef.current.revealRunning = running;
                interactiveRef.current.revealFrame = frame;
              }}
              onEmitAudio={(cue) => minecraftAbilitySoundSynth.playCue(cue)}
            />
          )}

          {activeChapterIndex === 2 && (
            <HierarchyHammerChapterHud
              viewMode={hammerView}
              onChangeViewMode={setHammerView}
              zoomDistance={hammerZoom}
              onChangeZoom={setHammerZoom}
              snapshot={simSnapshot}
              onActivateSentencing={handleActivateSentencing}
              onPerformQualifyingAttack={handlePerformQualifyingAttack}
              onTriggerVerdictPreview={handleTriggerVerdictPreview}
              onTriggerExecutionSkull={handleTriggerExecutionSkull}
              onSetTimeScale={handleSetTimeScale}
              onTogglePause={handleTogglePause}
              onResetSimulation={handleResetSimulation}
            />
          )}

          {activeChapterIndex === 3 && (
            <DiamondSpearChapterHud
              inspectOrbitActive={spearInspectOrbit}
              onToggleInspectOrbit={() => setSpearInspectOrbit((v) => !v)}
              inHandPreview={spearInHandPreview}
              onToggleInHandPreview={() => setSpearInHandPreview((v) => !v)}
              onTriggerLungePreview={handleTriggerLungePreview}
            />
          )}

          {activeChapterIndex === 4 && (
            <DragonEggChapterHud
              visible={activeChapterIndex === 4}
              locatorFrame={eggLocatorFrame}
              onDragYawDelta={handleDragEggYaw}
              onStepYaw={handleDragEggYaw}
              onResetView={handleResetDragonEgg}
            />
          )}
        </div>
      </div>
    </div>
  );
};
