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
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { WattReactorStage3D } from './watt/WattReactorStage3D';
import {
  createInitialWattRuntime,
  playWattTransitionChoreography,
  type WattReactorRuntime,
} from './watt/WattReactorVfxEngine';

export const WattEngineSection: React.FC = () => {
  const { capabilities } = usePerformance();
  const { preferences, toggleMute, playSfx } = useAudio();

  const [wattLevel, setWattLevel] = useState<WattLevel>(-1);
  const [inspectMode, setInspectMode] = useState(false);
  const [autoCamera, setAutoCamera] = useState(true);
  const [unlockBurst, setUnlockBurst] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  const sectionRef = useRef<HTMLElement>(null);
  const prevWattRef = useRef<WattLevel>(-1);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const burstTimeoutRef = useRef<number | null>(null);
  const runtimeRef = useRef<WattReactorRuntime>(createInitialWattRuntime());

  const activeSpec = getWattState(wattLevel);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => setIsVisible(entries[0]?.isIntersecting ?? true),
      { threshold: 0.02 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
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
      ? '2 Active Negatives'
      : activeSpec.negativeCount === 1
        ? '1 Active Negative'
        : '0 (Suppressed)';

  return (
    <section
      id="chapter-watt-engine"
      ref={sectionRef}
      aria-label="Watt Containment Reactor Engine 2.0"
      className="relative border-t border-white/[0.08] bg-[#050507] py-10 md:py-14"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 space-y-5">
        {/* Compact Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#873CFF]">
              Watt Containment Reactor 2.0
            </p>
            <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
              Interactive 3D Watt Polarity Engine
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setInspectMode((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border transition-colors rivalz-focus ${
                inspectMode
                  ? 'bg-[#873CFF] text-[#F0EDF5] border-[#873CFF]'
                  : 'bg-[#09080F] text-[#A8A3B3] border-white/[0.14] hover:text-[#F0EDF5] hover:border-white/[0.28]'
              }`}
            >
              <Eye size={12} />
              <span>{inspectMode ? 'Exit Inspect' : 'Inspect Reactor'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setAutoCamera((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border transition-colors rivalz-focus ${
                autoCamera
                  ? 'bg-[#12101B] text-[#F0EDF5] border-[#873CFF]/65'
                  : 'bg-[#09080F] text-[#9A96A3] border-white/[0.12] hover:text-[#F0EDF5]'
              }`}
            >
              <Camera size={12} />
              <span>Auto Camera {autoCamera ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label="Toggle reactor sound"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border border-white/[0.12] bg-[#09080F] text-[#A8A3B3] hover:text-[#F0EDF5] hover:border-white/[0.28] transition-colors rivalz-focus"
            >
              {preferences.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              <span>{preferences.muted ? 'Sound Off' : 'Sound On'}</span>
            </button>
          </div>
        </div>

        {/* Main 3D Reactor + Mechanic State Readout Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* LEFT: True 3D R3F Obsidian Reactor Chamber (7 cols) */}
          <div
            className={`lg:col-span-7 relative h-[340px] sm:h-[400px] lg:h-[430px] border bg-[#050507] overflow-hidden select-none ${
              inspectMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
            }`}
            style={{ borderColor: `${polarityAccent}48` }}
          >
            <WattReactorStage3D
              wattLevel={wattLevel}
              isVisible={isVisible}
              inspectMode={inspectMode}
              autoCamera={autoCamera}
              isMobile={capabilities.isMobileViewport}
              isSoftwareGl={capabilities.isSoftwareGl}
              reducedMotion={capabilities.reducedMotion}
              runtimeRef={runtimeRef}
            />

            {/* Top Left Core Readout Overlay */}
            <div className="pointer-events-none absolute top-3.5 left-4 z-10 flex items-center gap-2.5">
              <img
                src={activeSpec.iconPath}
                alt={activeSpec.label}
                width={16}
                height={16}
                className="pixel-art w-6 h-6 select-none"
              />
              <span
                className="font-mono-tech text-xs font-semibold uppercase tracking-[0.14em]"
                style={{ color: polarityAccent }}
              >
                {activeSpec.label}
              </span>
            </div>

            {/* +2 Ability Awakening Banner */}
            {unlockBurst && (
              <div
                aria-live="polite"
                className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center"
              >
                <span className="border border-[#22C55E]/70 bg-[#050507]/90 px-3.5 py-1.5 font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#22C55E]">
                  Ability Awakening · /ability1 Unlocked
                </span>
              </div>
            )}

            {/* Critical -3 Collapse Warning */}
            {wattLevel === -3 && !unlockBurst && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center">
                <span className="border border-[#EF4444]/70 bg-[#050507]/90 px-3.5 py-1.5 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#EF4444]">
                  Containment Collapse · Passive Disabled
                </span>
              </div>
            )}
          </div>

          {/* RIGHT: Interactive Controls & Verified Progression Rules (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 border border-white/[0.09] bg-[#0A090F] p-5 md:p-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <span
                  className="font-display text-3xl font-bold tabular-nums"
                  style={{ color: polarityAccent }}
                >
                  {activeSpec.label}
                </span>
                <span className="font-mono-tech text-xs text-[#9A96A3]">
                  Elimination +1 · Death -1
                </span>
              </div>

              <p className="text-sm md:text-base text-[#E2DFEB] leading-relaxed">
                {activeSpec.confirmedRule}
              </p>

              {/* Verified Three State Pillars */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/[0.08]">
                <div className="bg-[#050507] border border-white/[0.07] p-3">
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C]">
                    Active (/ability1)
                  </p>
                  <p
                    className="mt-1 font-mono-tech text-sm font-semibold"
                    style={{
                      color: activeSpec.activeUnlocked ? '#22C55E' : '#9A96A3',
                    }}
                  >
                    {activeSpec.activeUnlocked ? 'Unlocked' : 'Locked'}
                  </p>
                </div>

                <div className="bg-[#050507] border border-white/[0.07] p-3">
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C]">
                    Passive Trait
                  </p>
                  <p
                    className="mt-1 font-mono-tech text-sm font-semibold"
                    style={{
                      color: activeSpec.passiveEnabled ? '#F0EDF5' : '#EF4444',
                    }}
                  >
                    {activeSpec.passiveEnabled ? 'Enabled' : 'Disabled'}
                  </p>
                </div>

                <div className="bg-[#050507] border border-white/[0.07] p-3">
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C]">
                    Negative Effects
                  </p>
                  <p
                    className="mt-1 font-mono-tech text-sm font-semibold"
                    style={{
                      color: activeSpec.negativeCount > 0 ? '#EF4444' : '#22C55E',
                    }}
                  >
                    {negativeLabel}
                  </p>
                </div>
              </div>
            </div>

            {/* Simulation Buttons + Honest Gameplay Disclaimer */}
            <div className="space-y-3 pt-3 border-t border-white/[0.08]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerWattChange(stepWattKill(wattLevel))}
                  disabled={wattLevel >= 5}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono-tech uppercase tracking-[0.12em] bg-[#161322] text-[#F0EDF5] border border-[#873CFF]/65 hover:border-[#873CFF] disabled:opacity-35 disabled:pointer-events-none transition-colors rivalz-focus"
                >
                  <Plus size={13} />
                  <span>Simulate Kill (+1)</span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerWattChange(stepWattDeath(wattLevel))}
                  disabled={wattLevel <= -3}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono-tech uppercase tracking-[0.12em] bg-[#101014] text-[#F0EDF5] border border-white/[0.16] hover:border-red-500/70 disabled:opacity-35 disabled:pointer-events-none transition-colors rivalz-focus"
                >
                  <Minus size={13} />
                  <span>Simulate Death (-1)</span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerWattChange(-1)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono-tech uppercase tracking-[0.12em] text-[#9A96A3] hover:text-[#F0EDF5] border border-transparent hover:border-white/[0.14] transition-colors rivalz-focus"
                >
                  <RotateCcw size={12} />
                  <span>Reset (-1)</span>
                </button>
              </div>

              <p className="text-[11px] text-[#7E7A89] leading-relaxed">
                Interactive survival simulation across the confirmed -3 to +5 Watt scale. Specific passive or negative trait names are omitted where unconfirmed in public server docs.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom 9 Original Uploaded Watt Icons Progression Selector (-3..+5) */}
        <div
          role="radiogroup"
          aria-label="Watt charge states -3 to +5"
          className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2"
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
                onClick={() => triggerWattChange(state.level)}
                onMouseEnter={() => playSfx('hover')}
                className={`relative flex items-center justify-center gap-2.5 py-2.5 px-2 border transition-colors rivalz-focus ${
                  selected
                    ? 'bg-[#13111C] border-white/[0.34]'
                    : 'bg-[#08070D] border-white/[0.08] hover:border-white/[0.22]'
                }`}
              >
                <img
                  src={state.iconPath}
                  alt={state.label}
                  width={16}
                  height={16}
                  className="pixel-art w-6 h-6 select-none"
                />
                <span
                  className="font-mono-tech text-xs tabular-nums font-semibold"
                  style={{ color: selected ? nodeColor : '#9A96A3' }}
                >
                  {state.shortLabel}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] transition-opacity"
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
    </section>
  );
};
