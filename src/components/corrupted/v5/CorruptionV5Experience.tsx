import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Eye,
  Play,
  RotateCcw,
  RotateCw,
  Square,
} from 'lucide-react';
import {
  CORRUPTION_ENTRIES,
  stepWattDeath,
  stepWattKill,
  type WattLevel,
} from '../../../data/corruptionRegistry';
import {
  CORRUPTION_POWERS_V7,
  getPowerGateForWatt,
  type PowerDemoCategory,
} from '../../../data/corruptionPowersV7';
import { useAudio } from '../../../engine/audio/AudioContext';
import { useCinematicDirector } from '../../../engine/director/CinematicDirectorContext';
import { useInteractionDirector } from '../../../engine/interaction/InteractionDirector';
import { usePerformance } from '../../../engine/performance/PerformanceContext';
import type { InteractiveHitRole } from '../../../engine/corruptions/ReactiveEnvironmentController';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';
import { CorruptionSelector } from './CorruptionSelector';
import {
  CorruptionV5Canvas,
  type DemoCommandSignal,
  type DemoStatusPayload,
} from './CorruptionV5Canvas';
import { IntegratedWattController } from './IntegratedWattController';

interface CorruptionV5ExperienceProps {
  isActive?: boolean;
  isInteractive?: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
  onActiveAccentChange?: (hex: string) => void;
  onJumpToArsenal?: () => void;
}

const POWER_TABS: ReadonlyArray<{ id: PowerDemoCategory; label: string; shortLabel: string }> = [
  { id: 'active', label: 'Active', shortLabel: 'Active' },
  { id: 'passive', label: 'Passive', shortLabel: 'Passive' },
  { id: 'negative1', label: 'Neg 1', shortLabel: 'Neg 1' },
  { id: 'negative2', label: 'Neg 2', shortLabel: 'Neg 2' },
];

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

function formatSignedWatt(watt: WattLevel): string {
  return watt > 0 ? `+${watt}W` : `${watt}W`;
}

