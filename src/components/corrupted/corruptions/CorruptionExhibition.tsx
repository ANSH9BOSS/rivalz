import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
import { useAudio } from '../../../engine/audio/AudioContext';
import { useCinematicDirector } from '../../../engine/director/CinematicDirectorContext';
import { hapticFeedbackController } from '../../../engine/interaction/HapticFeedbackController';
import { useInteractionDirector } from '../../../engine/interaction/InteractionDirector';
import { bindInteractiveDisplayHeading } from '../../../engine/interaction/InteractiveTypographyController';
import { usePerformance } from '../../../engine/performance/PerformanceContext';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';
import { ArchiveRuler } from './ArchiveRuler';
import {
  ARCHIVE_CORRUPTIONS,
  ARCHIVE_COUNT,
  shortestLoopDelta,
  type CorruptionArchiveItem,
  type ScreenBoundingRect,
} from './corruptionArchiveMath';
import {
  CorruptionArchiveCanvas,
  createInitialArchiveEngineState,
  type ArchiveEngineState,
} from './CorruptionArchiveCanvas';
import {
  CorruptionDetailOverlay,
  type DetailTransitionPhase,
} from './CorruptionDetailOverlay';
import { MaskedSlideText } from './MaskedSlideText';

const DETAIL_REVEAL_DELAY_MS = 520;
const DETAIL_OPEN_DURATION_MS = 1050;
const DETAIL_CLOSE_DURATION_MS = 850;

function resolveInitialCorruptionIndex(): number {
  if (typeof window === 'undefined') return 2; // Default: Ender
  try {
    const param = new URLSearchParams(window.location.search).get('corruption');
    if (param) {
      const idx = ARCHIVE_CORRUPTIONS.findIndex((c) => c.id === param);
      if (idx >= 0) return idx;
    }
  } catch {
    // ignore URL parse issues
  }
  return 2;
}

export interface CorruptionChamberProps {
  isActive?: boolean;
  isInteractive?: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
  onJumpToWattChapter?: () => void;
  onActiveAccentChange?: (hex: string) => void;
}

