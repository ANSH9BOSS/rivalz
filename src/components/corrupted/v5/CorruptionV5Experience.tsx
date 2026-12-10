import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Eye, RotateCw } from 'lucide-react';
import {
  CORRUPTION_ENTRIES,
  stepWattDeath,
  stepWattKill,
  type WattLevel,
} from '../../../data/corruptionRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';
import { useCinematicDirector } from '../../../engine/director/CinematicDirectorContext';
import { useInteractionDirector } from '../../../engine/interaction/InteractionDirector';
import { usePerformance } from '../../../engine/performance/PerformanceContext';
import type { InteractiveHitRole } from '../../../engine/corruptions/ReactiveEnvironmentController';
import { getCorruptionAbilitySummaryForWatt } from '../../../engine/corruptions/WattTransformationEngine';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';
import { CorruptionSelector } from './CorruptionSelector';
import { CorruptionV5Canvas } from './CorruptionV5Canvas';
import { IntegratedWattController } from './IntegratedWattController';

interface CorruptionV5ExperienceProps {
  isActive?: boolean;
  isInteractive?: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
  onActiveAccentChange?: (hex: string) => void;
  onJumpToArsenal?: () => void;
}

function resolveInitialCorruptionIndex(fallbackIndex: number): number {
  if (typeof window !== 'undefined') {
    try {
      const param = new URLSearchParams(window.location.search).get('corruption');
      if (param) {
        const idx = CORRUPTION_ENTRIES.findIndex((c) => c.id === param);
        if (idx >= 0) return idx;
      }
    } catch {
      // Ignore invalid query string
    }
  }
  return (
    ((fallbackIndex % CORRUPTION_ENTRIES.length) + CORRUPTION_ENTRIES.length) %
    CORRUPTION_ENTRIES.length
  );
}

