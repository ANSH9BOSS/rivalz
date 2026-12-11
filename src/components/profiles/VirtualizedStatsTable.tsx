import React, { useMemo, useRef, useState } from 'react';
import { ArrowUpDown, ChevronRight, Search, X } from 'lucide-react';
import type { PlayerItemStatRow, PlayerStatValue } from '../../types/rivalzCore';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
import {
  formatDistanceCm,
  formatIsoDateTime,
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
  const [inspectedStatKey, setInspectedStatKey] = useState<string | null>(null);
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
          s.statKey.toLowerCase().includes(q) ||
          (s.namespace?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => (sortDir === 'desc' ? b.value - a.value : a.value - b.value));
  }, [stats, query, category, sortDir]);

  const inspectedStat = useMemo(
    () =>
      inspectedStatKey
        ? filtered.find((s) => s.statKey === inspectedStatKey) ??
          stats.find((s) => s.statKey === inspectedStatKey) ??
          null
        : null,
    [inspectedStatKey, filtered, stats],
  );

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const visibleCount = VIEWPORT_ROWS + 4;
  const visibleSlice = filtered.slice(startIdx, startIdx + visibleCount);

  return (
    <div className="space-y-4">
      {/* Category Filter Strip */}
      {categories.length > 2 && (
        <div className="flex flex-wrap items-center gap-4 border-b border-white/[0.08] pb-2.5">
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setScrollTop(0);
                  if (containerRef.current) containerRef.current.scrollTop = 0;
                }}
                className={`relative pb-1 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors ${
                  active ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {cat === 'all' ? `All (${stats.length})` : cat.replace('_', ' ')}
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#8429E8]" />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-0 flex-1 basis-[200px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setScrollTop(0);
              if (containerRef.current) containerRef.current.scrollTop = 0;
            }}
            placeholder="Search any Minecraft block, mob, namespace, or statistic key..."
            aria-label="Search world statistics"
            className="min-h-[44px] w-full border border-white/15 bg-[#0D0B12] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          className="flex min-h-[44px] items-center gap-1.5 border border-white/15 bg-[#0D0B12] px-3 py-2 font-mono text-xs uppercase text-zinc-200 hover:border-purple-400"
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          {sortDir === 'desc' ? 'Highest' : 'Lowest'}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-white/10 bg-[#0B0910] p-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
          No matching recorded world statistics
        </div>
      ) : (
        <div className="border border-white/15 bg-[#09080E]">
          <div className="grid grid-cols-12 border-b border-white/10 bg-[#100E17] px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400 sm:px-4">
            <div className="col-span-7 sm:col-span-5">Statistic / Block / Mob</div>
            <div className="hidden sm:col-span-2 sm:block">Category</div>
            <div className="hidden sm:col-span-2 sm:block">Source</div>
            <div className="col-span-5 text-right sm:col-span-3">Recorded Value</div>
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
                const isSelected = inspectedStat?.statKey === stat.statKey;

                return (
                  <button
                    type="button"
                    key={stat.statKey}
                    onClick={() =>
                      setInspectedStatKey((prev) =>
                        prev === stat.statKey ? null : stat.statKey,
                      )
                    }
                    style={{
                      position: 'absolute',
                      top: `${top}px`,
                      left: 0,
                      right: 0,
                      height: `${ROW_HEIGHT}px`,
                    }}
                    className={`grid w-full grid-cols-12 items-center border-b border-white/5 px-3 text-left text-xs transition-colors hover:bg-white/[0.04] sm:px-4 ${
                      isSelected ? 'bg-white/[0.06]' : ''
                    }`}
                  >
                    <div className="col-span-7 flex min-w-0 items-center gap-2.5 sm:col-span-5 sm:gap-3">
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
                    <div className="hidden font-mono text-[11px] uppercase text-zinc-400 sm:col-span-2 sm:block">
                      {stat.category.replace('_', ' ')}
                    </div>
                    <div className="hidden font-mono text-[10px] uppercase tracking-wider text-zinc-500 sm:col-span-2 sm:block">
                      {sourceLabel}
                    </div>
                    <div className="col-span-5 flex items-center justify-end gap-2 font-mono tabular-nums sm:col-span-3">
                      <div className="min-w-0 text-right">
                        <div className="truncate font-semibold text-white">
                          {formatStatValue(stat)}
                        </div>
                        {hasSplit && (
                          <div className="hidden truncate text-[10px] text-zinc-500 sm:block">
                            Base {formatRawComponentValue(stat.importedBaselineValue!, stat.unit)} · Live{' '}
                            {formatRawComponentValue(stat.liveTrackedValue!, stat.unit)}
                          </div>
                        )}
                      </div>
                      <ChevronRight
                        className={`h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform ${
                          isSelected ? 'rotate-90 text-[#A855F7]' : ''
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {inspectedStat && (
            <div className="border-t border-white/15 bg-[#060509] p-4">
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <img
                    src={resolveItemSpriteUrl(
                      inspectedStat.itemId,
                      inspectedStat.iconPath,
                      inspectedStat.verifiedCustomAssetId,
                    )}
                    alt=""
                    className="h-7 w-7"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div>
                    <div className="font-tight text-sm font-bold text-white">
                      {inspectedStat.displayName}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500">
                      {inspectedStat.statKey}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedStatKey(null)}
                  aria-label="Close statistic inspection"
                  className="p-1 text-zinc-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-4 text-xs tabular-nums sm:grid-cols-5">
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Namespace
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-200">
                    {inspectedStat.namespace || 'minecraft'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Recorded Total
                  </dt>
                  <dd className="mt-0.5 font-mono font-bold text-white">
                    {formatStatValue(inspectedStat)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Imported Baseline
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-300">
                    {inspectedStat.importedBaselineValue !== undefined &&
                    inspectedStat.importedBaselineValue !== null
                      ? formatRawComponentValue(
                          inspectedStat.importedBaselineValue,
                          inspectedStat.unit,
                        )
                      : '0'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Live Bridge Delta
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#A855F7]">
                    {inspectedStat.liveTrackedValue !== undefined &&
                    inspectedStat.liveTrackedValue !== null
                      ? formatRawComponentValue(
                          inspectedStat.liveTrackedValue,
                          inspectedStat.unit,
                        )
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Last Updated
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-400">
                    {inspectedStat.updatedAtIso
                      ? formatIsoDateTime(inspectedStat.updatedAtIso)
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          )}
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
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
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

  const inspectedItem = useMemo(
    () =>
      inspectedItemId
        ? filtered.find((it) => it.itemId === inspectedItemId) ??
          items.find((it) => it.itemId === inspectedItemId) ??
          null
        : null,
    [inspectedItemId, filtered, items],
  );

  const totalHeight = filtered.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const visibleSlice = filtered.slice(startIdx, startIdx + VIEWPORT_ROWS + 4);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-0 flex-1 basis-[200px]">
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
            className="min-h-[44px] w-full border border-white/15 bg-[#0D0B12] py-2 pr-3 pl-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-500"
          />
        </div>

        <select
          aria-label="Sort item statistics by metric"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="min-h-[44px] border border-white/15 bg-[#0D0B12] px-3 py-2 font-mono text-xs uppercase text-zinc-200 outline-none"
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
          <div className="grid grid-cols-12 border-b border-white/10 bg-[#100E17] px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400 sm:px-4">
            <div className="col-span-6 sm:col-span-4">Item</div>
            <div className="col-span-3 text-right sm:col-span-2">Crafted</div>
            <div className="col-span-3 text-right sm:col-span-2">Used</div>
            <div className="hidden text-right sm:col-span-2 sm:block">Broken</div>
            <div className="hidden text-right sm:col-span-2 sm:block">Picked Up</div>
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
                const isSelected = inspectedItem?.itemId === item.itemId;
                return (
                  <button
                    type="button"
                    key={item.itemId}
                    onClick={() =>
                      setInspectedItemId((prev) =>
                        prev === item.itemId ? null : item.itemId,
                      )
                    }
                    style={{
                      position: 'absolute',
                      top: `${top}px`,
                      left: 0,
                      right: 0,
                      height: `${ROW_HEIGHT}px`,
                    }}
                    className={`grid w-full grid-cols-12 items-center border-b border-white/5 px-3 text-left text-xs transition-colors hover:bg-white/[0.04] tabular-nums sm:px-4 ${
                      isSelected ? 'bg-white/[0.06]' : ''
                    }`}
                  >
                    <div className="col-span-6 flex min-w-0 items-center gap-2.5 sm:col-span-4">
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
                    <div className="col-span-3 truncate text-right font-mono text-zinc-300 sm:col-span-2">
                      {formatNullableNumber(item.crafted)}
                    </div>
                    <div className="col-span-3 truncate text-right font-mono font-semibold text-white sm:col-span-2">
                      {formatNullableNumber(item.used)}
                    </div>
                    <div className="hidden text-right font-mono text-zinc-400 sm:col-span-2 sm:block">
                      {formatNullableNumber(item.broken)}
                    </div>
                    <div className="hidden text-right font-mono text-zinc-300 sm:col-span-2 sm:block">
                      {formatNullableNumber(item.pickedUp)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {inspectedItem && (
            <div className="border-t border-white/15 bg-[#060509] p-4">
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <img
                    src={resolveItemSpriteUrl(
                      inspectedItem.itemId,
                      inspectedItem.iconPath,
                      inspectedItem.verifiedCustomAssetId,
                    )}
                    alt=""
                    className="h-7 w-7"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div>
                    <div className="font-tight text-sm font-bold text-white">
                      {inspectedItem.displayName}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500">
                      {inspectedItem.itemId} · {inspectedItem.category}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedItemId(null)}
                  aria-label="Close item inspection"
                  className="p-1 text-zinc-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-4 text-xs tabular-nums sm:grid-cols-5">
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Crafted
                  </dt>
                  <dd className="mt-0.5 font-mono font-bold text-white">
                    {formatNullableNumber(inspectedItem.crafted)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Used
                  </dt>
                  <dd className="mt-0.5 font-mono font-bold text-white">
                    {formatNullableNumber(inspectedItem.used)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Broken
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-300">
                    {formatNullableNumber(inspectedItem.broken)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Picked Up
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-300">
                    {formatNullableNumber(inspectedItem.pickedUp)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Dropped
                  </dt>
                  <dd className="mt-0.5 font-mono text-zinc-400">
                    {formatNullableNumber(inspectedItem.dropped)}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
