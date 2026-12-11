import React, { useMemo, useRef, useState } from 'react';
import { Search, ArrowUpDown } from 'lucide-react';
import type { PlayerItemStatRow, PlayerStatValue } from '../../types/rivalzCore';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
import {
  formatDistanceCm,
  formatNullableNumber,
  formatPlaytimeSeconds,
  sanitizeSafeAssetUrl,
} from '../../utils/security';

const ROW_HEIGHT = 54;
const VIEWPORT_ROWS = 10;

function formatStatValue(stat: PlayerStatValue): string {
  if (stat.unit === 'cm') return formatDistanceCm(stat.value);
  if (stat.unit === 'ticks') return formatPlaytimeSeconds(Math.round(stat.value / 20));
  if (stat.unit === 'damage') return `${formatNullableNumber(stat.value / 10, 1)} HP`;
  return formatNullableNumber(stat.value);
}

function formatRawComponentValue(value: number, unit: PlayerStatValue['unit']): string {
  if (unit === 'cm') return formatDistanceCm(value);
  if (unit === 'ticks') return formatPlaytimeSeconds(Math.round(value / 20));
  if (unit === 'damage') return `${formatNullableNumber(value / 10, 1)} HP`;
  return formatNullableNumber(value);
}

function resolveItemSpriteUrl(
  itemId: string,
  iconPath: string | null,
  customAssetId?: string | null,
): string {
  const safePath = sanitizeSafeAssetUrl(iconPath);
  if (safePath) return safePath;
  if (customAssetId) {
    const asset = minecraftAssetEngine.getAsset(customAssetId);
    if (asset?.dataUrl) return asset.dataUrl;
  }
  return minecraftAssetEngine.getSpriteUrl(itemId);
}

