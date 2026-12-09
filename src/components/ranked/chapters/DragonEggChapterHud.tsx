import React from 'react';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import type { DragonEggViewMode } from '../dragon-egg/DragonEggChapter3D';
import { DRAGON_EGG_PLAYERS } from '../dragon-egg/dragonEggWorldData';

interface DragonEggChapterHudProps {
  isMaterialized: boolean;
  viewMode: DragonEggViewMode;
  onChangeViewMode: (view: DragonEggViewMode) => void;
  selectedPlayerIdx: number;
  onSelectPlayerIdx: (idx: number) => void;
  hidePlayers: boolean;
  onToggleHidePlayers: () => void;
  onReset: () => void;
  markerRefs: React.MutableRefObject<Array<HTMLSpanElement | null>>;
}

const VIEW_MODES: ReadonlyArray<{ id: DragonEggViewMode; label: string }> = [
  { id: 'exhibition', label: 'Exhibition' },
  { id: 'world', label: 'World' },
  { id: 'player', label: 'Player' },
];

const TICK_POSITIONS = [10, 20, 30, 40, 50, 60, 70, 80, 90] as const;

export const DragonEggChapterHud: React.FC<DragonEggChapterHudProps> = ({
  isMaterialized,
  viewMode,
  onChangeViewMode,
  selectedPlayerIdx,
  onSelectPlayerIdx,
  hidePlayers,
  onToggleHidePlayers,
  onReset,
  markerRefs,
}) => {
  return (
    <>
      {/* Minimal Header — Initially ONLY "DRAGON EGG / LOCATOR" */}
      <div className="pointer-events-none absolute top-[88px] lg:top-[76px] left-5 sm:left-8 lg:left-40 right-6 z-30">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-[0.06em] text-[#F2F4F8] uppercase leading-none">
            DRAGON EGG
          </h1>
          <p className="font-mono-tech text-xs sm:text-sm uppercase tracking-[0.28em] text-[#A4A8B8]">
            LOCATOR
          </p>
        </div>
      </div>

      {/* Materialized World Controls Dock (Locator Bar + Player + View + Hide Players + Reset) */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-5 px-4 sm:px-8 lg:pl-40 lg:pr-10 z-30 transition-all duration-300 ${
          isMaterialized
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
        aria-hidden={!isMaterialized}
      >
        <div className="pointer-events-auto mx-auto w-full max-w-[780px] bg-[#090A0E]/90 border border-white/[0.12] px-4 py-3.5 space-y-3">
          {/* Genuine Minecraft-Style Directional Locator Bar (60fps DOM-synced, zero coordinates) */}
          <div
            role="region"
            aria-label="Locator Bar"
            className="relative h-7 flex items-center select-none"
          >
            {/* Base track */}
            <div className="w-full h-[3px] bg-white/[0.16] relative">
              {/* Crisp Minecraft segment ticks */}
              {TICK_POSITIONS.map((pct) => (
                <span
                  key={pct}
                  aria-hidden="true"
                  className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 bg-white/30 ${
                    pct === 50 ? 'w-[2px] h-3.5 bg-white/55' : 'w-[1px] h-2'
                  }`}
                  style={{ left: `${pct}%` }}
                />
              ))}
            </div>

            {/* Live Simulated Player & Dragon Egg Waypoint Markers */}
            {DRAGON_EGG_PLAYERS.map((player, idx) => (
              <span
                key={player.id}
                ref={(el) => {
                  markerRefs.current[idx] = el;
                }}
                aria-label={
                  player.isCarrier
                    ? `${player.name} Dragon Egg Marker`
                    : `${player.name} Player Marker`
                }
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 will-change-transform pointer-events-none"
                style={{ left: '50%', opacity: 0 }}
              >
                {player.isCarrier ? (
                  <span
                    className="block w-3.5 h-3.5 rotate-45 border-[1.5px] border-[#F5F2F8] bg-[#A855F7]"
                    style={{
                      boxShadow: '0 0 10px rgba(192, 74, 232, 0.75)',
                    }}
                  />
                ) : (
                  <span
                    className="block w-2.5 h-2.5 border border-white/80"
                    style={{ backgroundColor: player.accentHex }}
                  />
                )}
              </span>
            ))}
          </div>

          {/* Single-Row Clean Controls: Player Selection · View Selection · Hide Players · Reset */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.08] font-mono-tech text-[11px] uppercase tracking-[0.12em]">
            {/* Player Selection */}
            <div className="flex items-center gap-1" role="group" aria-label="Player selection">
              {DRAGON_EGG_PLAYERS.map((player, idx) => {
                const selected = selectedPlayerIdx === idx;
                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => onSelectPlayerIdx(idx)}
                    aria-pressed={selected}
                    className={`min-h-[36px] px-2.5 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors rivalz-focus ${
                      selected
                        ? 'bg-white/[0.1] text-[#F5F2F8]'
                        : 'text-[#8D95A5] hover:text-[#E2E6EF]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block w-2 h-2 ${player.isCarrier ? 'rotate-45' : ''}`}
                      style={{ backgroundColor: player.accentHex }}
                    />
                    <span>{player.name}</span>
                  </button>
                );
              })}
            </div>

            {/* View Selection */}
            <div className="flex items-center gap-1" role="group" aria-label="View selection">
              {VIEW_MODES.map((mode) => {
                const selected = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onChangeViewMode(mode.id)}
                    aria-pressed={selected}
                    className={`min-h-[36px] px-2.5 whitespace-nowrap shrink-0 transition-colors rivalz-focus ${
                      selected
                        ? 'text-[#F2BC45] border-b-2 border-[#F2BC45]'
                        : 'text-[#8D95A5] hover:text-[#E2E6EF] border-b-2 border-transparent'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>

            {/* Hide Players + Reset */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleHidePlayers}
                aria-pressed={hidePlayers}
                className={`min-h-[36px] px-2.5 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors rivalz-focus ${
                  hidePlayers
                    ? 'bg-white/[0.1] text-[#F5F2F8]'
                    : 'text-[#8D95A5] hover:text-[#E2E6EF]'
                }`}
              >
                {hidePlayers ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>Hide Players</span>
              </button>

              <button
                type="button"
                onClick={onReset}
                aria-label="Reset Dragon Egg locator demonstration"
                className="min-h-[36px] px-2.5 flex items-center gap-1.5 whitespace-nowrap shrink-0 text-[#8D95A5] hover:text-[#F5F2F8] transition-colors rivalz-focus"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