export const CorruptionExhibition: React.FC<CorruptionChamberProps> = ({
  isActive = true,
  isInteractive = true,
  morphRef,
  onJumpToWattChapter,
  onActiveAccentChange,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { setAccentOverride, setTransientInteraction, clearTransientIfSource, emitClickFeedback } =
    useInteractionDirector();

  const [activeIndex, setActiveIndex] = useState<number>(() => {
    const urlIdx = resolveInitialCorruptionIndex();
    try {
      if (new URLSearchParams(window.location.search).has('corruption')) {
        return urlIdx;
      }
    } catch {
      // ignore
    }
    return preservedStateRef.current.selectedCorruptionIndex;
  });
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [wheelEngaged, setWheelEngaged] = useState(false);

  // Shared-element detail transition state
  const [detailItem, setDetailItem] = useState<CorruptionArchiveItem | null>(null);
  const [detailOriginRect, setDetailOriginRect] =
    useState<ScreenBoundingRect | null>(null);
  const [detailPhase, setDetailPhase] =
    useState<DetailTransitionPhase>('closed');
  const [detailReveal, setDetailReveal] = useState(false);
  const [uiRetracted, setUiRetracted] = useState(false);

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const diamondRef = useRef<HTMLDivElement>(null);
  const bgTextRef = useRef<HTMLDivElement>(null);
  const titleHeadingRef = useRef<HTMLHeadingElement>(null);

  const engineRef = useRef<ArchiveEngineState>(
    createInitialArchiveEngineState(activeIndex),
  );

  const dragMetaRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    lastX: number;
    lastTime: number;
    totalMovePx: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    totalMovePx: 0,
  });

  const detailTimersRef = useRef<number[]>([]);
  const pushedHistoryRef = useRef(false);

  const clearDetailTimers = useCallback(() => {
    detailTimersRef.current.forEach((id) => window.clearTimeout(id));
    detailTimersRef.current = [];
  }, []);

  const active = ARCHIVE_CORRUPTIONS[activeIndex] ?? ARCHIVE_CORRUPTIONS[0];

  useEffect(() => {
    onActiveAccentChange?.(active.accentHex);
    updatePreservedState({ selectedCorruptionIndex: activeIndex });
    if (isInteractive) {
      setAccentOverride(active.accentHex);
    }
  }, [active.accentHex, activeIndex, isInteractive, onActiveAccentChange, setAccentOverride, updatePreservedState]);

  useEffect(() => {
    const el = titleHeadingRef.current;
    if (!el || capabilities.isTouchDevice || capabilities.reducedMotion) return;
    return bindInteractiveDisplayHeading(el, {
      maxTrackingShiftPx: 1.4,
      maxDisplacementPx: 2.5,
      maxScaleBoost: 0.018,
    });
  }, [active.id, capabilities.isTouchDevice, capabilities.reducedMotion]);

  useEffect(() => {
    return () => {
      clearDetailTimers();
      clearTransientIfSource('corrupted-slot');
      clearTransientIfSource('corrupted-drag');
    };
  }, [clearDetailTimers, clearTransientIfSource]);

  const handleActiveIndexChange = useCallback(
    (nextIdx: number, dir: 1 | -1) => {
      setNavDirection(dir);
      setActiveIndex(nextIdx);
    },
    [],
  );

  // Navigate to a specific Corruption via shortest modular loop path
  const navigateToIndex = useCallback(
    (targetIdx: number) => {
      const eng = engineRef.current;
      if (eng.locked || detailPhase !== 'closed') return;
      const wrappedTarget =
        ((targetIdx % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
      const delta = shortestLoopDelta(eng.s, wrappedTarget);
      if (Math.abs(delta) < 0.01) {
        eng.T = Math.round(eng.s);
        return;
      }
      const item = ARCHIVE_CORRUPTIONS[wrappedTarget];
      const dir: 1 | -1 = delta >= 0 ? 1 : -1;
      eng.lastDirection = dir;
      eng.settledIndex = wrappedTarget;
      setNavDirection(dir);
      setActiveIndex(wrappedTarget);
      eng.T = Math.round(eng.s + delta);
      eng.burst = 0.75;
      playSfx('transition');
      emitClickFeedback({
        kind: 'corruption-select',
        accentHex: item?.accentHex ?? active.accentHex,
      });
      hapticFeedbackController.triggerHaptic('select');
    },
    [active.accentHex, detailPhase, emitClickFeedback, playSfx],
  );

  const stepCarousel = useCallback(
    (stepDelta: number) => {
      const eng = engineRef.current;
      if (eng.locked || detailPhase !== 'closed') return;
      const dir: 1 | -1 = stepDelta >= 0 ? 1 : -1;
      const nextTargetSlot = Math.round(eng.T) + stepDelta;
      const wrappedTarget =
        ((nextTargetSlot % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
      const item = ARCHIVE_CORRUPTIONS[wrappedTarget];
      eng.lastDirection = dir;
      eng.settledIndex = wrappedTarget;
      setNavDirection(dir);
      setActiveIndex(wrappedTarget);
      eng.T = nextTargetSlot;
      eng.burst = 0.75;
      playSfx('transition');
      emitClickFeedback({
        kind: 'corruption-select',
        accentHex: item?.accentHex ?? active.accentHex,
      });
      hapticFeedbackController.triggerHaptic('select');
    },
    [active.accentHex, detailPhase, emitClickFeedback, playSfx],
  );

  const openDetailForIndex = useCallback(
    (itemIndex: number) => {
      const eng = engineRef.current;
      if (detailPhase !== 'closed' || eng.locked) return;

      const targetItem =
        ARCHIVE_CORRUPTIONS[
          ((itemIndex % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT
        ];
      if (!targetItem) return;

      clearDetailTimers();

      const delta = shortestLoopDelta(eng.s, targetItem.index);
      const settledPos = Math.round(eng.s + delta);
      eng.s = settledPos;
      eng.T = settledPos;
      eng.locked = true;
      eng.hoveredVirtualIndex = null;
      setActiveIndex(targetItem.index);

      let rect = eng.captureCenterRect?.() ?? null;
      if (!rect && stageContainerRef.current) {
        const sr = stageContainerRef.current.getBoundingClientRect();
        const boxSize = Math.min(sr.width * 0.34, sr.height * 0.56);
        rect = {
          left: sr.left + (sr.width - boxSize) * 0.5,
          top: sr.top + (sr.height - boxSize) * 0.5,
          width: boxSize,
          height: boxSize,
        };
      }

      setDetailOriginRect(rect);
      setDetailItem(targetItem);
      setDetailReveal(false);
      setUiRetracted(true);
      setDetailPhase('opening');
      clearTransientIfSource('corrupted-slot');
      clearTransientIfSource('corrupted-drag');
      emitClickFeedback({
        kind: 'corruption-select',
        accentHex: targetItem.accentHex,
      });
      hapticFeedbackController.triggerHaptic('fracture');
      playSfx('shutter-open');

      try {
        window.history.pushState(
          { rivalzCorruptionDetail: targetItem.id },
          '',
        );
        pushedHistoryRef.current = true;
      } catch {
        pushedHistoryRef.current = false;
      }

      if (capabilities.reducedMotion) {
        setDetailReveal(true);
        setDetailPhase('open');
        return;
      }

      const tReveal = window.setTimeout(() => {
        setDetailReveal(true);
      }, DETAIL_REVEAL_DELAY_MS);

      const tOpen = window.setTimeout(() => {
        setDetailPhase('open');
      }, DETAIL_OPEN_DURATION_MS);

      detailTimersRef.current = [tReveal, tOpen];
    },
    [
      capabilities.reducedMotion,
      clearDetailTimers,
      clearTransientIfSource,
      detailPhase,
      emitClickFeedback,
      playSfx,
    ],
  );

  const closeDetail = useCallback(
    (fromPopState = false) => {
      if (detailPhase === 'closed' || detailPhase === 'closing') return;

      clearDetailTimers();
      setDetailReveal(false);
      setDetailPhase('closing');
      playSfx('shutter-close');

      const eng = engineRef.current;
      const freshRect = eng.captureCenterRect?.();
      if (freshRect) {
        setDetailOriginRect(freshRect);
      }

      if (!fromPopState && pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        try {
          if (window.history.state?.rivalzCorruptionDetail) {
            window.history.back();
          }
        } catch {
          // ignore
        }
      } else {
        pushedHistoryRef.current = false;
      }

      if (capabilities.reducedMotion) {
        setUiRetracted(false);
        setDetailPhase('closed');
        setDetailItem(null);
        eng.locked = false;
        return;
      }

      const tRestoreUi = window.setTimeout(() => {
        setUiRetracted(false);
      }, Math.round(DETAIL_CLOSE_DURATION_MS * 0.55));

      const tFinish = window.setTimeout(() => {
        setDetailPhase('closed');
        setDetailItem(null);
        eng.locked = false;
      }, DETAIL_CLOSE_DURATION_MS);

      detailTimersRef.current = [tRestoreUi, tFinish];
    },
    [capabilities.reducedMotion, clearDetailTimers, detailPhase, playSfx],
  );

  useEffect(() => {
    const onPopState = () => {
      if (detailPhase === 'open' || detailPhase === 'opening') {
        closeDetail(true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [detailPhase, closeDetail]);

  const handleExploreWattSystem = useCallback(
    (corruption: CorruptionArchiveItem) => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('corruption', corruption.id);
        window.history.replaceState(window.history.state, '', url.toString());
      } catch {
        // ignore
      }
      closeDetail(false);
      window.setTimeout(() => {
        onJumpToWattChapter?.();
      }, capabilities.reducedMotion ? 20 : 380);
    },
    [capabilities.reducedMotion, closeDetail, onJumpToWattChapter],
  );

  const handleHoverSlotChange = useCallback(
    (slot: { virtualIndex: number; itemIndex: number; isCenter: boolean } | null) => {
      if (dragMetaRef.current.active || detailPhase !== 'closed') return;
      if (!slot) {
        clearTransientIfSource('corrupted-slot');
        return;
      }
      const item = ARCHIVE_CORRUPTIONS[slot.itemIndex];
      setTransientInteraction({
        mode: 'corruption-selection',
        accentHex: item?.accentHex ?? active.accentHex,
        label: slot.isCenter ? 'Inspect' : item?.name ?? null,
        source: 'corrupted-slot',
      });
    },
    [active.accentHex, clearTransientIfSource, detailPhase, setTransientInteraction],
  );

  const handleSlotClick = useCallback(
    (slot: {
      virtualIndex: number;
      itemIndex: number;
      r: number;
      isSettledCenter: boolean;
    }) => {
      if (detailPhase !== 'closed') return;
      if (slot.isSettledCenter) {
        openDetailForIndex(slot.itemIndex);
      } else {
        const eng = engineRef.current;
        const item = ARCHIVE_CORRUPTIONS[slot.itemIndex];
        const dir: 1 | -1 = slot.r >= 0 ? 1 : -1;
        eng.lastDirection = dir;
        eng.settledIndex = slot.itemIndex;
        setNavDirection(dir);
        setActiveIndex(slot.itemIndex);
        eng.T = Math.round(eng.s + slot.r);
        eng.burst = 0.75;
        playSfx('transition');
        emitClickFeedback({
          kind: 'corruption-select',
          accentHex: item?.accentHex ?? active.accentHex,
        });
        hapticFeedbackController.triggerHaptic('select');
      }
    },
    [active.accentHex, detailPhase, emitClickFeedback, openDetailForIndex, playSfx],
  );

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isInteractive || detailPhase !== 'closed' || engineRef.current.locked) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    setWheelEngaged(true);
    const meta = dragMetaRef.current;
    meta.active = true;
    meta.pointerId = e.pointerId;
    meta.startX = e.clientX;
    meta.lastX = e.clientX;
    meta.lastTime = performance.now();
    meta.totalMovePx = 0;

    engineRef.current.dragging = true;
    engineRef.current.dragVelocity = 0;
    setTransientInteraction({
      mode: 'horizontal-dragging',
      accentHex: active.accentHex,
      label: 'Drag',
      source: 'corrupted-drag',
    });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta.active) return;

    const now = performance.now();
    const dx = e.clientX - meta.lastX;
    const dtMs = Math.max(1, now - meta.lastTime);
    meta.totalMovePx += Math.abs(dx);
    meta.lastX = e.clientX;
    meta.lastTime = now;

    const stageWidth = stageContainerRef.current?.clientWidth || 1000;
    const pxPerSlot = capabilities.isMobileViewport
      ? Math.max(130, stageWidth * 0.34)
      : Math.max(175, stageWidth * 0.165);

    const deltaSlots = -dx / pxPerSlot;
    engineRef.current.T += deltaSlots;
    const instVel = (deltaSlots / dtMs) * 1000;
    engineRef.current.dragVelocity =
      engineRef.current.dragVelocity * 0.6 + instVel * 0.4;
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta.active) return;
    meta.active = false;

    if (meta.pointerId !== null) {
      try {
        e.currentTarget.releasePointerCapture(meta.pointerId);
      } catch {
        // ignore
      }
      meta.pointerId = null;
    }

    const eng = engineRef.current;
    eng.dragging = false;
    clearTransientIfSource('corrupted-drag');

    if (meta.totalMovePx < 7) {
      eng.T = Math.round(eng.T);
      const canvasEl = stageContainerRef.current?.querySelector('canvas');
      canvasEl?.dispatchEvent(
        new CustomEvent('archive-tap', {
          detail: { clientX: e.clientX, clientY: e.clientY },
        }),
      );
      return;
    }

    const throwSlots = Math.max(-2.4, Math.min(2.4, eng.dragVelocity * 0.19));
    eng.T = Math.round(eng.T + throwSlots);
    eng.dragVelocity = 0;
    playSfx('transition');
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isInteractive || detailPhase !== 'closed' || engineRef.current.locked) return;

    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    const isHorizontalGesture = absX > absY && absX > 4;
    const isShiftScroll = e.shiftKey && absY > 2;

    if (!isHorizontalGesture && !isShiftScroll) return;

    e.preventDefault();
    const rawDelta = isHorizontalGesture ? e.deltaX : e.deltaY;
    const step = rawDelta > 0 ? 1 : -1;
    stepCarousel(step);
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive || detailPhase !== 'closed' || engineRef.current.locked) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepCarousel(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepCarousel(-1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDetailForIndex(activeIndex);
    }
  };

  return (
    <div
      id="chamber-corruptions"
      aria-label="Chapter 01: Corrupted Artifacts Curved Spatial Archive"
      className="relative h-full w-full overflow-hidden bg-[#050507]"
    >
      {/* Full-Viewport 3D Curved Artifact Stage */}
      <div
        ref={stageContainerRef}
        tabIndex={isInteractive ? 0 : -1}
        role="region"
        aria-roledescription="carousel"
        aria-label="Corrupted Artifacts Curved Carousel"
        onKeyDown={handleStageKeyDown}
        onFocus={() => setWheelEngaged(true)}
        onBlur={() => setWheelEngaged(false)}
        onPointerLeave={() => {
          setWheelEngaged(false);
          clearTransientIfSource('corrupted-slot');
        }}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onWheel={handleStageWheel}
        className="relative h-full w-full overflow-hidden select-none touch-pan-y focus-visible:outline-none"
      >
        <div
          ref={bgTextRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-0"
        />

        <CorruptionArchiveCanvas
          engineRef={engineRef}
          diamondRef={diamondRef}
          bgTextRef={bgTextRef}
          activeIndex={activeIndex}
          isVisible={isActive}
          detailActive={detailPhase === 'open'}
          isMobile={capabilities.isMobileViewport}
          isSoftwareGl={capabilities.isSoftwareGl}
          reducedMotion={capabilities.reducedMotion}
          morphRef={morphRef}
          onActiveIndexChange={handleActiveIndexChange}
          onHoverSlotChange={handleHoverSlotChange}
          onSlotClick={handleSlotClick}
        />

        <div
          aria-hidden="true"
          className="rivalz-grain pointer-events-none absolute inset-0 z-10 opacity-35"
        />
      </div>

      {/* IN-STAGE TOP HUD: Active Artifact Title & Navigation Controls */}
      <div
        className={`pointer-events-none absolute top-[98px] lg:top-[82px] inset-x-0 z-20 px-4 sm:px-8 lg:px-14 transition-all duration-300 ${
          uiRetracted ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="mx-auto max-w-[1380px] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#8D8996]">
              Chapter 01 · Corrupted Archive ({String(activeIndex + 1).padStart(2, '0')} / 09)
            </p>
            <MaskedSlideText
              textKey={`ch1-title-${active.id}`}
              direction={navDirection}
              reducedMotion={capabilities.reducedMotion}
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 mt-0.5">
                <h1
                  ref={titleHeadingRef}
                  data-interactive-typo="true"
                  className="font-tight text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.025em] text-[#F1EEF5] will-change-transform"
                >
                  {active.name}
                </h1>
                <span
                  className="font-mono-tech text-[11px] uppercase tracking-[0.16em]"
                  style={{ color: active.accentHex }}
                >
                  {active.epithet}
                </span>
              </div>
            </MaskedSlideText>
          </div>

          <div
            className={`flex items-center gap-2 shrink-0 ${
              isInteractive && !uiRetracted ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={() => stepCarousel(-1)}
              aria-label="Previous Corruption"
              data-cursor="corruption-selection"
              data-cursor-accent={active.accentHex}
              className="flex h-8 w-8 items-center justify-center border border-white/[0.14] bg-[#0B0910]/90 text-[#A8A3B3] hover:text-[#F1EEF5] hover:border-white/[0.32] transition-colors rivalz-focus"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => stepCarousel(1)}
              aria-label="Next Corruption"
              data-cursor="corruption-selection"
              data-cursor-accent={active.accentHex}
              className="flex h-8 w-8 items-center justify-center border border-white/[0.14] bg-[#0B0910]/90 text-[#A8A3B3] hover:text-[#F1EEF5] hover:border-white/[0.32] transition-colors rivalz-focus"
            >
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              onClick={() => openDetailForIndex(activeIndex)}
              data-cursor="corruption-selection"
              data-cursor-accent={active.accentHex}
              data-cursor-label="Inspect"
              className="hidden sm:inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#F1EEF5] bg-[#0B0910]/90 hover:bg-[#14101D] transition-colors rivalz-focus"
              style={{ borderColor: `${active.accentHex}75` }}
            >
              <span>Inspect</span>
              <ArrowUpRight size={13} style={{ color: active.accentHex }} />
            </button>
          </div>
        </div>
      </div>

      {/* IN-STAGE LEFT PERIMETER: Active Ability + Cooldown + Duration + Watt Requirement */}
      <div
        className={`pointer-events-none hidden lg:block absolute left-40 xl:left-44 top-1/2 -translate-y-1/2 z-20 w-[250px] transition-opacity duration-300 ${
          uiRetracted ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="border-l-2 pl-4 space-y-3" style={{ borderColor: active.accentHex }}>
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8D8996]">
              Active Command
            </p>
            <MaskedSlideText
              textKey={`ch1-active-${active.id}`}
              direction={navDirection}
              reducedMotion={capabilities.reducedMotion}
            >
              <p className="mt-0.5 font-mono-tech text-sm font-semibold text-[#F1EEF5]">
                {active.verifiedMechanics.activationCommand}
              </p>
              <p className="mt-1 font-mono-tech text-xs text-[#C7C2D1] tabular-nums">
                Cooldown {active.verifiedMechanics.cooldown}
                {active.verifiedMechanics.duration
                  ? ` · ${active.verifiedMechanics.duration}`
                  : ''}
              </p>
              {active.verifiedMechanics.configuredParams[0] && (
                <p className="mt-1 text-xs text-[#A8A3B3]">
                  {active.verifiedMechanics.configuredParams[0]}
                </p>
              )}
            </MaskedSlideText>
          </div>

          <div className="pt-2 border-t border-white/[0.1]">
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8D8996]">
              Watt Requirements
            </p>
            <p className="mt-1 font-mono-tech text-xs text-[#E2DFEB] tabular-nums">
              Active Unlock: +2 Watts
            </p>
            <p className="font-mono-tech text-[11px] text-[#8D8996] tabular-nums">
              Start: -1 Watt · Passive: -2 Watts+
            </p>
          </div>
        </div>
      </div>

      {/* IN-STAGE RIGHT PERIMETER: Passive Trait & Negative Effects */}
      <div
        className={`pointer-events-none hidden lg:block absolute right-10 xl:right-14 top-1/2 -translate-y-1/2 z-20 w-[275px] transition-opacity duration-300 ${
          uiRetracted ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="border-r-2 border-white/15 pr-4 text-right space-y-3">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8D8996]">
              Passive Trait
            </p>
            <MaskedSlideText
              textKey={`ch1-passive-${active.id}`}
              direction={navDirection}
              reducedMotion={capabilities.reducedMotion}
            >
              <p className="mt-1 text-xs leading-relaxed text-[#D0CBD9]">
                {active.verifiedMechanics.passiveNote}
              </p>
            </MaskedSlideText>
          </div>

          <div className="pt-2 border-t border-white/[0.1]">
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8D8996]">
              Negative Effects
            </p>
            <MaskedSlideText
              textKey={`ch1-neg-${active.id}`}
              direction={navDirection}
              reducedMotion={capabilities.reducedMotion}
            >
              <p className="mt-1 text-xs leading-relaxed text-[#A8A3B3]">
                {active.verifiedMechanics.negativesNote}
              </p>
            </MaskedSlideText>
          </div>
        </div>
      </div>

      {/* IN-STAGE BOTTOM HUD: Compact Mobile Readout + 9-Position Archive Ruler */}
      <div
        className={`absolute bottom-4 sm:bottom-5 inset-x-0 z-20 px-4 sm:px-8 lg:px-14 transition-all duration-300 ${
          uiRetracted ? 'opacity-0 translate-y-2 pointer-events-none' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="mx-auto max-w-[1380px] space-y-2">
          {/* Compact mobile verified readout */}
          <div className="lg:hidden grid grid-cols-2 gap-2.5 border-t border-white/[0.1] pt-2 text-[11px]">
            <div>
              <span className="font-mono-tech uppercase text-[#8D8996]">
                {active.verifiedMechanics.activationCommand} (+2W)
              </span>
              <p className="font-mono-tech text-[#F1EEF5] tabular-nums">
                CD {active.verifiedMechanics.cooldown}
                {active.verifiedMechanics.duration
                  ? ` · ${active.verifiedMechanics.duration}`
                  : ''}
              </p>
            </div>
            <div className="text-right">
              <span className="font-mono-tech uppercase text-[#8D8996]">
                Negatives
              </span>
              <p className="font-mono-tech text-[#D0CBD9]">
                -3/-2 (2) · -1 (1) · 0+ (0)
              </p>
            </div>
          </div>

          <div className={isInteractive ? 'pointer-events-auto' : 'pointer-events-none'}>
            <ArchiveRuler
              corruptions={ARCHIVE_CORRUPTIONS}
              activeIndex={activeIndex}
              disabled={uiRetracted || !isInteractive}
              diamondRef={diamondRef}
              onSelect={navigateToIndex}
            />
          </div>
        </div>
      </div>

      {/* Shared-Element Cinematic Detail Experience */}
      <CorruptionDetailOverlay
        corruption={detailItem}
        originRect={detailOriginRect}
        phase={detailPhase}
        revealActive={detailReveal}
        isMobile={capabilities.isMobileViewport}
        isSoftwareGl={capabilities.isSoftwareGl}
        reducedMotion={capabilities.reducedMotion}
        onClose={() => closeDetail(false)}
        onExploreWattSystem={handleExploreWattSystem}
      />
    </div>
  );
};