export const VirtualizedWorldStatsTable: React.FC<{
  stats: PlayerStatValue[];
}> = ({ stats }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    stats.forEach((s) => set.add(s.category));
    return ['all', ...Array.from(set).sort()];
  }, [stats]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stats
      .filter((s) => {
        if (category !== 'all' && s.category !== category) return false;
        if (!q) return true;
        return (
          s.displayName.toLowerCase().includes(q) ||
          s.itemId.toLowerCase().includes(q) ||
          s.statKey.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (sortDir === 'desc' ? b.value - a.value : a.value - b.value));
  }, [stats, query, category, sortDir]);

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const visibleCount = VIEWPORT_ROWS + 4;
  const visibleSlice = filtered.slice(startIdx, startIdx + visibleCount);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setScrollTop(0);
              if (containerRef.current) containerRef.current.scrollTop = 0;
            }}
            placeholder="Search any Minecraft block, mob, or custom statistic..."
            aria-label="Search world statistics"
            className="w-full border border-white/15 bg-[#0D0B12] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter world statistic category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setScrollTop(0);
            }}
            className="border border-white/15 bg-[#0D0B12] px-3 py-2 font-mono text-xs uppercase text-zinc-200 outline-none"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat.replace('_', ' ')}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            className="flex items-center gap-1.5 border border-white/15 bg-[#0D0B12] px-3 py-2 font-mono text-xs uppercase text-zinc-200 hover:border-purple-400"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {sortDir === 'desc' ? 'Highest' : 'Lowest'}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-white/10 bg-[#0B0910] p-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
          No matching recorded world statistics
        </div>
      ) : (
        <div className="border border-white/15 bg-[#09080E]">
          <div className="grid grid-cols-12 border-b border-white/10 bg-[#100E17] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
            <div className="col-span-5">Statistic / Block / Mob</div>
            <div className="col-span-2">Category</div>
            <div className="col-span-2">Source</div>
            <div className="col-span-3 text-right">Recorded Value</div>
          </div>

          <div
            ref={containerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            style={{ height: `${Math.min(totalHeight, ROW_HEIGHT * VIEWPORT_ROWS)}px` }}
            className="overflow-y-auto"
          >
            <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
              {visibleSlice.map((stat, idx) => {
                const top = (startIdx + idx) * ROW_HEIGHT;
                const spriteUrl = resolveItemSpriteUrl(
                  stat.itemId,
                  stat.iconPath,
                  stat.verifiedCustomAssetId,
                );
                const hasSplit =
                  stat.importedBaselineValue !== undefined &&
                  stat.importedBaselineValue !== null &&
                  stat.liveTrackedValue !== undefined &&
                  stat.liveTrackedValue !== null;
                const sourceLabel = stat.isHistoricalBaseline
                  ? stat.liveTrackedValue && stat.liveTrackedValue > 0
                    ? 'Baseline + Live'
                    : 'Historical Baseline'
                  : 'Live Bridge';

                return (
                  <div
                    key={stat.statKey}
                    style={{
                      position: 'absolute',
                      top: `${top}px`,
                      left: 0,
                      right: 0,
                      height: `${ROW_HEIGHT}px`,
                    }}
                    className="grid grid-cols-12 items-center border-b border-white/5 px-4 text-xs hover:bg-white/[0.03]"
                  >
                    <div className="col-span-5 flex min-w-0 items-center gap-3">
                      <img
                        src={spriteUrl}
                        alt=""
                        loading="lazy"
                        className="h-6 w-6 shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-zinc-100">
                          {stat.displayName}
                        </div>
                        <div className="truncate font-mono text-[10px] text-zinc-500">
                          {stat.itemId}
                        </div>
                      </div>
                    </div>
                    <div className="col-span-2 font-mono text-[11px] uppercase text-zinc-400">
                      {stat.category.replace('_', ' ')}
                    </div>
                    <div className="col-span-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      {sourceLabel}
                    </div>
                    <div className="col-span-3 text-right font-mono tabular-nums">
                      <div className="font-semibold text-white">
                        {formatStatValue(stat)}
                      </div>
                      {hasSplit && (
                        <div className="truncate text-[10px] text-zinc-500">
                          Base {formatRawComponentValue(stat.importedBaselineValue!, stat.unit)} · Live{' '}
                          {formatRawComponentValue(stat.liveTrackedValue!, stat.unit)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const VirtualizedItemStatsTable: React.FC<{
  items: PlayerItemStatRow[];
}> = ({ items }) => {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'used' | 'crafted' | 'broken' | 'pickedUp'>('used');
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((it) => {
        if (!q) return true;
        return (
          it.displayName.toLowerCase().includes(q) ||
          it.itemId.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b[sortBy] ?? -1) - (a[sortBy] ?? -1));
  }, [items, query, sortBy]);

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const visibleSlice = filtered.slice(startIdx, startIdx + VIEWPORT_ROWS + 4);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setScrollTop(0);
              if (containerRef.current) containerRef.current.scrollTop = 0;
            }}
            placeholder="Search any Minecraft item, potion, weapon, or block..."
            aria-label="Search item statistics"
            className="w-full border border-white/15 bg-[#0D0B12] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-500"
          />
        </div>

        <select
          aria-label="Sort item statistics by metric"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="border border-white/15 bg-[#0D0B12] px-3 py-2 font-mono text-xs uppercase text-zinc-200 outline-none"
        >
          <option value="used">Sort by Used</option>
          <option value="crafted">Sort by Crafted</option>
          <option value="pickedUp">Sort by Picked Up</option>
          <option value="broken">Sort by Broken</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-white/10 bg-[#0B0910] p-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
          No matching item statistics recorded
        </div>
      ) : (
        <div className="border border-white/15 bg-[#09080E]">
          <div className="grid grid-cols-12 border-b border-white/10 bg-[#100E17] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
            <div className="col-span-4">Item</div>
            <div className="col-span-2 text-right">Crafted</div>
            <div className="col-span-2 text-right">Used</div>
            <div className="col-span-2 text-right">Broken</div>
            <div className="col-span-2 text-right">Picked Up</div>
          </div>

          <div
            ref={containerRef}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            style={{ height: `${Math.min(totalHeight, ROW_HEIGHT * VIEWPORT_ROWS)}px` }}
            className="overflow-y-auto"
          >
            <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
              {visibleSlice.map((item, idx) => {
                const top = (startIdx + idx) * ROW_HEIGHT;
                const spriteUrl = resolveItemSpriteUrl(
                  item.itemId,
                  item.iconPath,
                  item.verifiedCustomAssetId,
                );
                return (
                  <div
                    key={item.itemId}
                    style={{
                      position: 'absolute',
                      top: `${top}px`,
                      left: 0,
                      right: 0,
                      height: `${ROW_HEIGHT}px`,
                    }}
                    className="grid grid-cols-12 items-center border-b border-white/5 px-4 text-xs hover:bg-white/[0.03] tabular-nums"
                  >
                    <div className="col-span-4 flex min-w-0 items-center gap-2.5">
                      <img
                        src={spriteUrl}
                        alt=""
                        loading="lazy"
                        className="h-6 w-6 shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <span className="truncate font-semibold text-zinc-100">
                        {item.displayName}
                      </span>
                    </div>
                    <div className="col-span-2 text-right font-mono text-zinc-300">
                      {formatNullableNumber(item.crafted)}
                    </div>
                    <div className="col-span-2 text-right font-mono text-white font-semibold">
                      {formatNullableNumber(item.used)}
                    </div>
                    <div className="col-span-2 text-right font-mono text-zinc-400">
                      {formatNullableNumber(item.broken)}
                    </div>
                    <div className="col-span-2 text-right font-mono text-zinc-300">
                      {formatNullableNumber(item.pickedUp)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
