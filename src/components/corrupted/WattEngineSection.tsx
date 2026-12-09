import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Camera,
  Eye,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getWattState,
  stepWattDeath,
  stepWattKill,
  WATT_STATES,
  type WattLevel,
} from '../../data/corruptionRegistry';
import { useAudio } from '../../engine/audio/AudioContext';
import { useCinematicDirector } from '../../engine/director/CinematicDirectorContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import type { ChamberMorphSignal } from './corruptedTimelineConfig';
import { WattReactorStage3D } from './watt/WattReactorStage3D';
import {
  createInitialWattRuntime,
  playWattTransitionChoreography,
  type WattReactorRuntime,
} from './watt/WattReactorVfxEngine';

export interface WattChamberProps {
  isActive?: boolean;
  isInteractive?: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

export const WattEngineSection: React.FC<WattChamberProps> = ({
  isActive = true,
  isInteractive = true,
  morphRef,
}) => {
  const { capabilities } = usePerformance();
  const { preferences, toggleMute, playSfx } = useAudio();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();

  const [wattLevel, setWattLevel] = useState<WattLevel>(
    () => preservedStateRef.current.wattLevel,
  );
  const [inspectMode, setInspectMode] = useState(false);
  const [autoCamera, setAutoCamera] = useState(true);
  const [unlockBurst, setUnlockBurst] = useState(false);

  const prevWattRef = useRef<WattLevel>(preservedStateRef.current.wattLevel);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const burstTimeoutRef = useRef<number | null>(null);
  const runtimeRef = useRef<WattReactorRuntime>(createInitialWattRuntime());

  const activeSpec = getWattState(wattLevel);

  useEffect(() => {
    return () => {
      timelineRef.current?.kill();
      if (burstTimeoutRef.current) window.clearTimeout(burstTimeoutRef.current);
    };
  }, []);

  const triggerWattChange = (nextLevel: WattLevel) => {
    const clamped = Math.max(-3, Math.min(5, nextLevel)) as WattLevel;
    const prev = prevWattRef.current;
    if (clamped === prev) return;

    prevWattRef.current = clamped;
    setWattLevel(clamped);
    updatePreservedState({ wattLevel: clamped });

    timelineRef.current?.kill();
    const { timeline, eventKind } = playWattTransitionChoreography(
      prev,
      clamped,
      runtimeRef.current,
      capabilities.reducedMotion,
    );
    timelineRef.current = timeline;

    if (eventKind === 'unlock') {
      playSfx('watt-unlock');
      if (burstTimeoutRef.current) window.clearTimeout(burstTimeoutRef.current);
      setUnlockBurst(true);
      burstTimeoutRef.current = window.setTimeout(() => {
        setUnlockBurst(false);
      }, 2100);
    } else if (eventKind === 'critical') {
      playSfx('watt-critical');
      setUnlockBurst(false);
    } else if (eventKind === 'max' || eventKind === 'charge') {
      playSfx('watt-charge');
    } else if (eventKind === 'reset') {
      playSfx('watt-reset');
      setUnlockBurst(false);
    } else {
      playSfx('watt-drain');
      if (clamped < 2) setUnlockBurst(false);
    }
  };

  const polarityAccent =
    wattLevel < 0
      ? '#EF4444'
      : wattLevel === 0
        ? '#E2E8F0'
        : wattLevel === 1
          ? '#38BDF8'
          : '#22C55E';

  const negativeLabel =
    activeSpec.negativeCount === 2
      ? '2 Active'
      : activeSpec.negativeCount === 1
        ? '1 Active'
        : '0 (Suppressed)';

  return (
    <div
      id="chamber-watt-engine"
      aria-label="Chapter 02: Watt Containment Reactor Engine"
      className="relative h-full w-full overflow-hidden bg-[#050507] text-[#F0EDF5]"
    >
      {/* Full-Viewport 3D Obsidian Reactor Chamber */}
      <div
        className={`absolute inset-0 select-none ${
          inspectMode && isInteractive ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        <WattReactorStage3D
          wattLevel={wattLevel}
          isVisible={isActive}
          inspectMode={inspectMode && isInteractive}
          autoCamera={autoCamera}
          isMobile={capabilities.isMobileViewport}
          isSoftwareGl={capabilities.isSoftwareGl}
          reducedMotion={capabilities.reducedMotion}
          runtimeRef={runtimeRef}
          morphRef={morphRef}
        />
      </div>

      {/* IN-STAGE TOP HUD: Current Watt Level + Reactor Camera Controls */}
      <div className="pointer-events-none absolute top-[98px] lg:top-[82px] inset-x-0 z-20 px-4 sm:px-8 lg:px-14">
        <div className="mx-auto max-w-[1380px] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={activeSpec.iconPath}
              alt={activeSpec.label}
              width={16}
              height={16}
              className="pixel-art w-8 h-8 select-none"
            />
            <div>
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#8D8996]">
                Chapter 02 · Watt Containment Reactor
              </p>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] tabular-nums"
                style={{ color: polarityAccent }}
              >
                {activeSpec.label}
              </h2>
            </div>
          </div>

          <div
            className={`flex flex-wrap items-center gap-2 ${
              isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setInspectMode((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border transition-colors rivalz-focus ${
                inspectMode
                  ? 'bg-[#873CFF] text-[#F0EDF5] border-[#873CFF]'
                  : 'bg-[#09080F]/90 text-[#A8A3B3] border-white/[0.14] hover:text-[#F0EDF5]'
              }`}
            >
              <Eye size={12} />
              <span>{inspectMode ? 'Exit 360°' : 'Inspect'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setAutoCamera((v) => !v);
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border transition-colors rivalz-focus ${
                autoCamera
                  ? 'bg-[#12101B]/90 text-[#F0EDF5] border-[#873CFF]/65'
                  : 'bg-[#09080F]/90 text-[#9A96A3] border-white/[0.12]'
              }`}
            >
              <Camera size={12} />
              <span>Auto Cam {autoCamera ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle reactor sound"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border border-white/[0.12] bg-[#09080F]/90 text-[#A8A3B3] hover:text-[#F0EDF5] transition-colors rivalz-focus"
            >
              {preferences.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            </button>
          </div>
        </div>
      </div>

      {/* IN-STAGE LEFT PERIMETER: Live Reactor Telemetry Around Core */}
      <div className="pointer-events-none hidden lg:block absolute left-40 xl:left-44 top-1/2 -translate-y-1/2 z-20 w-[250px]">
        <div className="border-l-2 pl-4 space-y-3" style={{ borderColor: polarityAccent }}>
          <p className="text-xs leading-relaxed text-[#E2DFEB]">
            {activeSpec.confirmedRule}
          </p>

          <div className="grid grid-cols-1 gap-2 pt-2 border-t border-white/[0.1]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8D8996]">
                Active (/ability1)
              </span>
              <span
                className="font-mono-tech text-xs font-semibold"
                style={{ color: activeSpec.activeUnlocked ? '#22C55E' : '#9A96A3' }}
              >
                {activeSpec.activeUnlocked ? 'Unlocked' : 'Locked'}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8D8996]">
                Passive Trait
              </span>
              <span
                className="font-mono-tech text-xs font-semibold"
                style={{ color: activeSpec.passiveEnabled ? '#F0EDF5' : '#EF4444' }}
              >
                {activeSpec.passiveEnabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8D8996]">
                Negatives
              </span>
              <span
                className="font-mono-tech text-xs font-semibold"
                style={{ color: activeSpec.negativeCount > 0 ? '#EF4444' : '#22C55E' }}
              >
                {negativeLabel}
              </span>
            </div>
          </div>

          <p className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#7E7A89]">
            Elimination +1 · Death -1
          </p>
        </div>
      </div>

      {/* IN-STAGE STATE EVENT BANNERS (+2 Awakening, +5 Max Charge, -3 Critical Collapse) */}
      {(unlockBurst || wattLevel === 5 || wattLevel === -3) && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-[168px] lg:top-[92px] left-1/2 -translate-x-1/2 z-20"
        >
          {unlockBurst && (
            <span className="border border-[#22C55E]/70 bg-[#050507]/90 px-3.5 py-1.5 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#22C55E] whitespace-nowrap">
              Ability Awakening · /ability1 Unlocked
            </span>
          )}
          {wattLevel === 5 && !unlockBurst && (
            <span className="border border-[#22C55E]/70 bg-[#050507]/90 px-3.5 py-1.5 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#22C55E] whitespace-nowrap">
              Maximum Charge (+5) · Full Containment
            </span>
          )}
          {wattLevel === -3 && !unlockBurst && (
            <span className="border border-[#EF4444]/70 bg-[#050507]/90 px-3.5 py-1.5 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#EF4444] whitespace-nowrap">
              Critical Collapse (-3) · Passive Disabled
            </span>
          )}
        </div>
      )}

      {/* IN-STAGE BOTTOM HUD: Simulation Controls + 9 Original Watt Texture Nodes */}
      <div
        className={`absolute bottom-4 sm:bottom-5 inset-x-0 z-20 px-4 sm:px-8 lg:px-14 ${
          isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="mx-auto max-w-[1380px] space-y-2.5">
          {/* Mobile status summary row */}
          <div className="lg:hidden flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.1] pt-2 font-mono-tech text-[11px]">
            <span style={{ color: activeSpec.activeUnlocked ? '#22C55E' : '#9A96A3' }}>
              /ability1: {activeSpec.activeUnlocked ? 'Unlocked' : 'Locked'}
            </span>
            <span style={{ color: activeSpec.passiveEnabled ? '#F0EDF5' : '#EF4444' }}>
              Passive: {activeSpec.passiveEnabled ? 'On' : 'Off'}
            </span>
            <span style={{ color: activeSpec.negativeCount > 0 ? '#EF4444' : '#22C55E' }}>
              Neg: {activeSpec.negativeCount}
            </span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            {/* Kill / Death / Reset Simulation Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => triggerWattChange(stepWattKill(wattLevel))}
                disabled={wattLevel >= 5}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono-tech uppercase tracking-[0.12em] bg-[#161322]/95 text-[#F0EDF5] border border-[#873CFF]/65 hover:border-[#873CFF] disabled:opacity-35 disabled:pointer-events-none transition-colors rivalz-focus"
              >
                <Plus size={13} />
                <span>Simulate Kill (+1)</span>
              </button>

              <button
                type="button"
                onClick={() => triggerWattChange(stepWattDeath(wattLevel))}
                disabled={wattLevel <= -3}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono-tech uppercase tracking-[0.12em] bg-[#101014]/95 text-[#F0EDF5] border border-white/[0.16] hover:border-red-500/70 disabled:opacity-35 disabled:pointer-events-none transition-colors rivalz-focus"
              >
                <Minus size={13} />
                <span>Simulate Death (-1)</span>
              </button>

              <button
                type="button"
                onClick={() => triggerWattChange(-1)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono-tech uppercase tracking-[0.12em] text-[#9A96A3] hover:text-[#F0EDF5] border border-white/[0.08] bg-[#08070D]/90 transition-colors rivalz-focus"
              >
                <RotateCcw size={12} />
                <span>Reset (-1)</span>
              </button>
            </div>

            {/* All 9 Original Uploaded Watt Texture States (-3..+5) */}
            <div
              role="radiogroup"
              aria-label="Watt charge states -3 to +5"
              className="grid grid-cols-9 gap-1 sm:gap-1.5 flex-1 md:max-w-[540px]"
            >
              {WATT_STATES.map((state) => {
                const selected = state.level === wattLevel;
                const nodeColor =
                  state.level < 0
                    ? '#EF4444'
                    : state.level === 0
                      ? '#E2E8F0'
                      : state.level === 1
                        ? '#38BDF8'
                        : '#22C55E';
                return (
                  <button
                    key={state.level}
                    role="radio"
                    type="button"
                    aria-checked={selected}
                    aria-label={state.label}
                    onClick={() => triggerWattChange(state.level)}
                    onMouseEnter={() => playSfx('hover')}
                    className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 py-1.5 px-1 border transition-colors rivalz-focus ${
                      selected
                        ? 'bg-[#13111C]/95 border-white/[0.36]'
                        : 'bg-[#08070D]/85 border-white/[0.1] hover:border-white/[0.25]'
                    }`}
                  >
                    <img
                      src={state.iconPath}
                      alt={state.label}
                      width={16}
                      height={16}
                      className="pixel-art w-4 h-4 sm:w-5 sm:h-5 select-none"
                    />
                    <span
                      className="font-mono-tech text-[10px] sm:text-[11px] tabular-nums font-semibold"
                      style={{ color: selected ? nodeColor : '#9A96A3' }}
                    >
                      {state.shortLabel}
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px]"
                      style={{
                        backgroundColor: nodeColor,
                        opacity: selected ? 1 : 0,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
