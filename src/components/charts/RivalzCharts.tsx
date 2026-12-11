import React, { useMemo, useState } from 'react';
import type { ActivityHeatmapCell, EloHistoryPoint } from '../../types/rivalzCore';
import {
  formatIsoDateShort,
  formatIsoDateTime,
  formatPlaytimeSeconds,
} from '../../utils/security';

interface EloProgressionChartProps {
  points: EloHistoryPoint[];
  accentHex?: string;
  label?: string;
}

export const EloProgressionChart: React.FC<EloProgressionChartProps> = ({
  points,
  accentHex = '#8429E8',
  label = 'Recorded ELO History',
}) => {
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('all');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const filteredPoints = useMemo(() => {
    const sorted = [...points].sort(
      (a, b) => new Date(a.timestampIso).getTime() - new Date(b.timestampIso).getTime(),
    );
    if (range === 'all' || sorted.length === 0) return sorted;
    const latestMs = new Date(sorted[sorted.length - 1].timestampIso).getTime();
    const cutoff = latestMs - (range === '7d' ? 7 : 30) * 86_400_000;
    const slice = sorted.filter((p) => new Date(p.timestampIso).getTime() >= cutoff);
    return slice.length > 0 ? slice : sorted;
  }, [points, range]);

  const width = 720;
  const height = 240;
  const padX = 44;
  const padY = 24;

  const geometry = useMemo(() => {
    if (filteredPoints.length === 0) return null;
    const values = filteredPoints.map((p) => p.elo);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(20, maxVal - minVal);
    const lo = Math.floor(minVal - span * 0.12);
    const hi = Math.ceil(maxVal + span * 0.12);

    const coords = filteredPoints.map((p, idx) => {
      const t =
        filteredPoints.length === 1
          ? 0.5
          : idx / Math.max(1, filteredPoints.length - 1);
      const x = padX + t * (width - padX * 2);
      const y =
        height - padY - ((p.elo - lo) / Math.max(1, hi - lo)) * (height - padY * 2);
      return { x, y, point: p };
    });

    const pathD = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    return { coords, pathD, lo, hi };
  }, [filteredPoints]);

  const activePoint =
    hoverIdx !== null && geometry?.coords[hoverIdx]
      ? geometry.coords[hoverIdx]
      : geometry?.coords[geometry.coords.length - 1] ?? null;

  return (
    <div className="border border-white/10 bg-[#0B0910] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h3 className="font-tight text-sm font-bold uppercase tracking-wider text-white">
            {label}
          </h3>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
            Displays verified recorded match snapshots only (no interpolated values)
          </p>
        </div>

        <div className="flex border border-white/10 bg-[#121018] font-mono text-[11px]">
          {(['7d', '30d', 'all'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRange(r);
                setHoverIdx(null);
              }}
              className={`px-3 py-1.5 uppercase transition ${
                range === r
                  ? 'bg-purple-700/40 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {r === 'all' ? 'All' : r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {!geometry ? (
        <div className="flex h-48 items-center justify-center font-mono text-xs uppercase tracking-[0.16em] text-zinc-500">
          No recorded ELO snapshots yet
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${label} chart with ${filteredPoints.length} recorded snapshots`}
            className="h-56 w-full overflow-visible"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = height - padY - frac * (height - padY * 2);
              const val = Math.round(geometry.lo + frac * (geometry.hi - geometry.lo));
              return (
                <g key={frac}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="1"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#71717A"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Polyline across verified snapshots */}
            {geometry.coords.length > 1 && (
              <path
                d={geometry.pathD}
                fill="none"
                stroke={accentHex}
                strokeWidth="2.2"
              />
            )}

            {/* Recorded Data Nodes + Promotion / Demotion Indicators */}
            {geometry.coords.map((c, idx) => {
              const isHover = activePoint?.point.timestampIso === c.point.timestampIso;
              const isPromo = c.point.eventType === 'promotion';
              const isDemo = c.point.eventType === 'demotion';
              const fill = isPromo
                ? '#34D399'
                : isDemo
                  ? '#FB7185'
                  : isHover
                    ? '#FFFFFF'
                    : accentHex;
              return (
                <g key={`${c.point.timestampIso}-${idx}`}>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isHover ? 5.5 : isPromo || isDemo ? 4.5 : 3}
                    fill={fill}
                    stroke="#0B0910"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={14}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onClick={() => setHoverIdx(idx)}
                  />
                </g>
              );
            })}
          </svg>

          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-xs tabular-nums">
              <div className="flex items-center gap-3">
                <span className="font-bold text-white">
                  {activePoint.point.elo.toLocaleString('en-US')} ELO
                </span>
                {activePoint.point.delta !== null && (
                  <span
                    className={
                      activePoint.point.delta >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }
                  >
                    {activePoint.point.delta >= 0 ? '+' : ''}
                    {activePoint.point.delta}
                  </span>
                )}
                <span className="uppercase tracking-wider text-purple-300">
                  {activePoint.point.eventType}
                </span>
                {activePoint.point.note && (
                  <span className="text-zinc-400">· {activePoint.point.note}</span>
                )}
              </div>
              <span className="text-zinc-500">
                {formatIsoDateTime(activePoint.point.timestampIso)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface ActivityHeatmapChartProps {
  cells: ActivityHeatmapCell[];
  trackingStartedIso: string | null;
}

export const ActivityHeatmapChart: React.FC<ActivityHeatmapChartProps> = ({
  cells,
  trackingStartedIso,
}) => {
  const [selectedCell, setSelectedCell] = useState<ActivityHeatmapCell | null>(null);

  const sorted = useMemo(
    () => [...cells].sort((a, b) => a.dateIso.localeCompare(b.dateIso)),
    [cells],
  );

  const maxSec = useMemo(
    () => Math.max(3600, ...sorted.map((c) => c.activeSeconds)),
    [sorted],
  );

  return (
    <div className="border border-white/10 bg-[#0B0910] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h3 className="font-tight text-sm font-bold uppercase tracking-wider text-white">
            Recorded Active Playtime Calendar
          </h3>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
            Excludes AFK time · Tracking started:{' '}
            {formatIsoDateShort(trackingStartedIso)}
          </p>
        </div>

        {selectedCell && (
          <div className="font-mono text-xs text-zinc-200 tabular-nums">
            {formatIsoDateShort(selectedCell.dateIso)}: {formatPlaytimeSeconds(selectedCell.activeSeconds)} ({selectedCell.sessionsCount} sessions)
          </div>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="py-10 text-center font-mono text-xs uppercase tracking-[0.16em] text-zinc-500">
          No active session calendar records available yet
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {sorted.map((cell) => {
            const ratio = cell.activeSeconds / maxSec;
            const bg =
              cell.activeSeconds <= 0
                ? 'bg-[#14121C]'
                : ratio > 0.72
                  ? 'bg-purple-500'
                  : ratio > 0.44
                    ? 'bg-purple-700'
                    : ratio > 0.18
                      ? 'bg-purple-900'
                      : 'bg-purple-950/80';
            return (
              <button
                key={cell.dateIso}
                type="button"
                onMouseEnter={() => setSelectedCell(cell)}
                onFocus={() => setSelectedCell(cell)}
                aria-label={`${cell.dateIso}: ${formatPlaytimeSeconds(cell.activeSeconds)}`}
                className={`h-4 w-4 border border-white/10 transition hover:border-white/50 ${bg}`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

export interface ComparativeBarItem {
  id: string;
  label: string;
  value: number;
  formattedValue: string;
  subLabel?: string;
  iconUrl?: string;
}

export const ComparativeBarChart: React.FC<{
  title: string;
  items: ComparativeBarItem[];
  accentHex?: string;
}> = ({ title, items, accentHex = '#8429E8' }) => {
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="border border-white/10 bg-[#0B0910] p-5">
      <h3 className="border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="py-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
          No recorded metrics available
        </p>
      ) : (
        <div className="mt-4 space-y-3 tabular-nums">
          {items.map((item) => {
            const pct = Math.max(4, Math.min(100, (item.value / maxVal) * 100));
            return (
              <div key={item.id}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2 truncate font-semibold text-zinc-200">
                    {item.iconUrl && (
                      <img
                        src={item.iconUrl}
                        alt=""
                        loading="lazy"
                        className="h-4 w-4 shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 font-mono text-zinc-300">
                    {item.formattedValue}
                  </span>
                </div>
                {item.subLabel && (
                  <p className="font-mono text-[10px] text-zinc-500">
                    {item.subLabel}
                  </p>
                )}
                <div className="mt-1.5 h-1.5 w-full bg-white/10">
                  <div
                    className="h-full"
                    style={{ width: `${pct}%`, backgroundColor: accentHex }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
