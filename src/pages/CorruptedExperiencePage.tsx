import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useAudio } from '../engine/audio/AudioContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import {
  CORRUPTED_CHAMBERS,
  clamp01,
  computeCorruptedDirectorState,
  updateDampedScroll,
  type ChamberMorphSignal,
  type CorruptedChamberDef,
  type CorruptedDirectorState,
} from '../components/corrupted/corruptedTimelineConfig';
import { CorruptedNavRail } from '../components/corrupted/shared/CorruptedNavRail';
import { CorruptionExhibition } from '../components/corrupted/corruptions/CorruptionExhibition';
import { WattEngineSection } from '../components/corrupted/WattEngineSection';
import { MythicalWeaponsExhibition } from '../components/corrupted/weapons/MythicalWeaponsExhibition';
import { CraftingGridSection } from '../components/corrupted/CraftingGridSection';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';

gsap.registerPlugin(ScrollTrigger);

export const CorruptedExperiencePage: React.FC = () => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { isTransitioning } = useRouteTransition();
  const isTransitioningRef = useRef(isTransitioning);
  isTransitioningRef.current = isTransitioning;
  const { menuOpen, preservedStateRef, updatePreservedState } =
    useCinematicDirector();

  const initialProgress = preservedStateRef.current.corruptedScrollProgress;
  const initialChapter = preservedStateRef.current.corruptedChapterIndex;

  const [discordOpen, setDiscordOpen] = useState(false);
  const [activeChapterIndex, setActiveChapterIndex] = useState(initialChapter);
  const [activeAccentHex, setActiveAccentHex] = useState('#9D4EDD');
  const [director, setDirector] = useState<CorruptedDirectorState>(() =>
    computeCorruptedDirectorState(initialProgress),
  );
  const [visitedMask, setVisitedMask] = useState(
    () => 1 | (1 << initialChapter),
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const targetProgressRef = useRef(initialProgress);
  const dampedProgressRef = useRef(initialProgress);
  const lastChapterRef = useRef(initialChapter);
  const scrollTweenRef = useRef<gsap.core.Tween | null>(null);
  const jumpingLockRef = useRef(false);

  // Refs passed directly to WebGL Rigs for 60fps chamber morphs without re-renders
  const corruptionsMorphRef = useRef<ChamberMorphSignal>({ enter: 1, exit: 0 });
  const wattsMorphRef = useRef<ChamberMorphSignal>({ enter: 0, exit: 0 });
  const arsenalMorphRef = useRef<ChamberMorphSignal>({ enter: 0, exit: 0 });
  const rebirthMorphRef = useRef<ChamberMorphSignal>({ enter: 0, exit: 0 });

  const chamber1LayerRef = useRef<HTMLDivElement>(null);
  const chamber2LayerRef = useRef<HTMLDivElement>(null);
  const chamber3LayerRef = useRef<HTMLDivElement>(null);
  const chamber4LayerRef = useRef<HTMLDivElement>(null);
  const conduitBeamRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  // Sync ScrollTrigger across adaptive master scroll track
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const savedProgress = preservedStateRef.current.corruptedScrollProgress;
    let restoringMount = false;
    if (savedProgress > 0.01) {
      restoringMount = true;
      const rect = track.getBoundingClientRect();
      const docTop = window.scrollY + rect.top;
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      window.scrollTo(0, docTop + savedProgress * scrollable);
      targetProgressRef.current = savedProgress;
      dampedProgressRef.current = savedProgress;
      window.setTimeout(() => {
        restoringMount = false;
      }, 180);
    }

    const st = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        if (
          !jumpingLockRef.current &&
          !restoringMount &&
          !isTransitioningRef.current
        ) {
          const next = clamp01(self.progress);
          targetProgressRef.current = next;
          updatePreservedState({ corruptedScrollProgress: next });
        }
      },
    });

    const onScrollFallback = () => {
      if (
        jumpingLockRef.current ||
        restoringMount ||
        isTransitioningRef.current
      ) {
        return;
      }
      const rect = track.getBoundingClientRect();
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const next = clamp01(-rect.top / scrollable);
      targetProgressRef.current = next;
      updatePreservedState({ corruptedScrollProgress: next });
    };
    const cancelAutoScroll = () => {
      jumpingLockRef.current = false;
      scrollTweenRef.current?.kill();
    };
    window.addEventListener('scroll', onScrollFallback, { passive: true });
    window.addEventListener('resize', onScrollFallback, { passive: true });
    window.addEventListener('wheel', cancelAutoScroll, { passive: true });
    window.addEventListener('touchstart', cancelAutoScroll, { passive: true });

    return () => {
      st.kill();
      scrollTweenRef.current?.kill();
      window.removeEventListener('scroll', onScrollFallback);
      window.removeEventListener('resize', onScrollFallback);
      window.removeEventListener('wheel', cancelAutoScroll);
      window.removeEventListener('touchstart', cancelAutoScroll);
    };
  }, [preservedStateRef, updatePreservedState]);

  // Continuous reversible damped rAF director loop synchronizing DOM & WebGL morph refs
  useEffect(() => {
    let rafId = 0;
    let prevTime = performance.now();

    const applyState = (st: CorruptedDirectorState) => {
      corruptionsMorphRef.current.enter = 1;
      corruptionsMorphRef.current.exit = st.archiveExit;

      wattsMorphRef.current.enter = st.wattEnter;
      wattsMorphRef.current.exit = st.wattExit;

      arsenalMorphRef.current.enter = st.arsenalEnter;
      arsenalMorphRef.current.exit = st.arsenalExit;

      rebirthMorphRef.current.enter = st.rebirthEnter;
      rebirthMorphRef.current.exit = 0;

      if (chamber1LayerRef.current) {
        chamber1LayerRef.current.style.opacity = st.corruptionsWeight.toFixed(3);
        chamber1LayerRef.current.style.transform = `scale(${(1 - st.archiveExit * 0.04).toFixed(4)})`;
        chamber1LayerRef.current.style.visibility =
          st.corruptionsWeight > 0.01 ? 'visible' : 'hidden';
      }
      if (chamber2LayerRef.current) {
        chamber2LayerRef.current.style.opacity = st.wattsWeight.toFixed(3);
        chamber2LayerRef.current.style.transform = `scale(${(0.96 + st.wattEnter * 0.04 - st.wattExit * 0.04).toFixed(4)})`;
        chamber2LayerRef.current.style.visibility =
          st.wattsWeight > 0.01 ? 'visible' : 'hidden';
      }
      if (chamber3LayerRef.current) {
        chamber3LayerRef.current.style.opacity = st.arsenalWeight.toFixed(3);
        chamber3LayerRef.current.style.transform = `scale(${(0.96 + st.arsenalEnter * 0.04 - st.arsenalExit * 0.04).toFixed(4)})`;
        chamber3LayerRef.current.style.visibility =
          st.arsenalWeight > 0.01 ? 'visible' : 'hidden';
      }
      if (chamber4LayerRef.current) {
        chamber4LayerRef.current.style.opacity = st.rebirthWeight.toFixed(3);
        chamber4LayerRef.current.style.transform = `scale(${(0.96 + st.rebirthEnter * 0.04).toFixed(4)})`;
        chamber4LayerRef.current.style.visibility =
          st.rebirthWeight > 0.01 ? 'visible' : 'hidden';
      }

      if (conduitBeamRef.current) {
        conduitBeamRef.current.style.opacity = (st.transitionConduitPulse * 0.72).toFixed(3);
        conduitBeamRef.current.style.transform = `scaleX(${(0.35 + st.transitionConduitPulse * 0.65).toFixed(3)})`;
      }

      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleY(${Math.max(0.03, st.progress).toFixed(4)})`;
      }

      if (lastChapterRef.current !== st.activeChapterIndex) {
        lastChapterRef.current = st.activeChapterIndex;
        setActiveChapterIndex(st.activeChapterIndex);
        updatePreservedState({
          corruptedChapterIndex: st.activeChapterIndex,
          corruptedScrollProgress: st.progress,
        });
        window.requestAnimationFrame(() => {
          window.dispatchEvent(new Event('resize'));
        });
      }

      // Mount chambers on first visit and keep alive paused when offscreen (frameloop='never')
      const nextVisitedBits =
        (st.corruptionsWeight > 0.015 ? 1 : 0) |
        (st.wattsWeight > 0.015 ? 2 : 0) |
        (st.arsenalWeight > 0.015 ? 4 : 0) |
        (st.rebirthWeight > 0.015 ? 8 : 0);
      if (nextVisitedBits !== 0) {
        setVisitedMask((prev) => {
          const combined = prev | nextVisitedBits;
          return combined === prev ? prev : combined;
        });
      }

      // Only push React state across significant visibility thresholds to mount/unpause canvases cleanly
      setDirector((prev) => {
        const prevFlags =
          (prev.corruptionsWeight > 0.015 ? 1 : 0) |
          (prev.wattsWeight > 0.015 ? 2 : 0) |
          (prev.arsenalWeight > 0.015 ? 4 : 0) |
          (prev.rebirthWeight > 0.015 ? 8 : 0) |
          (prev.activeChapterIndex << 4);
        const nextFlags =
          (st.corruptionsWeight > 0.015 ? 1 : 0) |
          (st.wattsWeight > 0.015 ? 2 : 0) |
          (st.arsenalWeight > 0.015 ? 4 : 0) |
          (st.rebirthWeight > 0.015 ? 8 : 0) |
          (st.activeChapterIndex << 4);
        return prevFlags === nextFlags ? prev : st;
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.18, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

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

      applyState(computeCorruptedDirectorState(dampedProgressRef.current));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (!isTransitioningRef.current) {
        updatePreservedState({
          corruptedScrollProgress: dampedProgressRef.current,
          corruptedChapterIndex: lastChapterRef.current,
        });
      }
    };
  }, [capabilities.reducedMotion, updatePreservedState]);

  const jumpToChamber = useCallback(
    (chamber: CorruptedChamberDef) => {
      const track = trackRef.current;
      if (!track) return;
      playSfx('transition');
      const rect = track.getBoundingClientRect();
      const docTop = window.scrollY + rect.top;
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const clampedTarget = clamp01(chamber.targetProgress);
      const targetY = docTop + clampedTarget * scrollable;
      const targetIdx = CORRUPTED_CHAMBERS.findIndex((c) => c.id === chamber.id);
      const isSkipJump = Math.abs(targetIdx - lastChapterRef.current) > 1;

      scrollTweenRef.current?.kill();
      if (capabilities.reducedMotion || isSkipJump) {
        jumpingLockRef.current = true;
        window.scrollTo(0, targetY);
        targetProgressRef.current = clampedTarget;
        dampedProgressRef.current = clampedTarget;
        updatePreservedState({
          corruptedScrollProgress: clampedTarget,
          corruptedChapterIndex: Math.max(0, targetIdx),
        });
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
        duration: 0.34,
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
          updatePreservedState({
            corruptedScrollProgress: clampedTarget,
            corruptedChapterIndex: Math.max(0, targetIdx),
          });
          jumpingLockRef.current = false;
        },
      });
    },
    [capabilities.reducedMotion, playSfx, updatePreservedState],
  );

  const trackHeightClass = capabilities.reducedMotion
    ? 'h-[150vh]'
    : 'h-[280vh] md:h-[320vh]';

  return (
    <div
      ref={trackRef}
      data-concept="corrupted"
      aria-label="Corrupted SMP unified cinematic experience"
      className={`relative w-full bg-[#050507] text-[#F0EDF5] ${trackHeightClass}`}
    >
      <DiscordInviteDialog
        open={discordOpen}
        onClose={() => setDiscordOpen(false)}
      />

      {/* SINGLE PERSISTENT VIEWPORT STAGE */}
      <div className="sticky top-0 h-[100svh] min-h-[620px] w-full overflow-hidden bg-[#050507]">
        {/* Persistent 01..04 Chamber Navigator */}
        <CorruptedNavRail
          activeChapterIndex={activeChapterIndex}
          onSelectChapter={jumpToChamber}
          accentHex={activeAccentHex}
        />

        {/* Right Minimal Vertical Scroll Rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:block absolute right-4 top-1/2 -translate-y-1/2 z-30"
        >
          <div className="h-28 w-[2px] bg-white/12 overflow-hidden">
            <div
              ref={progressFillRef}
              className="h-full w-full bg-[#9D4EDD] origin-top will-change-transform"
              style={{ transform: 'scaleY(0.03)' }}
            />
          </div>
        </div>

        {/* Energy Transfer Conduit Beam Across Chamber Transitions */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-25 flex justify-center"
        >
          <div
            ref={conduitBeamRef}
            className="h-[2px] w-[min(58vw,560px)] bg-gradient-to-r from-transparent via-[#9D4EDD] to-transparent opacity-0 will-change-transform"
          />
        </div>

        {/* CHAMBER 01 — CORRUPTION ARCHIVE */}
        <div
          ref={chamber1LayerRef}
          className={`absolute inset-0 will-change-transform ${
            activeChapterIndex === 0 ? 'z-20 pointer-events-auto' : 'z-10 pointer-events-none'
          }`}
        >
          <CorruptionExhibition
            isActive={director.corruptionsWeight > 0.015 && !menuOpen}
            isInteractive={activeChapterIndex === 0 && !menuOpen}
            morphRef={corruptionsMorphRef}
            onActiveAccentChange={setActiveAccentHex}
            onJumpToWattChapter={() => jumpToChamber(CORRUPTED_CHAMBERS[1])}
          />
        </div>

        {/* CHAMBER 02 — WATT CONTAINMENT REACTOR */}
        <div
          ref={chamber2LayerRef}
          className={`absolute inset-0 will-change-transform ${
            activeChapterIndex === 1 ? 'z-20 pointer-events-auto' : 'z-10 pointer-events-none'
          }`}
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          {(visitedMask & 2) !== 0 && (
            <WattEngineSection
              isActive={director.wattsWeight > 0.015 && !menuOpen}
              isInteractive={activeChapterIndex === 1 && !menuOpen}
              morphRef={wattsMorphRef}
            />
          )}
        </div>

        {/* CHAMBER 03 — MYTHICAL ARSENAL */}
        <div
          ref={chamber3LayerRef}
          className={`absolute inset-0 will-change-transform ${
            activeChapterIndex === 2 ? 'z-20 pointer-events-auto' : 'z-10 pointer-events-none'
          }`}
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          {(visitedMask & 4) !== 0 && (
            <MythicalWeaponsExhibition
              isActive={director.arsenalWeight > 0.015 && !menuOpen}
              isInteractive={activeChapterIndex === 2 && !menuOpen}
              morphRef={arsenalMorphRef}
            />
          )}
        </div>

        {/* CHAMBER 04 — REBIRTH & CRAFTING ALTAR */}
        <div
          ref={chamber4LayerRef}
          className={`absolute inset-0 will-change-transform ${
            activeChapterIndex === 3 ? 'z-20 pointer-events-auto' : 'z-10 pointer-events-none'
          }`}
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          {(visitedMask & 8) !== 0 && (
            <CraftingGridSection
              isActive={director.rebirthWeight > 0.015 && !menuOpen}
              isInteractive={activeChapterIndex === 3 && !menuOpen}
              morphRef={rebirthMorphRef}
              onOpenDiscord={() => setDiscordOpen(true)}
            />
          )}
        </div>
      </div>
    </div>
  );
};