export const CorruptionV5Experience: React.FC<CorruptionV5ExperienceProps> = ({
  isActive = true,
  isInteractive = true,
  morphRef,
  onActiveAccentChange,
  onJumpToArsenal,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { setAccentOverride } = useInteractionDirector();

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    resolveInitialCorruptionIndex(preservedStateRef.current.selectedCorruptionIndex),
  );
  const [wattLevel, setWattLevel] = useState<WattLevel>(
    () => preservedStateRef.current.wattLevel,
  );
  const [wattEvent, setWattEvent] = useState<{
    seq: number;
    kind: 'kill' | 'death' | 'reset' | 'select';
  }>({ seq: 0, kind: 'select' });

  const [inspectMode, setInspectMode] = useState(false);
  const [hoveredRole, setHoveredRole] = useState<InteractiveHitRole>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const touchSwipeRef = useRef<{ x: number; y: number } | null>(null);

  const activeEntry = CORRUPTION_ENTRIES[activeIndex] ?? CORRUPTION_ENTRIES[0];
  const abilityStatus = getCorruptionAbilitySummaryForWatt(activeEntry, wattLevel);

  useEffect(() => {
    onActiveAccentChange?.(activeEntry.decorativeVisual.accentHex);
    updatePreservedState({
      selectedCorruptionIndex: activeIndex,
      wattLevel,
    });
    if (isInteractive) {
      setAccentOverride(activeEntry.decorativeVisual.accentHex);
    }
  }, [
    activeEntry.decorativeVisual.accentHex,
    activeIndex,
    isInteractive,
    onActiveAccentChange,
    setAccentOverride,
    updatePreservedState,
    wattLevel,
  ]);

  const selectIndex = useCallback(
    (next: number) => {
      const wrapped =
        ((next % CORRUPTION_ENTRIES.length) + CORRUPTION_ENTRIES.length) %
        CORRUPTION_ENTRIES.length;
      if (wrapped === activeIndex) return;
      setInspectMode(false);
      setActiveIndex(wrapped);
      playSfx('transition');
    },
    [activeIndex, playSfx],
  );

  const stepCorruption = useCallback(
    (delta: -1 | 1) => {
      selectIndex(activeIndex + delta);
    },
    [activeIndex, selectIndex],
  );

  const handleSelectWatt = useCallback((next: WattLevel) => {
    setWattLevel(next);
    setWattEvent((prev) => ({ seq: prev.seq + 1, kind: 'select' }));
  }, []);

  const handleSimulateKill = useCallback(() => {
    setWattLevel((prev) => stepWattKill(prev));
    setWattEvent((prev) => ({ seq: prev.seq + 1, kind: 'kill' }));
  }, []);

  const handleSimulateDeath = useCallback(() => {
    setWattLevel((prev) => stepWattDeath(prev));
    setWattEvent((prev) => ({ seq: prev.seq + 1, kind: 'death' }));
  }, []);

  const handleResetWatt = useCallback(() => {
    setWattLevel(-1);
    setWattEvent((prev) => ({ seq: prev.seq + 1, kind: 'reset' }));
  }, []);

  const handleJumpUnlock = useCallback(() => {
    setWattLevel(2);
    setWattEvent((prev) => ({ seq: prev.seq + 1, kind: 'kill' }));
  }, []);

  useEffect(() => {
    if (!isInteractive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepCorruption(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepCorruption(1);
      } else if (e.key === 'Escape' && inspectMode) {
        setInspectMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectMode, isInteractive, stepCorruption]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (inspectMode || e.touches.length !== 1) return;
    touchSwipeRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (inspectMode || !touchSwipeRef.current || e.changedTouches.length === 0) {
      touchSwipeRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchSwipeRef.current.x;
    const dy = e.changedTouches[0].clientY - touchSwipeRef.current.y;
    touchSwipeRef.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepCorruption(dx < 0 ? 1 : -1);
    }
  };

  const isMobile = capabilities.isMobileViewport;
  const cursorClass =
    hoveredRole === 'watt-reactor' || hoveredRole === 'corruption-model' || hoveredRole === 'env-prop'
      ? 'cursor-pointer'
      : inspectMode
        ? 'cursor-grab active:cursor-grabbing'
        : '';

  return (
    <section
      ref={stageRef}
      aria-label={`${activeEntry.name} Corruption & Watt integrated stage`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full h-full overflow-hidden bg-[#000000] text-[#F5F2F8] ${cursorClass}`}
    >
      {/* Directional accent glow centered behind the 56% open sculpture stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at 52% 48%, ${activeEntry.decorativeVisual.accentHex}1A 0%, transparent 52%)`,
        }}
      />

      {/* Full-viewport WebGL Stage */}
      <div className="absolute inset-0 z-0">
        <CorruptionV5Canvas
          activeIndex={activeIndex}
          wattLevel={wattLevel}
          wattEventSeq={wattEvent}
          isActive={isActive}
          inspectMode={inspectMode}
          isMobile={isMobile}
          isSoftwareGl={capabilities.isSoftwareGl}
          reducedMotion={capabilities.reducedMotion}
          morphRef={morphRef}
          onClickCorruption={() => {
            playSfx('click');
            setInspectMode((prev) => !prev);
          }}
          onClickWattReactor={() => {
            playSfx('click');
            if (wattLevel < 5) {
              handleSimulateKill();
            } else {
              handleResetWatt();
            }
          }}
          onHoverRoleChange={setHoveredRole}
        />
      </div>

      {/* DESKTOP 24% / 56% / 20% APPROVED REFERENCE COMPOSITION */}
      <div className="hidden lg:block pointer-events-none absolute inset-0 z-10">
        {/* LEFT (~24% viewport): Large Name, CORRUPTION label, Short Accent Underline, Verified Ability Spec */}
        <div className="pointer-events-auto absolute left-14 xl:left-20 top-1/2 -translate-y-1/2 w-[21vw] min-w-[230px] max-w-[330px]">
          <div
            className="font-mono-tech text-[10px] uppercase tracking-[0.24em]"
            style={{ color: activeEntry.decorativeVisual.accentHex }}
          >
            Corruption
          </div>

          <h1 className="mt-1 font-display text-4xl xl:text-6xl font-bold tracking-tight text-white leading-[0.95]">
            {activeEntry.name}
          </h1>

          {/* Short accent-colored horizontal underline matching approved reference */}
          <div
            aria-hidden="true"
            className="mt-3 h-[3px] w-11 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: activeEntry.decorativeVisual.accentHex,
              boxShadow: `0 0 12px ${activeEntry.decorativeVisual.accentHex}88`,
            }}
          />

          {/* Compact Verified Ability Readout synced with active Watt */}
          <dl className="mt-5 space-y-2.5 text-xs">
            <div>
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
                Active · {activeEntry.verifiedMechanics.activationCommand}
              </dt>
              <dd className="mt-0.5 text-[#F0EDF5] flex items-center justify-between gap-2">
                <span>
                  {abilityStatus.spec.activeUnlocked ? 'Unlocked' : 'Locked (< +2 Watts)'}
                </span>
                <span className="font-mono-tech text-[11px] text-[#B8B3C4]">
                  {activeEntry.verifiedMechanics.cooldown} CD
                </span>
              </dd>
              {activeEntry.verifiedMechanics.configuredParams.length > 0 && (
                <dd className="mt-0.5 text-[11px] text-[#9C97AA]">
                  {activeEntry.verifiedMechanics.configuredParams.join(' · ')}
                </dd>
              )}
            </div>

            <div>
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
                Passive
              </dt>
              <dd className="mt-0.5 text-[#D2CEDD]">{abilityStatus.passiveStatus}</dd>
            </div>

            <div>
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
                Watt Negatives
              </dt>
              <dd className="mt-0.5 text-[#D2CEDD]">{abilityStatus.negativesStatus}</dd>
            </div>
          </dl>

          {/* Minimal Actions */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setInspectMode((prev) => !prev);
              }}
              className="inline-flex items-center gap-2 py-2 px-3 rounded border text-xs font-medium transition-colors whitespace-nowrap rivalz-focus"
              style={{
                borderColor: inspectMode
                  ? activeEntry.decorativeVisual.accentHex
                  : 'rgba(255,255,255,0.16)',
                backgroundColor: inspectMode
                  ? `${activeEntry.decorativeVisual.accentHex}24`
                  : 'rgba(5,5,7,0.72)',
                color: '#F5F2F8',
              }}
            >
              {inspectMode ? (
                <>
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Exit Inspect</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Inspect</span>
                </>
              )}
            </button>

            {onJumpToArsenal && (
              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  onJumpToArsenal();
                }}
                className="inline-flex items-center gap-1 py-2 px-2.5 rounded border border-white/[0.1] bg-[#050507]/72 hover:border-white/25 text-xs text-[#B8B3C4] hover:text-white transition-colors whitespace-nowrap rivalz-focus"
              >
                <span>Arsenal</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* RIGHT (~20% viewport): Segmented Watt Indicator & Controls docked cleanly beneath 3D Watt Reactor */}
        <div className="absolute right-8 xl:right-12 top-[67%] -translate-y-1/2 w-[18.5vw] min-w-[230px] max-w-[286px]">
          <IntegratedWattController
            wattLevel={wattLevel}
            accentHex={activeEntry.decorativeVisual.accentHex}
            onSelectWatt={handleSelectWatt}
            onSimulateKill={handleSimulateKill}
            onSimulateDeath={handleSimulateDeath}
            onReset={handleResetWatt}
            onJumpUnlock={handleJumpUnlock}
          />
        </div>
      </div>

      {/* MOBILE DEDICATED COMPOSITION — Supports Portrait & Compact Landscape cleanly */}
      <div className="lg:hidden pointer-events-none absolute inset-0 z-10 flex flex-col justify-between pt-[94px] max-[520px]:landscape:pt-[90px] pb-3 max-[520px]:landscape:pb-2 px-3 sm:px-5">
        {/* Top Row: Left Name + Accent Underline + Inspect Toggle */}
        <div className="pointer-events-auto flex items-start justify-between gap-2">
          <div>
            <div
              className="font-mono-tech text-[10px] uppercase tracking-[0.2em]"
              style={{ color: activeEntry.decorativeVisual.accentHex }}
            >
              Corruption
            </div>
            <h1 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white leading-none">
              {activeEntry.name}
            </h1>
            <div
              aria-hidden="true"
              className="mt-1.5 h-[2px] w-8 rounded-full"
              style={{ backgroundColor: activeEntry.decorativeVisual.accentHex }}
            />
            <p className="mt-1.5 text-[11px] text-[#A5A0B2]">
              {activeEntry.verifiedMechanics.activationCommand} ·{' '}
              {activeEntry.verifiedMechanics.cooldown} ·{' '}
              {abilityStatus.spec.activeUnlocked ? 'Unlocked' : 'Locked'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              setInspectMode((prev) => !prev);
            }}
            className="shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded border border-white/[0.16] bg-[#050507]/85 text-[11px] font-medium text-[#F5F2F8] rivalz-focus"
          >
            {inspectMode ? <RotateCw className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{inspectMode ? 'Done' : 'Inspect'}</span>
          </button>
        </div>

        {/* Lower Stack: Stacked in portrait; compact side-by-side in short landscape screens */}
        <div className="flex flex-col [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-end [@media(max-height:500px)]:justify-between items-center gap-2 w-full">
          <div className="w-full max-w-md [@media(max-height:500px)]:max-w-[268px] shrink-0">
            <IntegratedWattController
              wattLevel={wattLevel}
              accentHex={activeEntry.decorativeVisual.accentHex}
              onSelectWatt={handleSelectWatt}
              onSimulateKill={handleSimulateKill}
              onSimulateDeath={handleSimulateDeath}
              onReset={handleResetWatt}
              onJumpUnlock={handleJumpUnlock}
              compact
            />
          </div>

          <div className="max-w-full [@media(max-height:500px)]:max-w-[calc(100%-280px)] flex justify-center">
            <CorruptionSelector
              activeIndex={activeIndex}
              onSelectIndex={selectIndex}
              onStep={stepCorruption}
              accentHex={activeEntry.decorativeVisual.accentHex}
            />
          </div>
        </div>
      </div>

      {/* DESKTOP BOTTOM SELECTOR — Centered cleanly along bottom */}
      <div className="hidden lg:flex pointer-events-none absolute inset-x-0 bottom-5 z-20 justify-center px-4">
        <CorruptionSelector
          activeIndex={activeIndex}
          onSelectIndex={selectIndex}
          onStep={stepCorruption}
          accentHex={activeEntry.decorativeVisual.accentHex}
        />
      </div>
    </section>
  );
};
