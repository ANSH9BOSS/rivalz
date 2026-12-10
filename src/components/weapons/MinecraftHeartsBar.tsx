import React from 'react';

interface MinecraftHeartsBarProps {
  healthHp: number;
  maxHealthHp: number;
  absorptionHp?: number;
  witherCrashActive?: boolean;
  label?: string;
  compact?: boolean;
}

const HeartSvg: React.FC<{
  fill: 'full' | 'half' | 'empty';
  variant: 'red' | 'gold' | 'wither';
  size?: number;
}> = ({ fill, variant, size = 14 }) => {
  const fillColor =
    variant === 'gold'
      ? '#F7C948'
      : variant === 'wither'
        ? '#584B59'
        : '#D92B3A';
  const highlightColor =
    variant === 'gold'
      ? '#FFF2A6'
      : variant === 'wither'
        ? '#87768A'
        : '#FF7884';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 9 9"
      className="shrink-0"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {/* Classic Minecraft 9x9 pixel heart outline */}
      <path
        d="M1 1h2v1h1v1h1V2h1V1h2v1h1v3H8v1H7v1H6v1H5v1H4V8H3V7H2V6H1V5H0V2h1V1z"
        fill="#0D0C12"
      />
      {/* Inner empty socket */}
      <path
        d="M1 2h2v1h1v1h1V3h1V2h2v3H7v1H6v1H5v1H4V7H3V6H2V5H1V2z"
        fill="#24202B"
      />
      {fill === 'full' && (
        <>
          <path
            d="M1 2h2v1h1v1h1V3h1V2h2v3H7v1H6v1H5v1H4V7H3V6H2V5H1V2z"
            fill={fillColor}
          />
          <rect x="2" y="2" width="1" height="1" fill={highlightColor} />
        </>
      )}
      {fill === 'half' && (
        <>
          <path
            d="M1 2h2v1h1v1h0.5v4H4V7H3V6H2V5H1V2z"
            fill={fillColor}
          />
          <rect x="2" y="2" width="1" height="1" fill={highlightColor} />
        </>
      )}
    </svg>
  );
};

export const MinecraftHeartsBar: React.FC<MinecraftHeartsBarProps> = ({
  healthHp,
  maxHealthHp,
  absorptionHp = 0,
  witherCrashActive = false,
  label,
  compact = false,
}) => {
  const baseHeartSlots = Math.max(1, Math.ceil(maxHealthHp / 2));
  const absorptionSlots = Math.max(0, Math.ceil(absorptionHp / 2));
  const heartSize = compact ? 11 : 13;

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.16em] text-[#A29CAA]">
          <span className="truncate">{label}</span>
          <span className="text-[#ECE9E3]">
            {Math.max(0, healthHp).toFixed(healthHp % 1 === 0 ? 0 : 1)} / {maxHealthHp} HP
            {absorptionHp > 0 ? ` (+${absorptionHp})` : ''}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-[2px]">
        {Array.from({ length: baseHeartSlots }).map((_, idx) => {
          const heartHp = healthHp - idx * 2;
          const state: 'full' | 'half' | 'empty' =
            heartHp >= 1.5 ? 'full' : heartHp >= 0.4 ? 'half' : 'empty';
          return (
            <HeartSvg
              key={`hp-${idx}`}
              fill={state}
              variant={witherCrashActive ? 'wither' : 'red'}
              size={heartSize}
            />
          );
        })}
        {Array.from({ length: absorptionSlots }).map((_, idx) => {
          const abHp = absorptionHp - idx * 2;
          const state: 'full' | 'half' | 'empty' =
            abHp >= 1.5 ? 'full' : abHp >= 0.4 ? 'half' : 'empty';
          return (
            <HeartSvg
              key={`ab-${idx}`}
              fill={state}
              variant="gold"
              size={heartSize}
            />
          );
        })}
      </div>
    </div>
  );
};
