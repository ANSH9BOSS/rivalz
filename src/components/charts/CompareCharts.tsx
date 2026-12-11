import React, { useMemo, useState } from 'react';
import type { EloHistoryPoint } from '../../types/rivalzCore';
import { formatIsoDateShort, formatPlaytimeSeconds } from '../../utils/security';

interface DualEloProgressionChartProps {
  leftName: string;
  rightName: string;
  leftPoints: EloHistoryPoint[];
  rightPoints: EloHistoryPoint[];
  leftHex?: string;
  rightHex?: string;
}

export const DualEloProgressionChart: React.FC<DualEloProgressionChartProps> = ({
  leftName,
  rightName,
  leftPoints,
  rightPoints,
  leftHex = '#A855F7',
  rightHex = '#F2BC45',
}) => {
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('all');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartData = useMemo(() => {
    const parseTs = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) ? t : 0;
    };

    const allLeft = [...leftPoints]
      .filter((p) => parseTs(p.timestampIso) > 0)
      .sort((a, b) => parseTs(a.timestampIso) - parseTs(b.timestampIso));
    const allRight = [...rightPoints]
      .filter((p) => parseTs(p.timestampIso) > 0)
      .sort((a, b) => parseTs(a.timestampIso) - parseTs(b.timestampIso));

    const maxTs = Math.max(
      allLeft[allLeft.length - 1] ? parseTs(allLeft[allLeft.length - 1].timestampIso) : 0,
      allRight[allRight.length - 1] ? parseTs(allRight[allRight.length - 1].timestampIso) : 0,
    );

    const cutoff =
      range === 'all' || maxTs === 0
        ? 0
        : maxTs - (range === '7d' ? 7 : 30) * 86_400_000;

    const lFilt = allLeft.filter((p) => parseTs(p.timestampIso) >= cutoff);
    const rFilt = allRight.filter((p) => parseTs(p.timestampIso) >= cutoff);
    const lUse = lFilt.length > 0 ? lFilt : allLeft;
    const rUse = rFilt.length > 0 ? rFilt : allRight;

    const combinedTimes = Array.from(
      new Set([
        ...lUse.map((p) => parseTs(p.timestampIso)),
        ...rUse.map((p) => parseTs(p.timestampIso)),
      ]),
    ).sort((a, b) => a - b);

    if (combinedTimes.length === 0) return null;

    const minTs = combinedTimes[0];
    const spanTs = Math.max(1, combinedTimes[combinedTimes.length - 1] - minTs);

    const allElos = [...lUse.map((p) => p.elo), ...rUse.map((p) => p.elo)];
    const minVal = Math.min(...allElos);
    const maxVal = Math.max(...allElos);
    const spanVal = Math.max(25, maxVal - minVal);
    const lo = Math.floor(minVal - spanVal * 0.14);
    const hi = Math.ceil(maxVal + spanVal * 0.14);

    const W = 740;
    const H = 250;
    const padX = 48;
    const padY = 24;

    const toCoord = (ts: number, elo: number) => {
      const tX = combinedTimes.length === 1 ? 0.5 : (ts - minTs) / spanTs;
      const x = padX + tX * (W - padX * 2);
      const y = H - padY - ((elo - lo) / Math.max(1, hi - lo)) * (H - padY * 2);
      return { x, y };
    };

    const leftCoords = lUse.map((p) => ({
      ...toCoord(parseTs(p.timestampIso), p.elo),
      ts: parseTs(p.timestampIso),
      point: p,
    }));
    const rightCoords = rUse.map((p) => ({
      ...toCoord(parseTs(p.timestampIso), p.elo),
      ts: parseTs(p.timestampIso),
      point: p,
    }));

    const buildPath = (coords: Array<{ x: number; y: number }>) =>
      coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');

    const slices = combinedTimes.map((ts) => {
      const x =
        padX +
        (combinedTimes.length === 1 ? 0.5 : (ts - minTs) / spanTs) * (W - padX * 2);
      // Nearest recorded snapshot at or before ts (no synthetic interpolation)
      const lNearest = [...leftCoords].reverse().find((c) => c.ts <= ts) ?? null;
      const rNearest = [...rightCoords].reverse().find((c) => c.ts <= ts) ?? null;
      return { ts, x, lNearest, rNearest };
    });

    return {
      W,
      H,
      padX,
      padY,
      lo,
      hi,
      leftCoords,
      rightCoords,
      leftPath: buildPath(leftCoords),
      rightPath: buildPath(rightCoords),
      slices,
    };
  }, [leftPoints, rightPoints, range]);

  const activeSlice =
    chartData && chartData.slices.length > 0
      ? chartData.slices[hoverIdx ?? chartData.slices.length - 1]
      : null;

  return (
    <div className="border border-white/10 bg-[#050408] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
            Overlaid ELO Progression
          </h3>
          <p className="mt-0.5 font-mono text-[10px] text-[#726E7C]">
            Verified recorded rating snapshots only (no interpolated values)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.12em]">
            <span className="flex items-center gap-1.5 text-white">
              <span className="h-2 w-2" style={{ backgroundColor: leftHex }} />
              {leftName}
            </span>
            <span className="flex items-center gap-1.5 text-white">
              <span className="h-2 w-2" style={{ backgroundColor: rightHex }} />
              {rightName}
            </span>
          </div>

          <div className="flex border border-white/15 bg-[#0B0911] font-mono text-[10px]">
            {(['7d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRange(r);
                  setHoverIdx(null);
                }}
                className={`min-h-[36px] px-3 uppercase transition-colors ${
                  range === r
                    ? 'bg-[#8429E8]/30 text-white'
                    : 'text-[#8E8B98] hover:text-white'
                }`}
              >
                {r === 'all' ? 'All' : r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!chartData ? (
        <div className="flex h-44 items-center justify-center font-mono text-xs uppercase tracking-[0.16em] text-[#726E7C]">
          No recorded ELO snapshots available for either rival yet
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <svg
            viewBox={`0 0 ${chartData.W} ${chartData.H}`}
            role="img"
            aria-label={`ELO progression comparison between ${leftName} and ${rightName}`}
            className="h-56 w-full overflow-visible"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y =
                chartData.H -
                chartData.padY -
                frac * (chartData.H - chartData.padY * 2);
              const val = Math.round(
                chartData.lo + frac * (chartData.hi - chartData.lo),
              );
              return (
                <g key={frac}>
                  <line
                    x1={chartData.padX}
                    y1={y}
                    x2={chartData.W - chartData.padX}
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                  />
                  <text
                    x={chartData.padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#726E7C"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {activeSlice && (
              <line
                x1={activeSlice.x}
                y1={chartData.padY}
                x2={activeSlice.x}
                y2={chartData.H - chartData.padY}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="3 3"
              />
            )}

            {chartData.leftCoords.length > 1 && (
              <path
                d={chartData.leftPath}
                fill="none"
                stroke={leftHex}
                strokeWidth="2.2"
              />
            )}
            {chartData.rightCoords.length > 1 && (
              <path
                d={chartData.rightPath}
                fill="none"
                stroke={rightHex}
                strokeWidth="2.2"
              />
            )}

            {chartData.leftCoords.map((c, i) => (
              <circle
                key={`l-${i}`}
                cx={c.x}
                cy={c.y}
                r={activeSlice?.lNearest?.ts === c.ts ? 5 : 2.8}
                fill={leftHex}
                stroke="#050408"
                strokeWidth="1.5"
              />
            ))}
            {chartData.rightCoords.map((c, i) => (
              <circle
                key={`r-${i}`}
                cx={c.x}
                cy={c.y}
                r={activeSlice?.rNearest?.ts === c.ts ? 5 : 2.8}
                fill={rightHex}
                stroke="#050408"
                strokeWidth="1.5"
              />
            ))}

            {chartData.slices.map((s, idx) => (
              <rect
                key={`hit-${s.ts}-${idx}`}
                x={s.x - 10}
                y={chartData.padY}
                width={20}
                height={chartData.H - chartData.padY * 2}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
                onClick={() => setHoverIdx(idx)}
              />
            ))}
          </svg>

          {activeSlice && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-xs tabular-nums">
              <div className="flex flex-wrap items-center gap-5">
                <span className="flex items-center gap-2 text-white">
                  <span className="h-2 w-2" style={{ backgroundColor: leftHex }} />
                  <span className="text-[#A4A0AC]">{leftName}:</span>
                  <strong>
                    {activeSlice.lNearest ? `${activeSlice.lNearest.point.elo} ELO` : '—'}
                  </strong>
                </span>
                <span className="flex items-center gap-2 text-white">
                  <span className="h-2 w-2" style={{ backgroundColor: rightHex }} />
                  <span className="text-[#A4A0AC]">{rightName}:</span>
                  <strong>
                    {activeSlice.rNearest ? `${activeSlice.rNearest.point.elo} ELO` : '—'}
                  </strong>
                </span>
              </div>
              <span className="text-[#726E7C]">
                {formatIsoDateShort(new Date(activeSlice.ts).toISOString())}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface DualActivityTimelineChartProps {
  leftName: string;
  rightName: string;
  leftDaily: Array<{ dateIso: string; activeSeconds: number }>;
  rightDaily: Array<{ dateIso: string; activeSeconds: number }>;
  leftHex?: string;
  rightHex?: string;
}

export const DualActivityTimelineChart: React.FC<
  DualActivityTimelineChartProps
> = ({
  leftName,
  rightName,
  leftDaily,
  rightDaily,
  leftHex = '#A855F7',
  rightHex = '#F2BC45',
}) => {
  const rows = useMemo(() => {
    const lMap = new Map(leftDaily.map((d) => [d.dateIso, d.activeSeconds]));
    const rMap = new Map(rightDaily.map((d) => [d.dateIso, d.activeSeconds]));
    const dates = Array.from(new Set([...lMap.keys(), ...rMap.keys()]))
      .sort()
      .slice(-14);
    const maxSec = Math.max(
      1,
      ...dates.map((d) => Math.max(lMap.get(d) ?? 0, rMap.get(d) ?? 0)),
    );
    return {
      dates: dates.map((d) => ({
        dateIso: d,
        leftSec: lMap.get(d) ?? 0,
        rightSec: rMap.get(d) ?? 0,
      })),
      maxSec,
    };
  }, [leftDaily, rightDaily]);

  return (
    <div className="border border-white/10 bg-[#050408] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
            Active Playtime Comparison (Recent Recorded Days)
          </h3>
          <p className="mt-0.5 font-mono text-[10px] text-[#726E7C]">
            Excludes AFK intervals · Compares daily active hours
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.12em]">
          <span className="flex items-center gap-1.5 text-white">
            <span className="h-2 w-2" style={{ backgroundColor: leftHex }} />
            {leftName}
          </span>
          <span className="flex items-center gap-1.5 text-white">
            <span className="h-2 w-2" style={{ backgroundColor: rightHex }} />
            {rightName}
          </span>
        </div>
      </div>

      {rows.dates.length === 0 ? (
        <div className="flex h-36 items-center justify-center font-mono text-xs uppercase tracking-[0.16em] text-[#726E7C]">
          No daily activity timeline buckets available yet
        </div>
      ) : (
        <div className="mt-4 space-y-2.5 tabular-nums">
          {rows.dates.map((r) => (
            <div key={r.dateIso} className="grid grid-cols-[78px_1fr] items-center gap-3 text-[11px]">
              <span className="font-mono text-[#726E7C]">
                {formatIsoDateShort(r.dateIso)}
              </span>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 bg-[#110F18]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, (r.leftSec / rows.maxSec) * 100)}%`,
                        backgroundColor: leftHex,
                      }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono text-[10px] text-[#D4D0DE]">
                    {r.leftSec > 0 ? formatPlaytimeSeconds(r.leftSec) : '0m'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2 flex-1 bg-[#110F18]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, (r.rightSec / rows.maxSec) * 100)}%`,
                        backgroundColor: rightHex,
                      }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono text-[10px] text-[#D4D0DE]">
                    {r.rightSec > 0 ? formatPlaytimeSeconds(r.rightSec) : '0m'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface DualWinLossComparisonChartProps {
  leftName: string;
  rightName: string;
  leftWins: number | null;
  leftLosses: number | null;
  rightWins: number | null;
  rightLosses: number | null;
  leftHex?: string;
  rightHex?: string;
}

export const DualWinLossComparisonChart: React.FC<
  DualWinLossComparisonChartProps
> = ({
  leftName,
  rightName,
  leftWins,
  leftLosses,
  rightWins,
  rightLosses,
  leftHex = '#A855F7',
  rightHex = '#F2BC45',
}) => {
  const sides = [
    { name: leftName, wins: leftWins, losses: leftLosses, hex: leftHex },
    { name: rightName, wins: rightWins, losses: rightLosses, hex: rightHex },
  ];

  return (
    <div className="border border-white/10 bg-[#050408] p-5">
      <div className="mb-4 border-b border-white/10 pb-3 font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
        Rated Win / Loss Record Split
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 tabular-nums">
        {sides.map((s) => {
          const w = s.wins ?? 0;
          const l = s.losses ?? 0;
          const total = w + l;
          const winPct = total > 0 ? (w / total) * 100 : 0;
          return (
            <div key={s.name} className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold uppercase tracking-wide text-white">
                  {s.name}
                </span>
                <span className="font-mono text-xs text-[#A4A0AC]">
                  {s.wins !== null || s.losses !== null
                    ? `${w}W · ${l}L (${total > 0 ? `${winPct.toFixed(1)}%` : '0%'})`
                    : '— Unavailable'}
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden bg-[#14111D]">
                {total > 0 && (
                  <>
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${winPct}%`, backgroundColor: s.hex }}
                    />
                    <div
                      className="h-full bg-rose-500/45 transition-all duration-300"
                      style={{ width: `${100 - winPct}%` }}
                    />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