export const CorruptionV5Experience: React.FC<CorruptionV5ExperienceProps> = ({
  isActive = true,
  isInteractive = true,
  morphRef,
  onActiveAccentChange,
  onJumpToArsenal,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx, preferences } = useAudio();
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

  const [powerTab, setPowerTab] = useState<PowerDemoCategory>('active');
  const [demoCommand, setDemoCommand] = useState<DemoCommandSignal>({
    seq: 0,
    action: 'return',
    category: 'active',
    playAudio: false,
  });
  const [demoStatus, setDemoStatus] = useState<DemoStatusPayload>({
    active: false,
    snapshot: null,
  });

  const [inspectMode, setInspectMode] = useState(false);
  const [hoveredRole, setHoveredRole] = useState<InteractiveHitRole>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const touchSwipeRef = useRef<{ x: number; y: number } | null>(null);

  const activeEntry = CORRUPTION_ENTRIES[activeIndex] ?? CORRUPTION_ENTRIES[0];
  const powerSpec = CORRUPTION_POWERS_V7[activeEntry.id];
  const gate = getPowerGateForWatt(powerSpec, powerTab, wattLevel);
  const playDemoAudio = !preferences.muted;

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

  const dispatchDemo = useCallback(
    (action: DemoCommandSignal['action'], category: PowerDemoCategory, withAudio: boolean) => {
      setDemoCommand((prev) => ({
        seq: prev.seq + 1,
        action,
        category,
        playAudio: withAudio,
      }));
    },
    [],
  );

  const selectIndex = useCallback(
    (next: number) => {
      const wrapped =
        ((next % CORRUPTION_ENTRIES.length) + CORRUPTION_ENTRIES.length) %
        CORRUPTION_ENTRIES.length;
      if (wrapped === activeIndex) return;
      setInspectMode(false);
      setDemoStatus({ active: false, snapshot: null });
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
    setWattLevel((prev) => {
      setWattEvent((ev) => ({
        seq: ev.seq + 1,
        kind: next > prev ? 'kill' : next < prev ? 'death' : 'select',
      }));
      return next;
    });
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

  const handleSelectPowerTab = useCallback(
    (nextTab: PowerDemoCategory) => {
      playSfx('click');
      setPowerTab(nextTab);
      if (demoStatus.active) {
        const nextGate = getPowerGateForWatt(powerSpec, nextTab, wattLevel);
        if (nextGate.allowed) {
          dispatchDemo('activate', nextTab, playDemoAudio);
        } else {
          dispatchDemo('return', nextTab, false);
        }
      }
    },
    [demoStatus.active, dispatchDemo, playDemoAudio, playSfx, powerSpec, wattLevel],
  );

  const handleActivateDemo = useCallback(() => {
    if (!gate.allowed) return;
    playSfx('click');
    setInspectMode(false);
    dispatchDemo('activate', powerTab, playDemoAudio);
  }, [dispatchDemo, gate.allowed, playDemoAudio, playSfx, powerTab]);

  const handleReplayDemo = useCallback(() => {
    playSfx('click');
    dispatchDemo('replay', powerTab, playDemoAudio);
  }, [dispatchDemo, playDemoAudio, playSfx, powerTab]);

  const handleResetDemo = useCallback(() => {
    playSfx('click');
    dispatchDemo('reset', powerTab, false);
  }, [dispatchDemo, playSfx, powerTab]);

  const handleReturnToSculpture = useCallback(() => {
    playSfx('click');
    dispatchDemo('return', powerTab, false);
  }, [dispatchDemo, playSfx, powerTab]);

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
      } else if (e.key === 'Escape') {
        if (inspectMode) {
          setInspectMode(false);
        } else if (demoStatus.active) {
          handleReturnToSculpture();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    demoStatus.active,
    handleReturnToSculpture,
    inspectMode,
    isInteractive,
    stepCorruption,
  ]);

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
  const accentHex = activeEntry.decorativeVisual.accentHex;
  const cursorClass =
    hoveredRole === 'watt-reactor' || hoveredRole === 'corruption-model' || hoveredRole === 'env-prop'
      ? 'cursor-pointer'
      : inspectMode
        ? 'cursor-grab active:cursor-grabbing'
        : '';

  const mobileSummaryLine =
    powerTab === 'active'
      ? `${powerSpec.active.abilityName} · ${powerSpec.active.guiCooldown} CD · ${powerSpec.active.summaryLines[0] ?? ''}`
      : powerTab === 'passive'
        ? powerSpec.passive.focusSummary
        : powerTab === 'negative1'
          ? powerSpec.negative1.description
          : powerSpec.negative2.description;

  return (
    <section
      ref={stageRef}
      aria-label={`${activeEntry.name} Corruption & Watt integrated stage`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full h-full overflow-hidden bg-[#000000] text-[#F5F2F8] ${cursorClass}`}
    >
      {/* Subtle grounded directional accent pool behind the center 56% open stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at 52% 48%, ${accentHex}16 0%, transparent 52%)`,
        }}
      />

      {/* Full-viewport WebGL Stage */}
      <div className="absolute inset-0 z-0">
        <CorruptionV5Canvas
          activeIndex={activeIndex}
          wattLevel={wattLevel}
          wattEventSeq={wattEvent}
          demoCommand={demoCommand}
          onDemoStatusChange={setDemoStatus}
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
        {/* LEFT (~24% viewport): Large Name, CORRUPTION label, Short Accent Underline, Verified Power & Demo Controls */}
        <div className="pointer-events-auto absolute left-16 xl:left-24 top-1/2 -translate-y-1/2 w-[22.5vw] min-w-[264px] max-w-[356px] max-h-[calc(100vh-180px)] overflow-y-auto no-scrollbar pr-1">
          <div
            className="font-mono-tech text-[10px] uppercase tracking-[0.24em]"
            style={{ color: accentHex }}
          >
            Corruption
          </div>

          <h1 className="mt-1 font-display text-4xl xl:text-6xl font-bold tracking-tight text-white leading-[0.95]">
            {activeEntry.name}
          </h1>

          {/* Short accent-colored horizontal underline matching approved reference */}
          <div
            aria-hidden="true"
            className="mt-3 h-[3px] w-11 transition-colors duration-300"
            style={{
              backgroundColor: accentHex,
              boxShadow: `0 0 12px ${accentHex}88`,
            }}
          />

          {/* 4-Category Verified Power Tabs (Flat underline navigation — zero pill clutter) */}
          <div
            role="tablist"
            aria-label="Corruption power categories"
            className="mt-4 grid grid-cols-4 border-b border-white/[0.12]"
          >
            {POWER_TABS.map((tab) => {
              const selected = powerTab === tab.id;
              const unavailable = tab.id === 'negative2' && !powerSpec.negative2.verified;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  title={unavailable ? powerSpec.negative2.unavailableReason : tab.label}
                  onClick={() => handleSelectPowerTab(tab.id)}
                  className={`pb-2 pt-1 text-[11px] font-mono-tech uppercase tracking-[0.08em] border-b-2 transition-colors whitespace-nowrap rivalz-focus ${
                    selected
                      ? 'text-white font-semibold'
                      : unavailable
                        ? 'text-[#6A6676] hover:text-[#9C97AA] border-transparent'
                        : 'text-[#9C97AA] hover:text-white border-transparent'
                  }`}
                  style={{
                    borderBottomColor: selected ? accentHex : 'transparent',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Authoritative Verified Power Details */}
          <div className="mt-3.5 min-h-[118px] text-xs">
            {powerTab === 'active' && (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-semibold text-white tracking-tight">
                    {powerSpec.active.abilityName}
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#B8B3C4] shrink-0">
                    {powerSpec.active.command}
                  </span>
                </div>
                <div className="mt-1 font-mono-tech text-[10px] text-[#9C97AA] flex flex-wrap gap-x-2.5 gap-y-0.5">
                  <span>{powerSpec.active.guiCooldown} CD</span>
                  <span>·</span>
                  <span>{powerSpec.active.guiDuration} Dur</span>
                  <span>·</span>
                  <span>{powerSpec.active.configNote}</span>
                </div>
                <ul className="mt-2 space-y-1 text-[12px] leading-snug text-[#EAE6F2]">
                  {powerSpec.active.summaryLines.map((line, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span
                        aria-hidden="true"
                        className="mt-[6px] h-1 w-1 shrink-0"
                        style={{ backgroundColor: accentHex }}
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {powerTab === 'passive' && (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-semibold text-white tracking-tight">
                    Passives
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#B8B3C4] shrink-0">
                    -2 to +5W
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-[11.5px] leading-snug text-[#EAE6F2] max-h-[156px] overflow-y-auto no-scrollbar pr-1">
                  {powerSpec.passive.traits.map((trait, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span
                        aria-hidden="true"
                        className="mt-[6px] h-1 w-1 shrink-0"
                        style={{ backgroundColor: accentHex }}
                      />
                      <span>{trait}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {powerTab === 'negative1' && (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-semibold text-white tracking-tight">
                    Negative 01
                  </span>
                  <span className="font-mono-tech text-[10px] text-[#F97316] shrink-0">
                    -1 to -3W
                  </span>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-[#EAE6F2]">
                  {powerSpec.negative1.description}
                </p>
              </div>
            )}

            {powerTab === 'negative2' && (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-base font-semibold text-white tracking-tight">
                    Negative 02
                  </span>
                  <span
                    className={`font-mono-tech text-[10px] shrink-0 ${
                      powerSpec.negative2.verified ? 'text-[#EF4444]' : 'text-[#8E8B98]'
                    }`}
                  >
                    {powerSpec.negative2.verified ? '-2 to -3W' : 'Unavailable'}
                  </span>
                </div>
                <p
                  className={`mt-2 text-[12px] leading-relaxed ${
                    powerSpec.negative2.verified ? 'text-[#EAE6F2]' : 'text-[#9C97AA]'
                  }`}
                >
                  {powerSpec.negative2.description}
                </p>
                {powerSpec.negative2.unavailableReason && (
                  <p className="mt-1 font-mono-tech text-[10px] text-[#7D788A]">
                    {powerSpec.negative2.unavailableReason}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Watt Gate Status OR Live 20-TPS Demonstration Telemetry */}
          {demoStatus.active && demoStatus.snapshot ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-3 rounded border border-white/[0.14] bg-[#050507]/86 px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[#B8B3C4]">
                <span className="uppercase tracking-[0.12em]" style={{ color: accentHex }}>
                  20 TPS Demo
                </span>
                <span className="tabular-nums">
                  Tick {demoStatus.snapshot.tick}/{demoStatus.snapshot.durationTicks}
                </span>
              </div>
              <div className="mt-1 text-[11.5px] font-medium text-white leading-tight">
                {demoStatus.snapshot.phaseText}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[#9C97AA]">
                <span>{demoStatus.snapshot.metricBadge}</span>
                <span className="uppercase tracking-[0.08em] shrink-0">
                  {demoStatus.snapshot.finished ? 'Complete' : 'Simulating'}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.1] pt-2.5">
              <span
                className={`font-mono-tech text-[10.5px] leading-tight ${
                  gate.allowed ? 'text-[#C8C3D6]' : 'text-[#F59E0B]'
                }`}
              >
                {gate.reason}
              </span>
              {!gate.allowed && gate.suggestedWatt !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    handleSelectWatt(gate.suggestedWatt!);
                  }}
                  className="shrink-0 px-2 py-1 rounded border border-white/[0.16] bg-[#08080C]/85 hover:border-white/35 font-mono-tech text-[10px] text-white transition-colors whitespace-nowrap rivalz-focus"
                >
                  Set {formatSignedWatt(gate.suggestedWatt)}
                </button>
              )}
            </div>
          )}

          {/* Action Controls */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            {!demoStatus.active ? (
              <button
                type="button"
                disabled={!gate.allowed}
                onClick={handleActivateDemo}
                className="inline-flex items-center gap-1.5 py-2 px-3 rounded border text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed rivalz-focus"
                style={{
                  borderColor: gate.allowed ? accentHex : 'rgba(255,255,255,0.14)',
                  backgroundColor: gate.allowed ? `${accentHex}28` : 'rgba(5,5,7,0.72)',
                  color: '#FFFFFF',
                }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>{powerTab === 'negative2' && !powerSpec.negative2.verified ? 'Unavailable' : 'Activate'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleReplayDemo}
                  className="inline-flex items-center gap-1.5 py-2 px-2.5 rounded border text-xs font-medium transition-colors whitespace-nowrap rivalz-focus"
                  style={{
                    borderColor: accentHex,
                    backgroundColor: `${accentHex}24`,
                    color: '#FFFFFF',
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  className="inline-flex items-center gap-1.5 py-2 px-2.5 rounded border border-white/[0.16] bg-[#050507]/80 hover:border-white/35 text-xs text-[#E2DFEC] hover:text-white transition-colors whitespace-nowrap rivalz-focus"
                >
                  <Square className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={handleReturnToSculpture}
                  className="inline-flex items-center gap-1.5 py-2 px-2.5 rounded border border-white/[0.16] bg-[#050507]/80 hover:border-white/35 text-xs text-[#E2DFEC] hover:text-white transition-colors whitespace-nowrap rivalz-focus"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setInspectMode((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 py-2 px-2.5 rounded border text-xs font-medium transition-colors whitespace-nowrap rivalz-focus"
              style={{
                borderColor: inspectMode ? accentHex : 'rgba(255,255,255,0.16)',
                backgroundColor: inspectMode ? `${accentHex}24` : 'rgba(5,5,7,0.72)',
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

            {onJumpToArsenal && !demoStatus.active && (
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
            accentHex={accentHex}
            onSelectWatt={handleSelectWatt}
            onSimulateKill={handleSimulateKill}
            onSimulateDeath={handleSimulateDeath}
            onReset={handleResetWatt}
            onJumpUnlock={handleJumpUnlock}
          />
        </div>
      </div>

      {/* MOBILE DEDICATED COMPOSITION — Supports Portrait (390x844) & Short Landscape (844x390) */}
      <div className="lg:hidden pointer-events-none absolute inset-0 z-10 flex flex-col justify-between pt-[110px] [@media(max-height:500px)]:pt-[104px] pb-3 [@media(max-height:500px)]:pb-2 px-3 sm:px-5">
        {/* Top Row: Left Identity + Tabs + Demo/Inspect Action Cluster */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div
                className="font-mono-tech text-[9.5px] uppercase tracking-[0.2em]"
                style={{ color: accentHex }}
              >
                Corruption
              </div>
              <h1 className="mt-0.5 font-display text-2xl sm:text-3xl [@media(max-height:500px)]:text-xl font-bold tracking-tight text-white leading-none">
                {activeEntry.name}
              </h1>
              <div
                aria-hidden="true"
                className="mt-1.5 h-[2px] w-8 [@media(max-height:500px)]:hidden"
                style={{ backgroundColor: accentHex }}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!demoStatus.active ? (
                <>
                  {!gate.allowed && gate.suggestedWatt !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('click');
                        handleSelectWatt(gate.suggestedWatt!);
                      }}
                      className="min-h-[34px] px-2 rounded border border-white/[0.16] bg-[#050507]/88 font-mono-tech text-[10px] text-white rivalz-focus"
                    >
                      {formatSignedWatt(gate.suggestedWatt)}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!gate.allowed}
                    onClick={handleActivateDemo}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded border text-[11px] font-medium disabled:opacity-40 rivalz-focus"
                    style={{
                      borderColor: gate.allowed ? accentHex : 'rgba(255,255,255,0.16)',
                      backgroundColor: gate.allowed ? `${accentHex}28` : 'rgba(5,5,7,0.85)',
                      color: '#FFFFFF',
                    }}
                  >
                    <Play className="w-3 h-3" />
                    <span>Activate</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleReplayDemo}
                    aria-label="Replay demonstration"
                    className="inline-flex items-center gap-1 min-h-[34px] px-2 rounded border text-[10px] font-medium rivalz-focus"
                    style={{
                      borderColor: accentHex,
                      backgroundColor: `${accentHex}28`,
                      color: '#FFFFFF',
                    }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="hidden sm:inline">Replay</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReturnToSculpture}
                    aria-label="Return to sculpture"
                    className="inline-flex items-center gap-1 min-h-[34px] px-2 rounded border border-white/[0.16] bg-[#050507]/85 text-[10px] text-white rivalz-focus"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Return</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  setInspectMode((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded border border-white/[0.16] bg-[#050507]/85 text-[11px] font-medium text-[#F5F2F8] rivalz-focus"
              >
                {inspectMode ? <RotateCw className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{inspectMode ? 'Done' : 'Inspect'}</span>
              </button>
            </div>
          </div>

          {/* Compact Mobile Power Tabs + 1-line verified detail */}
          <div className="flex flex-col gap-1 max-w-md [@media(max-height:500px)]:max-w-[236px]">
            <div className="grid grid-cols-4 border-b border-white/[0.1] bg-[#050507]/60">
              {POWER_TABS.map((tab) => {
                const selected = powerTab === tab.id;
                const unavailable = tab.id === 'negative2' && !powerSpec.negative2.verified;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectPowerTab(tab.id)}
                    className={`py-1 text-[10px] font-mono-tech uppercase tracking-[0.06em] border-b-2 transition-colors rivalz-focus ${
                      selected
                        ? 'text-white font-semibold'
                        : unavailable
                          ? 'text-[#6A6676] border-transparent'
                          : 'text-[#9C97AA] border-transparent'
                    }`}
                    style={{
                      borderBottomColor: selected ? accentHex : 'transparent',
                    }}
                  >
                    {tab.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] leading-tight text-[#D2CEDD] truncate [@media(max-height:500px)]:hidden">
              {demoStatus.active && demoStatus.snapshot
                ? `20 TPS · ${demoStatus.snapshot.phaseText} (${demoStatus.snapshot.tick}/${demoStatus.snapshot.durationTicks})`
                : mobileSummaryLine}
            </div>
          </div>
        </div>

        {/* Lower Stack: Stacked in portrait; compact side-by-side in short landscape screens */}
        <div className="flex flex-col [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-end [@media(max-height:500px)]:justify-between items-center gap-2 w-full">
          <div className="w-full max-w-md [@media(max-height:500px)]:max-w-[264px] shrink-0">
            <IntegratedWattController
              wattLevel={wattLevel}
              accentHex={accentHex}
              onSelectWatt={handleSelectWatt}
              onSimulateKill={handleSimulateKill}
              onSimulateDeath={handleSimulateDeath}
              onReset={handleResetWatt}
              onJumpUnlock={handleJumpUnlock}
              compact
            />
          </div>

          <div className="max-w-full [@media(max-height:500px)]:max-w-[calc(100%-276px)] flex justify-center">
            <CorruptionSelector
              activeIndex={activeIndex}
              onSelectIndex={selectIndex}
              onStep={stepCorruption}
              accentHex={accentHex}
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
          accentHex={accentHex}
        />
      </div>
    </section>
  );
};
