import React, { useState } from 'react';
import { Info, Play, RotateCcw, X } from 'lucide-react';
import { HIERARCHY_HAMMER_SPEC } from '../../../data/rankedSmpRegistry';
import type {
  SimulationSnapshot,
  SimulationTimeScale,
} from '../../../engine/abilities/AbilitySimulationEngine';
import { PixelHeartIcon } from './HierarchyChapterHud';

export type HammerViewMode = 'inspect' | 'sentencing' | 'verdict' | 'smash' | 'skull';

interface HierarchyHammerChapterHudProps {
  viewMode: HammerViewMode;
  onChangeViewMode: (mode: HammerViewMode) => void;
  zoomDistance: number;
  onChangeZoom: (z: number) => void;
  snapshot: SimulationSnapshot;
  onActivateSentencing: (speed: number, missCooldown: boolean) => string;
  onPerformQualifyingAttack: (
    kind: 'mace_smash' | 'airborne_hit' | 'sentencing_hit',
    fallDistance: number,
    resistanceAmp: number | null,
  ) => string;
  onTriggerVerdictPreview: (resistanceAmp: number | null) => void;
  onTriggerExecutionSkull: () => void;
  onSetTimeScale: (scale: SimulationTimeScale) => void;
  onTogglePause: () => void;
  onResetSimulation: () => void;
}

const ABILITY_MODES: ReadonlyArray<{ id: HammerViewMode; label: string }> = [
  { id: 'inspect', label: 'Inspect' },
  { id: 'sentencing', label: 'Sentencing' },
  { id: 'verdict', label: 'Verdict' },
  { id: 'smash', label: 'Mace Smash' },
  { id: 'skull', label: 'Execution Skull' },
];

