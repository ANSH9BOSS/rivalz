import React from 'react';
import {
  WATT_STATES,
  getWattState,
  type WattLevel,
} from '../../../data/corruptionRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';

interface IntegratedWattControllerProps {
  wattLevel: WattLevel;
  accentHex: string;
  onSelectWatt: (level: WattLevel) => void;
  onSimulateKill: () => void;
  onSimulateDeath: () => void;
  onReset: () => void;
  onJumpUnlock: () => void;
  compact?: boolean;
}

export const IntegratedWattController: React.FC<IntegratedWattControllerProps> = ({
  wattLevel,
  accentHex,
  onSelectWatt,
  onSimulateKill,
  onSimulateDeath,
  onReset,
  onJumpUnlock,
  compact = false,
}) => {
  const { playSfx } = useAudio();
  const state = getWattState(wattLevel);

  const polarityColor =
    state.tone === 'negative'
      ? state.level === -3
        ? '#EF4444'
        : '#F97316'
      : state.tone === 'neutral'
        ? '#E2E8F0'
        : accentHex;

  const statusLabel =
    state.level === -3
      ? 'Critical · Passive Off'
      : state.tone === 'negative'
        ? `${state.negativeCount} Negative${state.negativeCount > 1 ? 's' : ''}`
        : state.tone === 'neutral'
          ? 'Neutral · Locked'
          : state.activeUnlocked
            ? '/ability1 Unlocked'
            : 'Charging · Locked';

  return (
    <aside
      aria-label="Watt power state controller"
      className={`pointer-events-auto select-none ${
        compact ? 'w-full bg-[#050507]/85 border border-white/[0.1] rounded-md p-2.5' : 'w-full'
      }`}
    >
      {/* Header Label + Small Signed Value */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#9A95A8]">
            Watt Meter
          </div>
          <div className="mt-1 flex items-center gap-2.5">
            <img
              src={state.iconPath}
              alt={state.label}
              width={20}
              height={20}
              className="w-5 h-5 object-contain pixel-art shrink-0"
            />
            <span
              className="font-display text-3xl xl:text-4xl font-bold leading-none tabular-nums"
              style={{ color: polarityColor }}
            >
              {state.shortLabel}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div
            className="font-mono-tech text-[11px] font-medium whitespace-nowrap"
            style={{ color: polarityColor }}
          >
            {statusLabel}
          </div>
          <div className="mt-0.5 font-mono-tech text-[10px] text-[#8E8B98]">
            Passive: {state.passiveEnabled ? 'On' : 'Off'}
          </div>
        </div>
      </div>

      {/* Segmented 9-Bar Watt Indicator (-3 .. +5 clickable directly) */}
      <div
        role="group"
        aria-label="Segmented Watt indicator from -3 to +5"
        className="mt-3 grid grid-cols-9 gap-1"
      >
        {WATT_STATES.map((spec) => {
          const isCurrent = spec.level === state.level;
          const isFilled = spec.level <= state.level;
          const isUnlockPoint = spec.level === 2;
          const barColor =
            spec.level < 0
              ? spec.level === -3
                ? '#EF4444'
                : '#F97316'
              : spec.level === 0
                ? '#E2E8F0'
                : accentHex;

          return (
            <button
              key={spec.level}
              type="button"
              onClick={() => {
                playSfx('click');
                onSelectWatt(spec.level);
              }}
              onMouseEnter={() => playSfx('hover')}
              aria-label={spec.label}
              aria-pressed={isCurrent}
              title={spec.label}
              className="group flex flex-col items-center gap-1 py-1 rounded-sm transition-transform hover:scale-105 rivalz-focus"
            >
              <span
                className="w-full rounded-[2px] transition-all duration-200"
                style={{
                  height: isCurrent ? 14 : 10,
                  backgroundColor: isFilled
                    ? barColor
                    : isUnlockPoint
                      ? 'rgba(255,255,255,0.2)'
                      : 'rgba(255,255,255,0.1)',
                  opacity: isFilled ? (isCurrent ? 1 : 0.72) : 0.45,
                  boxShadow: isCurrent ? `0 0 10px ${barColor}` : 'none',
                }}
              />
              <span
                className={`font-mono-tech text-[9px] leading-none tabular-nums ${
                  isCurrent
                    ? 'text-white font-semibold'
                    : 'text-[#8E8B98] group-hover:text-white'
                }`}
              >
                {spec.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Watt Simulation Controls: Default, Kill, Death, Unlock */}
      <div className="mt-3 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => {
            playSfx('click');
            onReset();
          }}
          aria-pressed={wattLevel === -1}
          title="Default starting level (-1 Watt)"
          className="min-h-[34px] px-1.5 py-1 rounded border border-white/[0.12] bg-[#08080C]/80 hover:border-white/30 text-[10px] font-mono-tech text-[#D2CEDD] hover:text-white whitespace-nowrap transition-colors rivalz-focus"
        >
          Default
        </button>

        <button
          type="button"
          onClick={() => {
            playSfx('click');
            onSimulateKill();
          }}
          disabled={wattLevel >= 5}
          title="Simulate Kill (+1 Watt)"
          className="min-h-[34px] px-1.5 py-1 rounded border border-white/[0.14] bg-[#08080C]/80 hover:border-white/30 disabled:opacity-40 text-[10px] font-mono-tech text-white whitespace-nowrap transition-colors rivalz-focus"
        >
          Kill +1
        </button>

        <button
          type="button"
          onClick={() => {
            playSfx('click');
            onSimulateDeath();
          }}
          disabled={wattLevel <= -3}
          title="Simulate Death (-1 Watt)"
          className="min-h-[34px] px-1.5 py-1 rounded border border-white/[0.14] bg-[#08080C]/80 hover:border-white/30 disabled:opacity-40 text-[10px] font-mono-tech text-white whitespace-nowrap transition-colors rivalz-focus"
        >
          Death -1
        </button>

        <button
          type="button"
          onClick={() => {
            playSfx('click');
            onJumpUnlock();
          }}
          aria-pressed={wattLevel >= 2}
          title="Unlock /ability1 (+2 Watts)"
          className="min-h-[34px] px-1.5 py-1 rounded border text-[10px] font-mono-tech whitespace-nowrap transition-colors rivalz-focus"
          style={{
            borderColor: wattLevel >= 2 ? accentHex : 'rgba(255,255,255,0.14)',
            backgroundColor: wattLevel >= 2 ? `${accentHex}24` : 'rgba(8,8,12,0.8)',
            color: '#FFFFFF',
          }}
        >
          Unlock
        </button>
      </div>
    </aside>
  );
};