export const HierarchyHammerChapterHud: React.FC<HierarchyHammerChapterHudProps> = ({
  viewMode,
  onChangeViewMode,
  zoomDistance,
  onChangeZoom,
  snapshot,
  onActivateSentencing,
  onPerformQualifyingAttack,
  onTriggerVerdictPreview,
  onTriggerExecutionSkull,
  onSetTimeScale,
  onTogglePause,
  onResetSimulation,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [dashSpeed, setDashSpeed] = useState(1.0);
  const [missCooldown, setMissCooldown] = useState(false);
  const [fallDistance, setFallDistance] = useState(2.5);
  const [resistanceAmp, setResistanceAmp] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const verdictCooldownFrac = Math.min(
    1,
    snapshot.verdictCooldownTicks / HIERARCHY_HAMMER_SPEC.verdict.cooldownTicks,
  );
  const fallProtSec = snapshot.sentencingActiveTicks / 20;
  const smashQualifies =
    fallDistance >= HIERARCHY_HAMMER_SPEC.maceSmash.defaultMinFallDistanceBlocks;

  const targetHearts = snapshot.target.healthHp / 2;
  const totalHeartSlots = Math.min(20, Math.ceil(snapshot.target.maxHealthHp / 2));

  return (
    <>
      {/* TOP-LEFT STRICTLY MINIMAL WEAPON IDENTITY + DETAILS TOGGLE */}
      <div className="pointer-events-none absolute top-[98px] lg:top-[82px] left-4 sm:left-6 lg:left-40 right-4 z-30 flex items-start justify-between gap-4">
        <div className="pointer-events-auto space-y-1.5">
          <div className="flex items-center gap-2 font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#F2BC45]">
            <span>03 · Rank #1 Exclusive</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#E2E6EF] uppercase leading-none">
            Hierarchy Hammer
          </h1>

          <div className="flex items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8D95A5] hover:text-[#E2E6EF]"
            >
              <Info className="w-3.5 h-3.5" />
              <span>Enchantments & Rules</span>
            </button>

            {/* Sentencing fall-protection readout appears ONLY during Sentencing */}
            {viewMode === 'sentencing' && fallProtSec > 0 && (
              <span className="font-mono-tech text-[11px] text-[#F2BC45] tabular-nums">
                Fall Protection {fallProtSec.toFixed(1)}s
              </span>
            )}

            {notice && viewMode !== 'inspect' && (
              <span className="font-mono-tech text-[11px] text-[#E2E6EF]/85">
                {notice}
              </span>
            )}
          </div>

          {detailsOpen && (
            <div className="mt-2 pt-2 border-t border-white/[0.14] bg-[#06070A]/88 px-3 py-2 font-mono-tech text-[10px] space-y-1.5 max-w-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#F2BC45] uppercase tracking-[0.14em]">
                  Rank #1 Exclusive
                </span>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  aria-label="Close details"
                  className="text-[#8D95A5] hover:text-[#E2E6EF]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[#E2E6EF]">
                {HIERARCHY_HAMMER_SPEC.enchantments.join(' · ')}
              </p>
              <p className="text-[#8D95A5]">
                {HIERARCHY_HAMMER_SPEC.restrictions.join(' · ')}
              </p>
            </div>
          )}
        </div>

        {/* Target Pixel Hearts & 30s Verdict Cooldown Hairline Bar */}
        {viewMode !== 'inspect' && (
          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            <div className="flex flex-wrap justify-end gap-0.5 max-w-[200px]">
              {Array.from({ length: totalHeartSlots }).map((_, idx) => {
                const n = idx + 1;
                const st =
                  targetHearts >= n
                    ? 'full'
                    : targetHearts >= n - 0.5
                      ? 'half'
                      : 'empty';
                return <PixelHeartIcon key={idx} state={st} sizeClassName="w-3 h-3" />;
              })}
            </div>

            {snapshot.verdictCooldownTicks > 0 && (
              <div className="w-36 space-y-0.5">
                <div className="flex justify-between font-mono-tech text-[9px] uppercase tracking-[0.12em] text-[#8D95A5] tabular-nums">
                  <span>Cooldown</span>
                  <span>{(snapshot.verdictCooldownTicks / 20).toFixed(0)}s</span>
                </div>
                <div className="h-[2px] w-full bg-white/10">
                  <div
                    className="h-full bg-[#F2BC45] transition-all duration-100"
                    style={{ width: `${verdictCooldownFrac * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* BOTTOM FLOATING HAIRLINE ABILITY STAGE CONTROLS */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 px-4 sm:px-8 lg:pl-44 lg:pr-12 z-30">
        <div className="pointer-events-auto mx-auto w-full max-w-[880px] space-y-2.5">
          {/* Ability Selector + Separated Live (1.0x) vs Slow-Mo Replay (0.25x / 0.5x) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] pb-2">
            <div className="flex flex-wrap items-center gap-4">
              {ABILITY_MODES.map((m) => {
                const active = viewMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onChangeViewMode(m.id);
                      setNotice(null);
                    }}
                    className={`pb-1 font-mono-tech text-[11px] uppercase tracking-[0.14em] border-b transition-colors ${
                      active
                        ? 'border-[#F2BC45] text-[#F2BC45]'
                        : 'border-transparent text-[#8D95A5] hover:text-[#E2E6EF]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {viewMode !== 'inspect' && (
              <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#8D95A5]">
                <button
                  type="button"
                  onClick={() => onSetTimeScale(1.0)}
                  className={
                    snapshot.timeScale === 1.0
                      ? 'text-[#E2E6EF] underline underline-offset-4'
                      : 'opacity-60 hover:opacity-100'
                  }
                >
                  Live 1.0x
                </button>
                <span className="text-white/20">|</span>
                <span className="text-[9px] text-[#8D95A5]/75">Slow-Mo Replay:</span>
                {([0.5, 0.25] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => onSetTimeScale(sc)}
                    className={
                      snapshot.timeScale === sc
                        ? 'text-[#F2BC45] underline underline-offset-4'
                        : 'opacity-60 hover:opacity-100'
                    }
                  >
                    {sc}x
                  </button>
                ))}
                <span className="text-white/20">|</span>
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="hover:text-[#E2E6EF]"
                >
                  {snapshot.paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetSimulation();
                    setNotice(null);
                  }}
                  aria-label="Reset arena"
                  className="flex items-center gap-1 hover:text-[#E2E6EF]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            )}
          </div>

          {/* Active Mode Contextual Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 font-mono-tech text-xs">
            {viewMode === 'inspect' && (
              <div className="flex flex-wrap items-center justify-between w-full gap-4 text-[#8D95A5]">
                <span className="text-[11px]">Drag to orbit · Scroll to zoom</span>
                <label
                  data-cursor="zoom"
                  data-cursor-accent="#F2BC45"
                  className="flex items-center gap-2 text-[11px]"
                >
                  <span>Zoom</span>
                  <input
                    type="range"
                    min={2.2}
                    max={6.0}
                    step={0.1}
                    value={zoomDistance}
                    onChange={(e) => onChangeZoom(Number(e.target.value))}
                    data-cursor="zoom"
                    className="accent-[#F2BC45] w-24"
                  />
                </label>
              </div>
            )}

            {viewMode === 'sentencing' && (
              <>
                <div className="flex flex-wrap items-center gap-5 text-[#8D95A5]">
                  <label className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-[0.12em]">
                      Speed {dashSpeed.toFixed(1)}x
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={2.5}
                      step={0.1}
                      value={dashSpeed}
                      onChange={(e) => setDashSpeed(Number(e.target.value))}
                      className="accent-[#F2BC45] w-24"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[10px] uppercase cursor-pointer">
                    <input
                      type="checkbox"
                      checked={missCooldown}
                      onChange={(e) => setMissCooldown(e.target.checked)}
                      className="accent-[#F2BC45]"
                    />
                    <span>Miss 10s</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setNotice(onActivateSentencing(dashSpeed, missCooldown))
                  }
                  className="flex items-center gap-2 border border-[#F2BC45]/75 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#F2BC45] hover:bg-[#F2BC45] hover:text-[#07080B] transition-colors"
                >
                  <Play className="w-3 h-3" />
                  <span>Sentencing</span>
                </button>
              </>
            )}

            {viewMode === 'verdict' && (
              <>
                <div className="flex flex-wrap items-center gap-5 text-[#8D95A5]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-[0.12em] mr-1">
                      Combo
                    </span>
                    {[1, 2, 3, 4].map((dot) => (
                      <span
                        key={dot}
                        className={`w-2 h-2 rotate-45 border ${
                          snapshot.comboHits >= dot
                            ? 'bg-[#F2BC45] border-[#F2BC45]'
                            : 'border-white/30'
                        }`}
                      />
                    ))}
                  </div>
                  <select
                    aria-label="Resistance"
                    value={resistanceAmp === null ? 'none' : String(resistanceAmp)}
                    onChange={(e) =>
                      setResistanceAmp(
                        e.target.value === 'none' ? null : Number(e.target.value),
                      )
                    }
                    className="bg-transparent border-b border-white/25 text-[#E2E6EF] py-0.5 text-[11px] focus:outline-none"
                  >
                    <option value="none" className="bg-[#090B10]">No Resistance (40 HP)</option>
                    <option value="0" className="bg-[#090B10]">Resistance I (32 HP)</option>
                    <option value="1" className="bg-[#090B10]">Resistance II (24 HP)</option>
                    <option value="2" className="bg-[#090B10]">Resistance III (16 HP)</option>
                    <option value="3" className="bg-[#090B10]">Resistance IV (8 HP)</option>
                  </select>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setNotice(
                        onPerformQualifyingAttack('airborne_hit', fallDistance, resistanceAmp),
                      )
                    }
                    className="border border-white/25 px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#E2E6EF] hover:border-[#F2BC45]"
                  >
                    Qualifying Hit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTriggerVerdictPreview(resistanceAmp);
                      setNotice('Verdict active');
                    }}
                    className="border border-[#F2BC45]/75 px-3.5 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#F2BC45] hover:bg-[#F2BC45] hover:text-[#07080B]"
                  >
                    Verdict
                  </button>
                </div>
              </>
            )}

            {viewMode === 'smash' && (
              <>
                <div className="flex items-center gap-4 text-[#8D95A5]">
                  <label className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-[0.12em]">
                      Fall {fallDistance.toFixed(1)}m
                    </span>
                    <input
                      type="range"
                      min={0.5}
                      max={8.0}
                      step={0.5}
                      value={fallDistance}
                      onChange={(e) => setFallDistance(Number(e.target.value))}
                      className="accent-[#F2BC45] w-24"
                    />
                  </label>
                  <span
                    className={`text-[10px] uppercase ${
                      smashQualifies ? 'text-[#F2BC45]' : 'text-[#8D95A5]'
                    }`}
                  >
                    {smashQualifies ? '≥ 1.5m' : '< 1.5m'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setNotice(
                      onPerformQualifyingAttack('mace_smash', fallDistance, resistanceAmp),
                    )
                  }
                  className="border border-[#F2BC45]/75 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#F2BC45] hover:bg-[#F2BC45] hover:text-[#07080B]"
                >
                  Mace Smash
                </button>
              </>
            )}

            {viewMode === 'skull' && (
              <>
                <span className="text-[11px] text-[#8D95A5]">
                  5s Execution Skull
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onTriggerExecutionSkull();
                    setNotice('5s Skull active');
                  }}
                  className="border border-white/30 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#E2E6EF] hover:border-[#F2BC45] hover:text-[#F2BC45]"
                >
                  Play (5s)
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
