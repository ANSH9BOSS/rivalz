import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  GitCompare,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Share2,
  Shield,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ApiMeta,
  CombatEncounterSummary,
  DivisionDefinition,
  GlobalSearchResults,
  PlayerComparisonBundle,
  PlayerProfileFull,
  PlayerSkinContract,
  RegisteredPlayerSummary,
  RegisteredTeamSummary,
  TeamBannerSpec,
  TeamComparisonBundle,
  TeamMemberProfileRef,
  TeamProfileFull,
} from '../types/rivalzCore';
import type { CharacterPoseMode } from '../engine/minecraft/MinecraftSkinEngine';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import {
  DualCompareStage3D,
  type DualCompareStageHandle,
} from '../components/minecraft/DualCompareStage3D';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import {
  formatIsoDateShort,
  formatIsoDateTime,
  formatNullableNumber,
  formatPlaytimeSeconds,
  sanitizeCompareMode,
  sanitizeDisplayText,
  sanitizeIdentifier,
} from '../utils/security';
import { setRouteSeo } from '../utils/seo';
import {
  downloadPlayerVersusPoster,
  downloadTeamVersusPoster,
} from '../utils/sharePosterGenerator';

const CompareChartsLazy = lazy(() =>
  import('../components/charts/CompareCharts').then((m) => ({
    default: ({
      leftName,
      rightName,
      leftEloHistory,
      rightEloHistory,
      leftDaily,
      rightDaily,
      leftWins,
      leftLosses,
      rightWins,
      rightLosses,
      leftHex,
      rightHex,
    }: {
      leftName: string;
      rightName: string;
      leftEloHistory: PlayerProfileFull['elo']['history'];
      rightEloHistory: PlayerProfileFull['elo']['history'];
      leftDaily: Array<{ dateIso: string; activeSeconds: number }>;
      rightDaily: Array<{ dateIso: string; activeSeconds: number }>;
      leftWins: number | null;
      leftLosses: number | null;
      rightWins: number | null;
      rightLosses: number | null;
      leftHex: string;
      rightHex: string;
    }) => (
      <div className="space-y-6">
        <m.DualEloProgressionChart
          leftName={leftName}
          rightName={rightName}
          leftPoints={leftEloHistory}
          rightPoints={rightEloHistory}
          leftHex={leftHex}
          rightHex={rightHex}
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <m.DualWinLossComparisonChart
            leftName={leftName}
            rightName={rightName}
            leftWins={leftWins}
            leftLosses={leftLosses}
            rightWins={rightWins}
            rightLosses={rightLosses}
            leftHex={leftHex}
            rightHex={rightHex}
          />
          <m.DualActivityTimelineChart
            leftName={leftName}
            rightName={rightName}
            leftDaily={leftDaily}
            rightDaily={rightDaily}
            leftHex={leftHex}
            rightHex={rightHex}
          />
        </div>
      </div>
    ),
  })),
);

const RECENT_PLAYERS_KEY = 'rivalz.nexus.recent_players.v1';
const RECENT_TEAMS_KEY = 'rivalz.nexus.recent_teams.v1';

interface RecentPlayerRef {
  id: string;
  label: string;
  elo: number | null;
  online: boolean;
  skin: PlayerSkinContract;
}

interface RecentTeamRef {
  id: string;
  label: string;
  tag: string | null;
  elo: number | null;
  banner: TeamBannerSpec | null;
}

function readRecentList<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed.slice(0, 6) as T[]) : [];
  } catch {
    return [];
  }
}

function writeRecentItem<T extends { id: string }>(
  key: string,
  item: T,
): T[] {
  const existing = readRecentList<T>(key).filter(
    (x) => x && typeof x.id === 'string' && x.id.toLowerCase() !== item.id.toLowerCase(),
  );
  const next = [item, ...existing].slice(0, 6);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

interface StatBarMetric {
  label: string;
  leftVal: number | null;
  rightVal: number | null;
  leftFormatted: string;
  rightFormatted: string;
  unit?: string;
  polarity?: 'higher' | 'neutral';
}

const ComparativeStatDeltaBars: React.FC<{
  leftName: string;
  rightName: string;
  leftHex?: string;
  rightHex?: string;
  metrics: StatBarMetric[];
}> = ({
  leftName,
  rightName,
  leftHex = '#A855F7',
  rightHex = '#F2BC45',
  metrics,
}) => (
  <div className="border border-white/10 bg-[#050408] p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8E8B98]">
        Comparative Stat-Delta Breakdown
      </div>
      <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.14em]">
        <span className="flex items-center gap-1.5 text-white">
          <span
            className="inline-block h-2 w-2"
            style={{ backgroundColor: leftHex }}
          />
          {leftName}
        </span>
        <span className="flex items-center gap-1.5 text-white">
          <span
            className="inline-block h-2 w-2"
            style={{ backgroundColor: rightHex }}
          />
          {rightName}
        </span>
      </div>
    </div>

    <div className="space-y-4 tabular-nums">
      {metrics.map((m) => {
        const lNum = m.leftVal ?? 0;
        const rNum = m.rightVal ?? 0;
        const bothAvailable = m.leftVal !== null && m.rightVal !== null;
        const maxVal = Math.max(Math.abs(lNum), Math.abs(rNum), 1);
        const lPct =
          m.leftVal !== null ? Math.min(100, (Math.abs(lNum) / maxVal) * 100) : 0;
        const rPct =
          m.rightVal !== null ? Math.min(100, (Math.abs(rNum) / maxVal) * 100) : 0;
        const diff = bothAvailable ? lNum - rNum : null;
        const leaderLabel =
          diff === null
            ? 'Unavailable'
            : diff === 0
              ? 'Even'
              : m.polarity === 'neutral'
                ? `Delta ${Number.isInteger(Math.abs(diff)) ? Math.abs(diff).toLocaleString() : Math.abs(diff).toFixed(2)}${m.unit ? ` ${m.unit}` : ''}`
                : diff > 0
                  ? `${leftName} +${Number.isInteger(diff) ? diff.toLocaleString() : diff.toFixed(2)}${m.unit ? ` ${m.unit}` : ''}`
                  : `${rightName} +${Number.isInteger(Math.abs(diff)) ? Math.abs(diff).toLocaleString() : Math.abs(diff).toFixed(2)}${m.unit ? ` ${m.unit}` : ''}`;

        return (
          <div key={m.label} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-medium text-[#E2E0E8]">{m.label}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
                {leaderLabel}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-right font-mono text-[11px] font-bold text-white sm:w-20 sm:text-xs">
                  {m.leftFormatted}
                </span>
                <div className="flex h-2.5 flex-1 justify-end bg-[#110F18]">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${lPct}%`,
                      backgroundColor: leftHex,
                      opacity:
                        m.polarity !== 'neutral' && diff !== null && diff < 0
                          ? 0.42
                          : 0.92,
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex h-2.5 flex-1 justify-start bg-[#110F18]">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${rPct}%`,
                      backgroundColor: rightHex,
                      opacity:
                        m.polarity !== 'neutral' && diff !== null && diff > 0
                          ? 0.42
                          : 0.92,
                    }}
                  />
                </div>
                <span className="w-16 shrink-0 font-mono text-[11px] font-bold text-white sm:w-20 sm:text-xs">
                  {m.rightFormatted}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

function resolveDirectoryDivision(
  rating: number | null,
  explicit: DivisionDefinition | null | undefined,
  divisions: DivisionDefinition[],
): DivisionDefinition | null {
  if (explicit) return explicit;
  if (rating === null || divisions.length === 0) return null;
  const sorted = [...divisions].sort((a, b) => a.minElo - b.minElo);
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const d = sorted[i];
    if (rating >= d.minElo && (d.maxElo === null || rating <= d.maxElo)) {
      return d;
    }
  }
  return null;
}

interface SelectorChoice {
  id: string;
  name: string;
  meta: string;
  subMeta?: string | null;
  divisionName?: string | null;
  divisionHex?: string | null;
  online?: boolean;
  skin?: PlayerSkinContract;
  banner?: TeamBannerSpec | null;
}

const EntitySelectorBox: React.FC<{
  mode: 'players' | 'teams';
  slotLabel: string;
  accentHex: string;
  selectedId: string;
  oppositeId: string;
  selectedLabel: string;
  selectedSubline?: string;
  selectedSkin?: PlayerSkinContract | null;
  selectedBanner?: TeamBannerSpec | null;
  directoryPlayers: RegisteredPlayerSummary[];
  directoryTeams: RegisteredTeamSummary[];
  directoryTotal: number;
  directoryLoading: boolean;
  directoryHasMore: boolean;
  directoryLoadingMore: boolean;
  divisions: DivisionDefinition[];
  teamNameById: Map<string, string>;
  recentPlayers: RecentPlayerRef[];
  recentTeams: RecentTeamRef[];
  onLoadMore: () => void;
  onPickId: (id: string) => void;
  onClear: () => void;
}> = ({
  mode,
  slotLabel,
  accentHex,
  selectedId,
  oppositeId,
  selectedLabel,
  selectedSubline,
  selectedSkin,
  selectedBanner,
  directoryPlayers,
  directoryTeams,
  directoryTotal,
  directoryLoading,
  directoryHasMore,
  directoryLoadingMore,
  divisions,
  teamNameById,
  recentPlayers,
  recentTeams,
  onLoadMore,
  onPickId,
  onClear,
}) => {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GlobalSearchResults | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults(null);
      setSearching(false);
      return;
    }
    const ctrl = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      void rivalzApiClient.searchGlobal(trimmed, ctrl.signal).then((res) => {
        if (ctrl.signal.aborted) return;
        setSearching(false);
        if (res.ok && res.data) {
          setResults(res.data);
        }
      });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  const queryTrimmed = q.trim().toLowerCase();

  const choices: SelectorChoice[] = useMemo(() => {
    if (queryTrimmed) {
      if (mode === 'players') {
        const merged = new Map<string, SelectorChoice>();
        for (const p of results?.players ?? []) {
          const div = resolveDirectoryDivision(p.playerElo, null, divisions);
          merged.set(p.uuid.toLowerCase(), {
            id: p.uuid,
            name: p.username,
            online: p.online,
            skin: p.skin,
            divisionName: div?.shortName ?? div?.name ?? null,
            divisionHex: div?.accentHex ?? null,
            subMeta: p.teamName || null,
            meta:
              p.playerElo !== null
                ? `${p.playerElo} ELO`
                : p.activePlaytimeSeconds !== null
                  ? formatPlaytimeSeconds(p.activePlaytimeSeconds)
                  : 'Unranked',
          });
        }
        for (const p of directoryPlayers) {
          const key = p.uuid.toLowerCase();
          if (merged.has(key)) continue;
          const resolvedTeam =
            p.currentTeamName ||
            (p.currentTeamId ? teamNameById.get(p.currentTeamId.toLowerCase()) ?? p.currentTeamId : null);
          if (
            p.username.toLowerCase().includes(queryTrimmed) ||
            p.uuid.toLowerCase().includes(queryTrimmed) ||
            (resolvedTeam && resolvedTeam.toLowerCase().includes(queryTrimmed))
          ) {
            const div = resolveDirectoryDivision(p.rating, p.division, divisions);
            merged.set(key, {
              id: p.uuid,
              name: p.username,
              online: p.online,
              skin: p.skin,
              divisionName: div?.shortName ?? div?.name ?? null,
              divisionHex: div?.accentHex ?? null,
              subMeta: resolvedTeam,
              meta:
                p.rating !== null
                  ? `${p.rating} ELO`
                  : p.activePlaytimeSeconds !== null
                    ? formatPlaytimeSeconds(p.activePlaytimeSeconds)
                    : 'Unranked',
            });
          }
        }
        return Array.from(merged.values());
      }

      const merged = new Map<string, SelectorChoice>();
      for (const t of results?.teams ?? []) {
        const div = resolveDirectoryDivision(t.teamElo, null, divisions);
        merged.set(t.id.toLowerCase(), {
          id: t.id,
          name: t.tag ? `[${t.tag}] ${t.name}` : t.name,
          banner: t.banner,
          divisionName: div?.shortName ?? div?.name ?? null,
          divisionHex: div?.accentHex ?? null,
          subMeta: `${t.memberCount} members`,
          meta: t.teamElo !== null ? `${t.teamElo} ELO` : `${t.memberCount} mem`,
        });
      }
      for (const t of directoryTeams) {
        const key = t.id.toLowerCase();
        if (merged.has(key)) continue;
        if (
          t.name.toLowerCase().includes(queryTrimmed) ||
          (t.tag && t.tag.toLowerCase().includes(queryTrimmed)) ||
          (t.leaderUsername && t.leaderUsername.toLowerCase().includes(queryTrimmed))
        ) {
          const div = resolveDirectoryDivision(t.teamElo, t.division, divisions);
          merged.set(key, {
            id: t.id,
            name: t.tag ? `[${t.tag}] ${t.name}` : t.name,
            banner: t.banner,
            divisionName: div?.shortName ?? div?.name ?? null,
            divisionHex: div?.accentHex ?? null,
            subMeta: t.leaderUsername ? `Owner ${t.leaderUsername} · ${t.memberCount} mem` : `${t.memberCount} members`,
            meta: t.teamElo !== null ? `${t.teamElo} ELO` : `${t.memberCount} mem`,
          });
        }
      }
      return Array.from(merged.values());
    }

    if (mode === 'players') {
      return directoryPlayers.map((p) => {
        const resolvedTeam =
          p.currentTeamName ||
          (p.currentTeamId ? teamNameById.get(p.currentTeamId.toLowerCase()) ?? p.currentTeamId : null);
        const div = resolveDirectoryDivision(p.rating, p.division, divisions);
        return {
          id: p.uuid,
          name: p.username,
          online: p.online,
          skin: p.skin,
          divisionName: div?.shortName ?? div?.name ?? null,
          divisionHex: div?.accentHex ?? null,
          subMeta: resolvedTeam,
          meta:
            p.rating !== null
              ? `${p.rating} ELO`
              : p.activePlaytimeSeconds !== null
                ? formatPlaytimeSeconds(p.activePlaytimeSeconds)
                : 'Unranked',
        };
      });
    }

    return directoryTeams.map((t) => {
      const div = resolveDirectoryDivision(t.teamElo, t.division, divisions);
      return {
        id: t.id,
        name: t.tag ? `[${t.tag}] ${t.name}` : t.name,
        banner: t.banner,
        divisionName: div?.shortName ?? div?.name ?? null,
        divisionHex: div?.accentHex ?? null,
        subMeta: t.leaderUsername
          ? `Owner ${t.leaderUsername} · ${t.memberCount} mem`
          : `${t.memberCount} members`,
        meta: t.teamElo !== null ? `${t.teamElo} ELO` : `${t.memberCount} mem`,
      };
    });
  }, [
    directoryPlayers,
    directoryTeams,
    divisions,
    mode,
    queryTrimmed,
    results,
    teamNameById,
  ]);

  const recentItems = mode === 'players' ? recentPlayers : recentTeams;
  const loadedCount =
    mode === 'players' ? directoryPlayers.length : directoryTeams.length;

  return (
    <div
      className="border border-white/10 bg-[#050408] p-4"
      style={{ borderTop: `2px solid ${accentHex}` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {mode === 'players' && selectedSkin && (
            <MinecraftHeadAvatar
              skin={selectedSkin}
              sizePx={38}
              alt={selectedLabel}
            />
          )}
          {mode === 'teams' && selectedBanner && (
            <MinecraftBannerView
              banner={selectedBanner}
              widthPx={22}
              heightPx={42}
              alt={selectedLabel}
            />
          )}
          <div className="min-w-0">
            <div
              className="font-mono text-[10px] uppercase tracking-[0.2em]"
              style={{ color: accentHex }}
            >
              {slotLabel}
            </div>
            <div className="mt-0.5 truncate font-display text-xl font-bold uppercase tracking-tight text-white">
              {selectedLabel ||
                `Select ${mode === 'players' ? 'Player' : 'Team'}`}
            </div>
            {selectedSubline && (
              <div className="truncate font-mono text-[10px] text-[#8E8B98]">
                {selectedSubline}
              </div>
            )}
          </div>
        </div>

        {selectedId && (
          <button
            type="button"
            onClick={onClear}
            aria-label={`Clear ${slotLabel}`}
            className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center border border-white/10 bg-[#0B0911] text-[#8E8B98] transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#726E7C]" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Filter ${mode === 'players' ? 'IGN, UUID, or team' : 'team name, tag, or owner'}...`}
          className="min-h-[42px] w-full border border-white/10 bg-[#0B0911] py-2 pr-8 pl-8 text-xs text-white placeholder-[#726E7C] outline-none focus:border-[#8429E8]"
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ('');
              setResults(null);
            }}
            aria-label="Clear filter"
            className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-[#726E7C] hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {!q.trim() && recentItems.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#726E7C]">
            Recent:
          </span>
          {recentItems.slice(0, 4).map((item) => {
            const isOpposite =
              oppositeId &&
              item.id.toLowerCase() === oppositeId.toLowerCase();
            return (
              <button
                key={item.id}
                type="button"
                disabled={Boolean(isOpposite)}
                onClick={() => onPickId(item.id)}
                className="inline-flex min-h-[30px] items-center gap-1.5 border border-white/10 bg-[#0B0911] px-2 py-1 font-mono text-[10px] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {'skin' in item && item.skin && (
                  <MinecraftHeadAvatar
                    skin={item.skin}
                    sizePx={14}
                    alt={item.label}
                  />
                )}
                <span className="max-w-[90px] truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between px-0.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[#726E7C]">
        <span>
          {q.trim()
            ? searching
              ? 'Searching...'
              : `${choices.length} match${choices.length === 1 ? '' : 'es'}`
            : directoryLoading && loadedCount === 0
              ? `Loading ${mode} directory...`
              : `${mode === 'players' ? 'Players' : 'Teams'} Directory · ${loadedCount}${directoryTotal > loadedCount ? ` of ${directoryTotal}` : ''}`}
        </span>
        {!q.trim() && loadedCount > 0 && (
          <span className="text-[#8E8B98]">Scroll to browse</span>
        )}
      </div>

      {choices.length > 0 ? (
        <div className="mt-1.5 border border-white/10 bg-[#030206]">
          <ul className="max-h-64 divide-y divide-white/[0.06] overflow-y-auto">
            {choices.map((c) => {
              const isDuplicate =
                oppositeId && c.id.toLowerCase() === oppositeId.toLowerCase();
              const isActive =
                selectedId && c.id.toLowerCase() === selectedId.toLowerCase();
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={Boolean(isDuplicate)}
                    onClick={() => {
                      if (isDuplicate) return;
                      onPickId(c.id);
                      setQ('');
                      setResults(null);
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-[#8429E8]/15 disabled:cursor-not-allowed disabled:opacity-40 ${
                      isActive ? 'bg-[#8429E8]/20' : ''
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {c.skin && (
                        <MinecraftHeadAvatar
                          skin={c.skin}
                          sizePx={24}
                          alt={c.name}
                        />
                      )}
                      {c.banner && (
                        <MinecraftBannerView
                          banner={c.banner}
                          widthPx={14}
                          heightPx={26}
                          alt={c.name}
                        />
                      )}
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-white">
                            {c.name}
                          </span>
                          {c.online && (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                              title="Online"
                            />
                          )}
                        </span>
                        {c.subMeta && (
                          <span className="block truncate font-mono text-[10px] text-[#726E7C]">
                            {c.subMeta}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end font-mono text-[10.5px] tabular-nums">
                      <span className={isActive ? 'text-white' : 'text-[#C8C4D4]'}>
                        {isDuplicate
                          ? 'Opposite Slot'
                          : isActive
                            ? 'Selected'
                            : c.meta}
                      </span>
                      {c.divisionName && !isDuplicate && (
                        <span
                          className="text-[9px] uppercase tracking-[0.12em]"
                          style={{ color: c.divisionHex || '#8E8B98' }}
                        >
                          {c.divisionName}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!q.trim() && directoryHasMore && (
            <button
              type="button"
              disabled={directoryLoadingMore}
              onClick={onLoadMore}
              className="flex min-h-[38px] w-full items-center justify-center border-t border-white/10 bg-[#08060D] px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#C8C4D4] transition-colors hover:bg-[#8429E8]/15 hover:text-white disabled:opacity-50"
            >
              {directoryLoadingMore
                ? 'Loading more...'
                : `Load More (${Math.max(0, directoryTotal - loadedCount)} remaining)`}
            </button>
          )}
        </div>
      ) : (
        !directoryLoading &&
        !searching && (
          <div className="mt-1.5 border border-white/10 bg-[#030206] px-3 py-4 text-center font-mono text-[10.5px] text-[#726E7C]">
            {q.trim()
              ? `No matching ${mode} found for "${q.trim()}".`
              : `No registered ${mode} currently listed by Rivalz Core.`}
          </div>
        )
      )}
    </div>
  );
};

interface MatrixRow {
  category: string;
  label: string;
  leftVal: string;
  rightVal: string;
  rawLeft?: number | null;
  rawRight?: number | null;
  polarity?: 'higher' | 'neutral';
}

export const ComparePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigateWithTransition } = useRouteTransition();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const stageRef = useRef<DualCompareStageHandle>(null);

  const mode = sanitizeCompareMode(searchParams.get('mode'));
  const leftId = sanitizeIdentifier(searchParams.get('a') || '');
  const rightId = sanitizeIdentifier(searchParams.get('b') || '');

  // Restore preserved comparison selection if user opens /compare directly
  useEffect(() => {
    if (!searchParams.get('a') && !searchParams.get('b')) {
      const saved = preservedStateRef.current;
      if (saved.compareLeftId || saved.compareRightId) {
        const next: Record<string, string> = { mode: saved.compareMode };
        if (saved.compareLeftId) next.a = saved.compareLeftId;
        if (saved.compareRightId) next.b = saved.compareRightId;
        setSearchParams(next, { replace: true });
      }
    }
  }, [searchParams, preservedStateRef, setSearchParams]);

  // Persist current comparison selection in CinematicDirectorContext
  useEffect(() => {
    updatePreservedState({
      compareMode: mode,
      compareLeftId: leftId,
      compareRightId: rightId,
    });
  }, [mode, leftId, rightId, updatePreservedState]);

  const [pose, setPose] = useState<CharacterPoseMode>('combat_pose');
  const [zoomFactor, setZoomFactor] = useState(1);
  const [focusSide, setFocusSide] = useState<'both' | 'left' | 'right'>('both');
  const [fullscreenStage, setFullscreenStage] = useState(false);
  const [showAllRosters, setShowAllRosters] = useState(false);
  const [statFilter, setStatFilter] = useState('');
  const [statCategory, setStatCategory] = useState('all');
  const [copiedLink, setCopiedLink] = useState(false);
  const [exportingPoster, setExportingPoster] = useState(false);

  const [playerCmp, setPlayerCmp] = useState<PlayerComparisonBundle | null>(null);
  const [teamCmp, setTeamCmp] = useState<TeamComparisonBundle | null>(null);
  const [divisions, setDivisions] = useState<DivisionDefinition[]>([]);
  const [directoryPlayers, setDirectoryPlayers] = useState<RegisteredPlayerSummary[]>([]);
  const [directoryPlayersTotal, setDirectoryPlayersTotal] = useState(0);
  const [directoryPlayersLoading, setDirectoryPlayersLoading] = useState(true);
  const [directoryPlayersLoadingMore, setDirectoryPlayersLoadingMore] = useState(false);

  const [directoryTeams, setDirectoryTeams] = useState<RegisteredTeamSummary[]>([]);
  const [directoryTeamsTotal, setDirectoryTeamsTotal] = useState(0);
  const [directoryTeamsLoading, setDirectoryTeamsLoading] = useState(true);
  const [directoryTeamsLoadingMore, setDirectoryTeamsLoadingMore] = useState(false);

  const [recentPlayers, setRecentPlayers] = useState<RecentPlayerRef[]>(() =>
    readRecentList<RecentPlayerRef>(RECENT_PLAYERS_KEY),
  );
  const [recentTeams, setRecentTeams] = useState<RecentTeamRef[]>(() =>
    readRecentList<RecentTeamRef>(RECENT_TEAMS_KEY),
  );

  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'ready' | 'loading' | 'unavailable' | 'stale'
  >('ready');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const title =
      mode === 'players' && playerCmp
        ? `${playerCmp.left.username} vs ${playerCmp.right.username} — Rivalz SMP`
        : mode === 'teams' && teamCmp
          ? `${teamCmp.left.name} vs ${teamCmp.right.name} — Rivalz SMP`
          : 'Rivalz Nexus · Player & Team Comparison';
    setRouteSeo({
      title,
      description:
        'Side-by-side 3D competitive comparison of Rivalz SMP players and teams with verified ELO trajectories and head-to-head encounter history.',
      canonicalPath: '/compare',
    });
  }, [mode, playerCmp, teamCmp]);

  useEffect(() => {
    const ctrl = new AbortController();
    setDirectoryPlayersLoading(true);
    setDirectoryTeamsLoading(true);
    void Promise.allSettled([
      rivalzApiClient.getPlayersList('', 25, 0, ctrl.signal),
      rivalzApiClient.getTeamsList('', true, 25, 0, ctrl.signal),
      rivalzApiClient.getCompetitiveConfig(ctrl.signal),
    ]).then(([pRes, tRes, cfgRes]) => {
      if (ctrl.signal.aborted) return;
      if (pRes.status === 'fulfilled' && pRes.value.ok && pRes.value.data) {
        setDirectoryPlayers(pRes.value.data.items);
        setDirectoryPlayersTotal(pRes.value.data.total);
      }
      setDirectoryPlayersLoading(false);

      if (tRes.status === 'fulfilled' && tRes.value.ok && tRes.value.data) {
        setDirectoryTeams(tRes.value.data.items);
        setDirectoryTeamsTotal(tRes.value.data.total);
      }
      setDirectoryTeamsLoading(false);

      if (cfgRes.status === 'fulfilled' && cfgRes.value.ok && cfgRes.value.data) {
        setDivisions(cfgRes.value.data.divisions);
      }
    });
    return () => ctrl.abort();
  }, []);

  const handleLoadMorePlayers = useCallback(async () => {
    if (directoryPlayersLoadingMore) return;
    setDirectoryPlayersLoadingMore(true);
    try {
      const res = await rivalzApiClient.getPlayersList('', 25, directoryPlayers.length);
      if (res.ok && res.data) {
        setDirectoryPlayersTotal(res.data.total);
        setDirectoryPlayers((prev) => {
          const seen = new Set(prev.map((p) => p.uuid.toLowerCase()));
          const next = [...prev];
          for (const item of res.data!.items) {
            if (!seen.has(item.uuid.toLowerCase())) {
              seen.add(item.uuid.toLowerCase());
              next.push(item);
            }
          }
          return next;
        });
      }
    } finally {
      setDirectoryPlayersLoadingMore(false);
    }
  }, [directoryPlayers.length, directoryPlayersLoadingMore]);

  const handleLoadMoreTeams = useCallback(async () => {
    if (directoryTeamsLoadingMore) return;
    setDirectoryTeamsLoadingMore(true);
    try {
      const res = await rivalzApiClient.getTeamsList('', true, 25, directoryTeams.length);
      if (res.ok && res.data) {
        setDirectoryTeamsTotal(res.data.total);
        setDirectoryTeams((prev) => {
          const seen = new Set(prev.map((t) => t.id.toLowerCase()));
          const next = [...prev];
          for (const item of res.data!.items) {
            if (!seen.has(item.id.toLowerCase())) {
              seen.add(item.id.toLowerCase());
              next.push(item);
            }
          }
          return next;
        });
      }
    } finally {
      setDirectoryTeamsLoadingMore(false);
    }
  }, [directoryTeams.length, directoryTeamsLoadingMore]);

  const teamNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of directoryTeams) {
      map.set(t.id.toLowerCase(), t.tag ? `[${t.tag}] ${t.name}` : t.name);
    }
    return map;
  }, [directoryTeams]);

  const duplicateSelection =
    Boolean(leftId) &&
    Boolean(rightId) &&
    leftId.toLowerCase() === rightId.toLowerCase();

  const runComparison = useCallback(
    async (signal?: AbortSignal) => {
      if (!leftId || !rightId) {
        setPlayerCmp(null);
        setTeamCmp(null);
        setErrorMsg(null);
        setStatus('ready');
        return;
      }
      if (duplicateSelection) {
        setPlayerCmp(null);
        setTeamCmp(null);
        setErrorMsg('Cannot select the same competitor on both sides.');
        setStatus('ready');
        return;
      }
      setStatus('loading');
      setErrorMsg(null);

      if (mode === 'players') {
        const res = await rivalzApiClient.comparePlayers(leftId, rightId, signal);
        if (signal?.aborted) return;
        setMeta(res.meta);
        if (res.ok && res.data) {
          setPlayerCmp(res.data);
          setTeamCmp(null);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);
          let nextRecent = writeRecentItem<RecentPlayerRef>(RECENT_PLAYERS_KEY, {
            id: res.data.right.uuid,
            label: res.data.right.username,
            elo: res.data.right.elo.current,
            online: res.data.right.online,
            skin: res.data.right.skin,
          });
          nextRecent = writeRecentItem<RecentPlayerRef>(RECENT_PLAYERS_KEY, {
            id: res.data.left.uuid,
            label: res.data.left.username,
            elo: res.data.left.elo.current,
            online: res.data.left.online,
            skin: res.data.left.skin,
          });
          setRecentPlayers(nextRecent);
        } else {
          setPlayerCmp(null);
          setStatus('unavailable');
          setErrorMsg(res.errorMessage);
        }
      } else {
        const res = await rivalzApiClient.compareTeams(leftId, rightId, signal);
        if (signal?.aborted) return;
        setMeta(res.meta);
        if (res.ok && res.data) {
          const base = res.data;
          setTeamCmp(base);
          setPlayerCmp(null);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);

          let nextRecent = writeRecentItem<RecentTeamRef>(RECENT_TEAMS_KEY, {
            id: base.right.id,
            label: base.right.name,
            tag: base.right.tag,
            elo: base.right.teamElo,
            banner: base.right.banner,
          });
          nextRecent = writeRecentItem<RecentTeamRef>(RECENT_TEAMS_KEY, {
            id: base.left.id,
            label: base.left.name,
            tag: base.left.tag,
            elo: base.left.teamElo,
            banner: base.left.banner,
          });
          setRecentTeams(nextRecent);

          // Enrich team rosters with real player skin contracts for the 3D Dual Formation Stage
          const [enrichedLeft, enrichedRight] = await Promise.all([
            rivalzApiClient.enrichTeamShowcaseMembers(base.left.roster, signal),
            rivalzApiClient.enrichTeamShowcaseMembers(base.right.roster, signal),
          ]);
          if (signal?.aborted) return;
          setTeamCmp((curr) =>
            curr &&
            curr.left.id === base.left.id &&
            curr.right.id === base.right.id
              ? {
                  ...curr,
                  left: { ...curr.left, roster: enrichedLeft },
                  right: { ...curr.right, roster: enrichedRight },
                }
              : curr,
          );
        } else {
          setTeamCmp(null);
          setStatus('unavailable');
          setErrorMsg(res.errorMessage);
        }
      }
    },
    [mode, leftId, rightId, duplicateSelection],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void runComparison(ctrl.signal);
    return () => ctrl.abort();
  }, [runComparison]);

  const updateQuery = (patch: {
    mode?: 'players' | 'teams';
    a?: string;
    b?: string;
  }) => {
    const nextMode = patch.mode ?? mode;
    const nextA = sanitizeIdentifier(
      patch.a !== undefined ? patch.a : patch.mode ? '' : leftId,
    );
    const nextB = sanitizeIdentifier(
      patch.b !== undefined ? patch.b : patch.mode ? '' : rightId,
    );
    const params: Record<string, string> = { mode: nextMode };
    if (nextA) params.a = nextA;
    if (nextB) params.b = nextB;
    if (patch.mode) {
      setFocusSide('both');
      setStatCategory('all');
      setStatFilter('');
    }
    setSearchParams(params);
  };

  const handleSwapSides = () => {
    if (!leftId && !rightId) return;
    updateQuery({ a: rightId, b: leftId });
  };

  const handleCopyShareUrl = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      await handleCopyShareUrl();
      return;
    }
    try {
      await navigator.share({
        title: document.title,
        url: window.location.href,
      });
    } catch {
      // ignore cancelled share sheet
    }
  };

  const handleExportPoster = async () => {
    if (exportingPoster) return;
    setExportingPoster(true);
    try {
      const snapshot = stageRef.current?.captureDataUrl() ?? null;
      if (mode === 'players' && playerCmp) {
        await downloadPlayerVersusPoster(playerCmp, snapshot);
      } else if (mode === 'teams' && teamCmp) {
        await downloadTeamVersusPoster(teamCmp, snapshot);
      }
    } finally {
      setExportingPoster(false);
    }
  };

  const leftPlayerAccent = playerCmp?.left.elo.division?.accentHex || '#A855F7';
  const rightPlayerAccent = playerCmp?.right.elo.division?.accentHex || '#F2BC45';
  const leftTeamAccent = teamCmp?.left.division?.accentHex || '#A855F7';
  const rightTeamAccent = teamCmp?.right.division?.accentHex || '#F2BC45';

  // Build searchable categorized stat matrix
  const matrixRows = useMemo((): MatrixRow[] => {
    if (mode === 'players' && playerCmp) {
      const L = playerCmp.left;
      const R = playerCmp.right;
      return [
        {
          category: 'competitive',
          label: 'Current ELO Rating',
          leftVal:
            L.competitiveEngineEnabled === false && !L.accountInitialized
              ? 'Inactive'
              : formatNullableNumber(L.elo.current),
          rightVal:
            R.competitiveEngineEnabled === false && !R.accountInitialized
              ? 'Inactive'
              : formatNullableNumber(R.elo.current),
          rawLeft: L.elo.current,
          rawRight: R.elo.current,
        },
        {
          category: 'competitive',
          label: 'Peak Recorded ELO',
          leftVal: formatNullableNumber(L.elo.highest),
          rightVal: formatNullableNumber(R.elo.highest),
          rawLeft: L.elo.highest,
          rawRight: R.elo.highest,
        },
        {
          category: 'competitive',
          label: 'Competitive Division',
          leftVal: L.elo.division?.name || 'Unranked',
          rightVal: R.elo.division?.name || 'Unranked',
        },
        {
          category: 'competitive',
          label: 'Ranked SMP Position',
          leftVal:
            L.ranked && L.ranked.position > 0 ? `#${L.ranked.position}` : 'Unranked',
          rightVal:
            R.ranked && R.ranked.position > 0 ? `#${R.ranked.position}` : 'Unranked',
        },
        {
          category: 'combat',
          label: 'PvP Kills (Verified)',
          leftVal: formatNullableNumber(L.combat.ordinaryKills),
          rightVal: formatNullableNumber(R.combat.ordinaryKills),
          rawLeft: L.combat.ordinaryKills,
          rawRight: R.combat.ordinaryKills,
        },
        {
          category: 'combat',
          label: 'PvP Deaths',
          leftVal: formatNullableNumber(L.combat.ordinaryDeaths),
          rightVal: formatNullableNumber(R.combat.ordinaryDeaths),
          rawLeft: L.combat.ordinaryDeaths,
          rawRight: R.combat.ordinaryDeaths,
          polarity: 'neutral',
        },
        {
          category: 'combat',
          label: 'Lifetime K / D Ratio',
          leftVal: formatNullableNumber(L.combat.ordinaryKd, 2),
          rightVal: formatNullableNumber(R.combat.ordinaryKd, 2),
          rawLeft: L.combat.ordinaryKd,
          rawRight: R.combat.ordinaryKd,
        },
        {
          category: 'combat',
          label: 'Rated Win Rate %',
          leftVal:
            L.combat.ratedWinRatePct !== null
              ? `${L.combat.ratedWinRatePct.toFixed(1)}%`
              : '—',
          rightVal:
            R.combat.ratedWinRatePct !== null
              ? `${R.combat.ratedWinRatePct.toFixed(1)}%`
              : '—',
          rawLeft: L.combat.ratedWinRatePct,
          rawRight: R.combat.ratedWinRatePct,
        },
        {
          category: 'combat',
          label: 'Best Win Streak',
          leftVal: formatNullableNumber(L.combat.bestWinStreak),
          rightVal: formatNullableNumber(R.combat.bestWinStreak),
          rawLeft: L.combat.bestWinStreak,
          rawRight: R.combat.bestWinStreak,
        },
        {
          category: 'activity',
          label: 'Active Playtime (Excl. AFK)',
          leftVal: formatPlaytimeSeconds(L.activity.activePlaytimeSeconds),
          rightVal: formatPlaytimeSeconds(R.activity.activePlaytimeSeconds),
          rawLeft: L.activity.activePlaytimeSeconds,
          rawRight: R.activity.activePlaytimeSeconds,
        },
        {
          category: 'activity',
          label: 'Total Online Time',
          leftVal: formatPlaytimeSeconds(L.activity.totalPlaytimeSeconds),
          rightVal: formatPlaytimeSeconds(R.activity.totalPlaytimeSeconds),
          rawLeft: L.activity.totalPlaytimeSeconds,
          rawRight: R.activity.totalPlaytimeSeconds,
        },
        {
          category: 'activity',
          label: 'AFK Playtime',
          leftVal: formatPlaytimeSeconds(L.activity.afkPlaytimeSeconds),
          rightVal: formatPlaytimeSeconds(R.activity.afkPlaytimeSeconds),
          rawLeft: L.activity.afkPlaytimeSeconds,
          rawRight: R.activity.afkPlaytimeSeconds,
          polarity: 'neutral',
        },
        {
          category: 'progression',
          label: 'Blocks Mined',
          leftVal: formatNullableNumber(L.vanillaHighlights?.blocksMinedTotal),
          rightVal: formatNullableNumber(R.vanillaHighlights?.blocksMinedTotal),
          rawLeft: L.vanillaHighlights?.blocksMinedTotal,
          rawRight: R.vanillaHighlights?.blocksMinedTotal,
        },
        {
          category: 'progression',
          label: 'Items Crafted',
          leftVal: formatNullableNumber(L.vanillaHighlights?.itemsCraftedTotal),
          rightVal: formatNullableNumber(R.vanillaHighlights?.itemsCraftedTotal),
          rawLeft: L.vanillaHighlights?.itemsCraftedTotal,
          rawRight: R.vanillaHighlights?.itemsCraftedTotal,
        },
        {
          category: 'progression',
          label: 'Items Used',
          leftVal: formatNullableNumber(L.vanillaHighlights?.itemsUsedTotal),
          rightVal: formatNullableNumber(R.vanillaHighlights?.itemsUsedTotal),
          rawLeft: L.vanillaHighlights?.itemsUsedTotal,
          rawRight: R.vanillaHighlights?.itemsUsedTotal,
        },
        {
          category: 'progression',
          label: 'Mobs Eliminated',
          leftVal: formatNullableNumber(L.vanillaHighlights?.mobsKilledTotal),
          rightVal: formatNullableNumber(R.vanillaHighlights?.mobsKilledTotal),
          rawLeft: L.vanillaHighlights?.mobsKilledTotal,
          rawRight: R.vanillaHighlights?.mobsKilledTotal,
        },
        {
          category: 'progression',
          label: 'Advancements Completed',
          leftVal: String(L.advancements.filter((a) => a.completed).length),
          rightVal: String(R.advancements.filter((a) => a.completed).length),
          rawLeft: L.advancements.filter((a) => a.completed).length,
          rawRight: R.advancements.filter((a) => a.completed).length,
        },
      ];
    }

    if (mode === 'teams' && teamCmp) {
      const L = teamCmp.left;
      const R = teamCmp.right;
      return [
        {
          category: 'record',
          label: 'Authoritative Team ELO',
          leftVal: formatNullableNumber(L.teamElo),
          rightVal: formatNullableNumber(R.teamElo),
          rawLeft: L.teamElo,
          rawRight: R.teamElo,
        },
        {
          category: 'record',
          label: 'Peak Recorded Team ELO',
          leftVal: formatNullableNumber(L.highestTeamElo),
          rightVal: formatNullableNumber(R.highestTeamElo),
          rawLeft: L.highestTeamElo,
          rawRight: R.highestTeamElo,
        },
        {
          category: 'record',
          label: 'Competitive Division',
          leftVal: L.division?.name || 'Unranked',
          rightVal: R.division?.name || 'Unranked',
        },
        {
          category: 'record',
          label: 'Full Roster Size',
          leftVal: `${L.roster.length} players`,
          rightVal: `${R.roster.length} players`,
          rawLeft: L.roster.length,
          rawRight: R.roster.length,
        },
        {
          category: 'record',
          label: 'Currently Online Members',
          leftVal: String(L.onlineMemberCount ?? L.roster.filter((m) => m.online).length),
          rightVal: String(R.onlineMemberCount ?? R.roster.filter((m) => m.online).length),
        },
        {
          category: 'combat',
          label: 'Team Lifetime Kills',
          leftVal: formatNullableNumber(L.combat.lifetimeKills),
          rightVal: formatNullableNumber(R.combat.lifetimeKills),
          rawLeft: L.combat.lifetimeKills,
          rawRight: R.combat.lifetimeKills,
        },
        {
          category: 'combat',
          label: 'Team Lifetime Deaths',
          leftVal: formatNullableNumber(L.combat.lifetimeDeaths),
          rightVal: formatNullableNumber(R.combat.lifetimeDeaths),
          rawLeft: L.combat.lifetimeDeaths,
          rawRight: R.combat.lifetimeDeaths,
          polarity: 'neutral',
        },
        {
          category: 'combat',
          label: 'Team Lifetime K / D',
          leftVal: formatNullableNumber(L.combat.lifetimeKd, 2),
          rightVal: formatNullableNumber(R.combat.lifetimeKd, 2),
          rawLeft: L.combat.lifetimeKd,
          rawRight: R.combat.lifetimeKd,
        },
        {
          category: 'combat',
          label: 'Rated Win Rate %',
          leftVal:
            L.combat.ratedWinRatePct !== null
              ? `${L.combat.ratedWinRatePct.toFixed(1)}%`
              : '—',
          rightVal:
            R.combat.ratedWinRatePct !== null
              ? `${R.combat.ratedWinRatePct.toFixed(1)}%`
              : '—',
          rawLeft: L.combat.ratedWinRatePct,
          rawRight: R.combat.ratedWinRatePct,
        },
        {
          category: 'activity',
          label: 'Combined Active Playtime',
          leftVal: formatPlaytimeSeconds(L.activity.combinedActiveSeconds),
          rightVal: formatPlaytimeSeconds(R.activity.combinedActiveSeconds),
          rawLeft: L.activity.combinedActiveSeconds,
          rawRight: R.activity.combinedActiveSeconds,
        },
        {
          category: 'contributions',
          label: 'Current Roster Kills',
          leftVal: formatNullableNumber(L.combat.currentRosterKills),
          rightVal: formatNullableNumber(R.combat.currentRosterKills),
          rawLeft: L.combat.currentRosterKills,
          rawRight: R.combat.currentRosterKills,
        },
        {
          category: 'contributions',
          label: 'Current Roster Deaths',
          leftVal: formatNullableNumber(L.combat.currentRosterDeaths),
          rightVal: formatNullableNumber(R.combat.currentRosterDeaths),
          rawLeft: L.combat.currentRosterDeaths,
          rawRight: R.combat.currentRosterDeaths,
          polarity: 'neutral',
        },
      ];
    }

    return [];
  }, [mode, playerCmp, teamCmp]);

  const filteredMatrixRows = useMemo(() => {
    const q = statFilter.trim().toLowerCase();
    return matrixRows.filter((row) => {
      if (statCategory !== 'all' && row.category !== statCategory) return false;
      if (q && !row.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [matrixRows, statCategory, statFilter]);

  const renderHeadToHeadSection = (
    leftLabel: string,
    rightLabel: string,
    leftHex: string,
    rightHex: string,
    h2h: {
      totalEncounters: number;
      leftVictories: number;
      rightVictories: number;
      draws: number;
      lastEncounterIso: string | null;
      recentEncounters: CombatEncounterSummary[];
    },
    rivalryGained: number | null,
    rivalryLost: number | null,
    isTeams: boolean,
  ) => (
    <section className="border border-white/10 bg-[#050408] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
            Verified Head-to-Head Rivalry Intelligence
          </h3>
          {isTeams && (
            <p className="mt-0.5 font-mono text-[10px] text-[#726E7C]">
              Historical clash outcomes & rating changes preserve roster membership at encounter time.
            </p>
          )}
        </div>
        {h2h.lastEncounterIso && (
          <span className="font-mono text-[10px] text-[#8E8B98]">
            Last Clash: {formatIsoDateShort(h2h.lastEncounterIso)}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-4 border-b border-white/10 pb-5 text-center tabular-nums">
        <div>
          <div className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
            {leftLabel} Wins
          </div>
          <div
            className="mt-1 font-display text-3xl font-bold sm:text-4xl"
            style={{ color: leftHex }}
          >
            {h2h.leftVictories}
          </div>
        </div>
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
            Total · Draws
          </div>
          <div className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
            {h2h.totalEncounters}{' '}
            <span className="text-lg text-[#726E7C]">/ {h2h.draws}</span>
          </div>
          {(rivalryGained !== null || rivalryLost !== null) && (
            <div className="mt-1 font-mono text-[10px] text-[#A4A0AC]">
              Rating Exchange: +{rivalryGained ?? 0} / -{rivalryLost ?? 0}
            </div>
          )}
        </div>
        <div>
          <div className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
            {rightLabel} Wins
          </div>
          <div
            className="mt-1 font-display text-3xl font-bold sm:text-4xl"
            style={{ color: rightHex }}
          >
            {h2h.rightVictories}
          </div>
        </div>
      </div>

      {h2h.recentEncounters.length > 0 ? (
        <div className="mt-4 divide-y divide-white/[0.06]">
          {h2h.recentEncounters.slice(0, 12).map((enc) => {
            const leftWon = enc.outcome === 'victory';
            const rightWon = enc.outcome === 'defeat';
            return (
              <div
                key={enc.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs tabular-nums"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span
                      className="font-bold uppercase"
                      style={{
                        color: leftWon ? leftHex : rightWon ? rightHex : '#A4A0AC',
                      }}
                    >
                      {leftWon
                        ? `${leftLabel} Victory`
                        : rightWon
                          ? `${rightLabel} Victory`
                          : 'Draw'}
                    </span>
                    {enc.rated && (
                      <span className="border border-white/15 px-1.5 py-0.5 text-[9px] uppercase text-[#D4D0DE]">
                        Rated
                      </span>
                    )}
                    {enc.finalWeaponName && (
                      <span className="text-[#A4A0AC]">
                        · {sanitizeDisplayText(enc.finalWeaponName, '', 40)}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-[#726E7C]">
                    {formatIsoDateTime(enc.occurredAtIso)}
                    {enc.arenaOrWorld ? ` · ${enc.arenaOrWorld}` : ''}
                    {enc.deathCause ? ` · ${enc.deathCause}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-4 font-mono text-[11px]">
                  {enc.damageDealt !== null && (
                    <span className="text-[#D4D0DE]">
                      DMG {formatNullableNumber(enc.damageDealt, 1)}
                    </span>
                  )}
                  {enc.playerEloDelta !== null && (
                    <span
                      className={
                        enc.playerEloDelta >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }
                    >
                      {enc.playerEloDelta >= 0 ? '+' : ''}
                      {enc.playerEloDelta} ELO
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 font-mono text-xs text-[#726E7C]">
          {h2h.totalEncounters > 0
            ? `${h2h.totalEncounters} head-to-head encounter${h2h.totalEncounters === 1 ? '' : 's'} tallied by Rivalz Core; per-match encounter logs were outside the recent combat window.`
            : 'No verified recorded encounters between these rivals yet.'}
        </p>
      )}
    </section>
  );

  const playerLeftRivalry = useMemo(() => {
    if (!playerCmp) return null;
    return (
      playerCmp.left.rivalries.find(
        (r) => r.opponentId.toLowerCase() === playerCmp.right.uuid.toLowerCase(),
      ) ?? null
    );
  }, [playerCmp]);

  const teamLeftRivalry = useMemo(() => {
    if (!teamCmp) return null;
    return (
      teamCmp.left.rivalries.find(
        (r) => r.opponentId.toLowerCase() === teamCmp.right.id.toLowerCase(),
      ) ?? null
    );
  }, [teamCmp]);

  const activeCategories =
    mode === 'players'
      ? [
          { id: 'all', label: 'All' },
          { id: 'competitive', label: 'Competitive' },
          { id: 'combat', label: 'Combat' },
          { id: 'activity', label: 'Activity' },
          { id: 'progression', label: 'Progression' },
        ]
      : [
          { id: 'all', label: 'All' },
          { id: 'record', label: 'Team ELO' },
          { id: 'combat', label: 'Combat' },
          { id: 'activity', label: 'Activity' },
          { id: 'contributions', label: 'Roster' },
        ];

  const hasReadyComparison = Boolean(
    (mode === 'players' && playerCmp) || (mode === 'teams' && teamCmp),
  );

  return (
    <div className="min-h-screen bg-[#000000] px-4 pt-20 pb-20 text-[#F4F2F7] sm:px-8 sm:pt-24">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Top Editorial Header & Mode Controls */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <button
              type="button"
              onClick={() => navigateWithTransition('/leaderboards')}
              className="mb-3 inline-flex min-h-[40px] items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#8E8B98] transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dominion
            </button>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A855F7]">
              Rivalz Nexus · Competitive Comparison
            </div>
            <h1 className="mt-1 flex items-center gap-3 font-minecraft text-3xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
              <GitCompare className="h-7 w-7 text-[#8429E8]" />
              {mode === 'players' ? 'Player vs Player' : 'Team vs Team'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex border border-white/15 bg-[#050408]">
              {(['players', 'teams'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateQuery({ mode: m })}
                  className={`min-h-[44px] px-4 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
                    mode === m
                      ? 'bg-[#8429E8]/30 text-white'
                      : 'text-[#8E8B98] hover:text-white'
                  }`}
                >
                  {m === 'players' ? 'Players' : 'Teams'}
                </button>
              ))}
            </div>

            {hasReadyComparison && (
              <>
                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 bg-[#050408] px-3.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleNativeShare}
                  aria-label="Share comparison"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/15 bg-[#050408] px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={exportingPoster}
                  onClick={() => void handleExportPoster()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#8429E8]/60 bg-[#8429E8]/20 px-3.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#8429E8]/35 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{exportingPoster ? 'Rendering...' : 'Poster PNG'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Entity Selection + Swap Controls */}
        <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr]">
          <EntitySelectorBox
            mode={mode}
            slotLabel={mode === 'players' ? 'Contender A' : 'Team A'}
            accentHex={
              mode === 'players'
                ? playerCmp?.left.elo.division?.accentHex || '#A855F7'
                : teamCmp?.left.division?.accentHex || '#A855F7'
            }
            selectedId={leftId}
            oppositeId={rightId}
            selectedLabel={
              mode === 'players'
                ? playerCmp?.left.username ?? leftId
                : teamCmp?.left.name ?? leftId
            }
            selectedSubline={
              mode === 'players' && playerCmp
                ? `${playerCmp.left.elo.division?.name ?? 'Unranked'} · ${playerCmp.left.team?.name ?? 'Independent'}`
                : mode === 'teams' && teamCmp
                  ? `Owner ${teamCmp.left.leader.username} · ${teamCmp.left.roster.length} Members`
                  : undefined
            }
            selectedSkin={mode === 'players' ? playerCmp?.left.skin : null}
            selectedBanner={mode === 'teams' ? teamCmp?.left.banner : null}
            directoryPlayers={directoryPlayers}
            directoryTeams={directoryTeams}
            directoryTotal={mode === 'players' ? directoryPlayersTotal : directoryTeamsTotal}
            directoryLoading={mode === 'players' ? directoryPlayersLoading : directoryTeamsLoading}
            directoryHasMore={
              mode === 'players'
                ? directoryPlayers.length < directoryPlayersTotal
                : directoryTeams.length < directoryTeamsTotal
            }
            directoryLoadingMore={
              mode === 'players' ? directoryPlayersLoadingMore : directoryTeamsLoadingMore
            }
            divisions={divisions}
            teamNameById={teamNameById}
            recentPlayers={recentPlayers}
            recentTeams={recentTeams}
            onLoadMore={() =>
              void (mode === 'players' ? handleLoadMorePlayers() : handleLoadMoreTeams())
            }
            onPickId={(id) => updateQuery({ a: id })}
            onClear={() => updateQuery({ a: '' })}
          />

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={handleSwapSides}
              disabled={!leftId && !rightId}
              aria-label="Swap comparison sides"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-white/15 bg-[#050408] px-4 font-mono text-[10px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-[#A855F7] hover:text-white disabled:opacity-40 lg:w-auto lg:flex-col lg:py-4"
            >
              <ArrowLeftRight className="h-4 w-4 text-[#A855F7]" />
              <span>Swap</span>
            </button>
          </div>

          <EntitySelectorBox
            mode={mode}
            slotLabel={mode === 'players' ? 'Contender B' : 'Team B'}
            accentHex={
              mode === 'players'
                ? playerCmp?.right.elo.division?.accentHex || '#F2BC45'
                : teamCmp?.right.division?.accentHex || '#F2BC45'
            }
            selectedId={rightId}
            oppositeId={leftId}
            selectedLabel={
              mode === 'players'
                ? playerCmp?.right.username ?? rightId
                : teamCmp?.right.name ?? rightId
            }
            selectedSubline={
              mode === 'players' && playerCmp
                ? `${playerCmp.right.elo.division?.name ?? 'Unranked'} · ${playerCmp.right.team?.name ?? 'Independent'}`
                : mode === 'teams' && teamCmp
                  ? `Owner ${teamCmp.right.leader.username} · ${teamCmp.right.roster.length} Members`
                  : undefined
            }
            selectedSkin={mode === 'players' ? playerCmp?.right.skin : null}
            selectedBanner={mode === 'teams' ? teamCmp?.right.banner : null}
            directoryPlayers={directoryPlayers}
            directoryTeams={directoryTeams}
            directoryTotal={mode === 'players' ? directoryPlayersTotal : directoryTeamsTotal}
            directoryLoading={mode === 'players' ? directoryPlayersLoading : directoryTeamsLoading}
            directoryHasMore={
              mode === 'players'
                ? directoryPlayers.length < directoryPlayersTotal
                : directoryTeams.length < directoryTeamsTotal
            }
            directoryLoadingMore={
              mode === 'players' ? directoryPlayersLoadingMore : directoryTeamsLoadingMore
            }
            divisions={divisions}
            teamNameById={teamNameById}
            recentPlayers={recentPlayers}
            recentTeams={recentTeams}
            onLoadMore={() =>
              void (mode === 'players' ? handleLoadMorePlayers() : handleLoadMoreTeams())
            }
            onPickId={(id) => updateQuery({ b: id })}
            onClear={() => updateQuery({ b: '' })}
          />
        </div>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void runComparison()}
          onFixturesToggled={() => void runComparison()}
        />

        {duplicateSelection && (
          <div className="border border-rose-500/40 bg-rose-950/20 p-5 text-center font-mono text-xs text-rose-300">
            Cannot compare identical {mode === 'players' ? 'players' : 'teams'}. Choose a distinct rival for either slot.
          </div>
        )}

        {(!leftId || !rightId) && !duplicateSelection && (
          <div className="border border-white/10 bg-[#050408] p-12 text-center">
            <p className="font-display text-xl font-bold uppercase tracking-tight text-white">
              Ready For Confrontation
            </p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#8E8B98]">
              Select two {mode === 'players' ? 'registered players' : 'teams'} above to launch the dual 3D showcase, compare overlaid ELO progressions, and inspect verified head-to-head combat encounters.
            </p>
          </div>
        )}

        {/* Shared Interactive Stage Controls */}
        {hasReadyComparison && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#050408] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {(['standing_idle', 'walk', 'combat_pose'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPose(p)}
                  className={`min-h-[38px] px-3 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                    pose === p
                      ? 'bg-white/10 text-white'
                      : 'text-[#8E8B98] hover:text-white'
                  }`}
                >
                  {p === 'standing_idle'
                    ? 'Idle'
                    : p === 'walk'
                      ? 'Walk'
                      : 'Combat'}
                </button>
              ))}

              {mode === 'teams' && (
                <div className="ml-1 flex border-l border-white/10 pl-3">
                  {(['both', 'left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setFocusSide(side)}
                      className={`min-h-[38px] px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                        focusSide === side
                          ? 'bg-[#8429E8]/25 text-white'
                          : 'text-[#8E8B98] hover:text-white'
                      }`}
                    >
                      {side === 'both'
                        ? 'Both Teams'
                        : side === 'left'
                          ? teamCmp?.left.tag || 'Team A'
                          : teamCmp?.right.tag || 'Team B'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() =>
                  setZoomFactor((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))
                }
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-white/10 text-[#A4A0AC] hover:text-white"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() =>
                  setZoomFactor((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))
                }
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-white/10 text-[#A4A0AC] hover:text-white"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Reset camera"
                onClick={() => {
                  setZoomFactor(1);
                  setFocusSide('both');
                  stageRef.current?.resetCamera();
                }}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-white/10 text-[#A4A0AC] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={fullscreenStage ? 'Exit fullscreen' : 'Fullscreen 3D view'}
                onClick={() => setFullscreenStage((f) => !f)}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center border border-white/10 text-[#A4A0AC] hover:text-white"
              >
                {fullscreenStage ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        )}

        {/* PLAYER VS PLAYER SECTION */}
        {mode === 'players' && playerCmp && (
          <div className="space-y-6">
            {/* Hero 3D Arena with Oversized VS & Background Division Typography */}
            <div
              className={
                fullscreenStage
                  ? 'fixed inset-0 z-50 flex flex-col bg-[#000000] p-4'
                  : 'relative overflow-hidden'
              }
            >
              {fullscreenStage && (
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                    {playerCmp.left.username} VS {playerCmp.right.username}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFullscreenStage(false)}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 px-4 font-mono text-xs uppercase tracking-[0.14em] text-white"
                  >
                    <Minimize2 className="h-4 w-4" />
                    Close Fullscreen
                  </button>
                </div>
              )}

              <div className="relative">
                {/* Clean Centered VS Divider */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                >
                  <span className="font-minecraft text-lg font-bold tracking-[0.18em] text-white/30 px-3 py-1 border border-white/[0.08] bg-[#07060A]/75">
                    VS
                  </span>
                </div>

                <DualCompareStage3D
                  ref={stageRef}
                  mode="players"
                  pose={pose}
                  focusSide={focusSide}
                  zoomFactor={zoomFactor}
                  isFullscreen={fullscreenStage}
                  heightClassName={
                    fullscreenStage
                      ? 'h-[calc(100vh-92px)]'
                      : 'h-[300px] sm:h-[380px] lg:h-[460px]'
                  }
                  left={{
                    id: playerCmp.left.uuid,
                    label: playerCmp.left.username,
                    skin: playerCmp.left.skin,
                    accentHex: leftPlayerAccent,
                  }}
                  right={{
                    id: playerCmp.right.uuid,
                    label: playerCmp.right.username,
                    skin: playerCmp.right.skin,
                    accentHex: rightPlayerAccent,
                  }}
                  onSelectMember={(uuid) =>
                    navigateWithTransition(`/players/${encodeURIComponent(uuid)}`)
                  }
                />
              </div>
            </div>

            {/* Contender Identity Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[playerCmp.left, playerCmp.right].map((p, idx) => (
                <div
                  key={p.uuid}
                  className="flex items-center justify-between gap-4 border border-white/10 bg-[#050408] p-5"
                  style={{
                    borderTop: `2px solid ${idx === 0 ? leftPlayerAccent : rightPlayerAccent}`,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <MinecraftHeadAvatar
                      skin={p.skin}
                      sizePx={48}
                      alt={p.username}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate font-display text-2xl font-bold uppercase tracking-tight text-white">
                          {p.username}
                        </h2>
                        <span
                          className={`h-2 w-2 shrink-0 ${
                            p.online ? 'bg-emerald-400' : 'bg-[#464252]'
                          }`}
                          title={p.online ? 'Online' : 'Offline'}
                        />
                      </div>
                      <p className="font-mono text-xs text-[#C084FC] tabular-nums">
                        {p.competitiveEngineEnabled === false && !p.accountInitialized
                          ? 'Baseline Profile · ELO Inactive'
                          : `${p.elo.division?.name || 'Unranked'} · ${formatNullableNumber(p.elo.current)} ELO`}
                      </p>
                      <p className="font-mono text-[11px] text-[#726E7C]">
                        {p.ranked && p.ranked.position > 0
                          ? `Ranked #${p.ranked.position}`
                          : 'Unranked SMP'}
                        {p.team ? ` · ${p.team.name}` : ' · No Team'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithTransition(
                        `/players/${encodeURIComponent(p.uuid)}`,
                      )
                    }
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 border border-white/15 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2E0E8] transition-colors hover:border-[#8429E8] hover:text-white"
                  >
                    Profile
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {renderHeadToHeadSection(
              playerCmp.left.username,
              playerCmp.right.username,
              leftPlayerAccent,
              rightPlayerAccent,
              playerCmp.headToHead,
              playerLeftRivalry?.ratingGained ?? null,
              playerLeftRivalry?.ratingLost ?? null,
              false,
            )}

            <ComparativeStatDeltaBars
              leftName={playerCmp.left.username}
              rightName={playerCmp.right.username}
              leftHex={leftPlayerAccent}
              rightHex={rightPlayerAccent}
              metrics={[
                {
                  label: 'Player ELO',
                  leftVal: playerCmp.left.elo.current,
                  rightVal: playerCmp.right.elo.current,
                  leftFormatted:
                    playerCmp.left.competitiveEngineEnabled === false &&
                    !playerCmp.left.accountInitialized
                      ? 'Inactive'
                      : formatNullableNumber(playerCmp.left.elo.current),
                  rightFormatted:
                    playerCmp.right.competitiveEngineEnabled === false &&
                    !playerCmp.right.accountInitialized
                      ? 'Inactive'
                      : formatNullableNumber(playerCmp.right.elo.current),
                  unit: 'ELO',
                },
                {
                  label: 'Lifetime K / D Ratio',
                  leftVal: playerCmp.left.combat.ordinaryKd,
                  rightVal: playerCmp.right.combat.ordinaryKd,
                  leftFormatted: formatNullableNumber(
                    playerCmp.left.combat.ordinaryKd,
                    2,
                  ),
                  rightFormatted: formatNullableNumber(
                    playerCmp.right.combat.ordinaryKd,
                    2,
                  ),
                },
                {
                  label: 'Rated Win Rate %',
                  leftVal: playerCmp.left.combat.ratedWinRatePct,
                  rightVal: playerCmp.right.combat.ratedWinRatePct,
                  leftFormatted:
                    playerCmp.left.combat.ratedWinRatePct !== null
                      ? `${playerCmp.left.combat.ratedWinRatePct.toFixed(1)}%`
                      : '—',
                  rightFormatted:
                    playerCmp.right.combat.ratedWinRatePct !== null
                      ? `${playerCmp.right.combat.ratedWinRatePct.toFixed(1)}%`
                      : '—',
                  unit: '%',
                },
                {
                  label: 'Active Playtime (Excl. AFK)',
                  leftVal: playerCmp.left.activity.activePlaytimeSeconds,
                  rightVal: playerCmp.right.activity.activePlaytimeSeconds,
                  leftFormatted: formatPlaytimeSeconds(
                    playerCmp.left.activity.activePlaytimeSeconds,
                  ),
                  rightFormatted: formatPlaytimeSeconds(
                    playerCmp.right.activity.activePlaytimeSeconds,
                  ),
                },
                {
                  label: 'Blocks Mined',
                  leftVal:
                    playerCmp.left.vanillaHighlights?.blocksMinedTotal ?? null,
                  rightVal:
                    playerCmp.right.vanillaHighlights?.blocksMinedTotal ?? null,
                  leftFormatted: formatNullableNumber(
                    playerCmp.left.vanillaHighlights?.blocksMinedTotal,
                  ),
                  rightFormatted: formatNullableNumber(
                    playerCmp.right.vanillaHighlights?.blocksMinedTotal,
                  ),
                },
              ]}
            />

            <Suspense
              fallback={
                <div className="h-56 border border-white/10 bg-[#050408]" />
              }
            >
              <CompareChartsLazy
                leftName={playerCmp.left.username}
                rightName={playerCmp.right.username}
                leftEloHistory={playerCmp.left.elo.history}
                rightEloHistory={playerCmp.right.elo.history}
                leftDaily={playerCmp.left.activity.dailySeconds}
                rightDaily={playerCmp.right.activity.dailySeconds}
                leftWins={playerCmp.left.combat.ratedVictories}
                leftLosses={playerCmp.left.combat.ratedDefeats}
                rightWins={playerCmp.right.combat.ratedVictories}
                rightLosses={playerCmp.right.combat.ratedDefeats}
                leftHex={leftPlayerAccent}
                rightHex={rightPlayerAccent}
              />
            </Suspense>
          </div>
        )}

        {/* TEAM VS TEAM SECTION */}
        {mode === 'teams' && teamCmp && (
          <div className="space-y-6">
            <div
              className={
                fullscreenStage
                  ? 'fixed inset-0 z-50 flex flex-col bg-[#000000] p-4'
                  : 'relative overflow-hidden'
              }
            >
              {fullscreenStage && (
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                    {teamCmp.left.name} VS {teamCmp.right.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFullscreenStage(false)}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 px-4 font-mono text-xs uppercase tracking-[0.14em] text-white"
                  >
                    <Minimize2 className="h-4 w-4" />
                    Close Fullscreen
                  </button>
                </div>
              )}

              <div className="relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                >
                  <span className="font-minecraft text-lg font-bold tracking-[0.18em] text-white/30 px-3 py-1 border border-white/[0.08] bg-[#07060A]/75">
                    VS
                  </span>
                </div>

                <DualCompareStage3D
                  ref={stageRef}
                  mode="teams"
                  pose={pose}
                  focusSide={focusSide}
                  zoomFactor={zoomFactor}
                  isFullscreen={fullscreenStage}
                  heightClassName={
                    fullscreenStage
                      ? 'h-[calc(100vh-92px)]'
                      : 'h-[320px] sm:h-[420px] lg:h-[490px]'
                  }
                  left={{
                    id: teamCmp.left.id,
                    name: teamCmp.left.name,
                    leaderUuid: teamCmp.left.leader.uuid,
                    roster: teamCmp.left.roster,
                    accentHex: leftTeamAccent,
                  }}
                  right={{
                    id: teamCmp.right.id,
                    name: teamCmp.right.name,
                    leaderUuid: teamCmp.right.leader.uuid,
                    roster: teamCmp.right.roster,
                    accentHex: rightTeamAccent,
                  }}
                  onSelectMember={(uuid) =>
                    navigateWithTransition(`/players/${encodeURIComponent(uuid)}`)
                  }
                />
              </div>
            </div>

            {/* Team Summary Identity Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[teamCmp.left, teamCmp.right].map((t, idx) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 border border-white/10 bg-[#050408] p-5"
                  style={{
                    borderTop: `2px solid ${idx === 0 ? leftTeamAccent : rightTeamAccent}`,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <MinecraftBannerView
                      banner={t.banner}
                      alt={`${t.name} banner`}
                      widthPx={34}
                      heightPx={68}
                    />
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-2xl font-bold uppercase tracking-tight text-white">
                        {t.tag ? `[${t.tag}] ` : ''}
                        {t.name}
                      </h2>
                      <p className="font-mono text-xs text-[#C084FC] tabular-nums">
                        {formatNullableNumber(t.teamElo)} Team ELO ·{' '}
                        {t.roster.length} members
                      </p>
                      <p className="font-mono text-[11px] text-[#726E7C]">
                        Owner {t.leader.username} · Founded{' '}
                        {formatIsoDateShort(t.createdAtIso)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithTransition(
                        `/teams/${encodeURIComponent(t.id)}`,
                      )
                    }
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 border border-white/15 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2E0E8] transition-colors hover:border-[#8429E8] hover:text-white"
                  >
                    Team Page
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {renderHeadToHeadSection(
              teamCmp.left.name,
              teamCmp.right.name,
              leftTeamAccent,
              rightTeamAccent,
              teamCmp.headToHead,
              teamLeftRivalry?.ratingGained ?? null,
              teamLeftRivalry?.ratingLost ?? null,
              true,
            )}

            <ComparativeStatDeltaBars
              leftName={teamCmp.left.name}
              rightName={teamCmp.right.name}
              leftHex={leftTeamAccent}
              rightHex={rightTeamAccent}
              metrics={[
                {
                  label: 'Authoritative Team ELO',
                  leftVal: teamCmp.left.teamElo,
                  rightVal: teamCmp.right.teamElo,
                  leftFormatted: formatNullableNumber(teamCmp.left.teamElo),
                  rightFormatted: formatNullableNumber(teamCmp.right.teamElo),
                  unit: 'ELO',
                },
                {
                  label: 'Lifetime K / D Ratio',
                  leftVal: teamCmp.left.combat.lifetimeKd,
                  rightVal: teamCmp.right.combat.lifetimeKd,
                  leftFormatted: formatNullableNumber(
                    teamCmp.left.combat.lifetimeKd,
                    2,
                  ),
                  rightFormatted: formatNullableNumber(
                    teamCmp.right.combat.lifetimeKd,
                    2,
                  ),
                },
                {
                  label: 'Rated Win Rate %',
                  leftVal: teamCmp.left.combat.ratedWinRatePct,
                  rightVal: teamCmp.right.combat.ratedWinRatePct,
                  leftFormatted:
                    teamCmp.left.combat.ratedWinRatePct !== null
                      ? `${teamCmp.left.combat.ratedWinRatePct.toFixed(1)}%`
                      : '—',
                  rightFormatted:
                    teamCmp.right.combat.ratedWinRatePct !== null
                      ? `${teamCmp.right.combat.ratedWinRatePct.toFixed(1)}%`
                      : '—',
                  unit: '%',
                },
                {
                  label: 'Roster Strength',
                  leftVal: teamCmp.left.roster.length,
                  rightVal: teamCmp.right.roster.length,
                  leftFormatted: `${teamCmp.left.roster.length} players`,
                  rightFormatted: `${teamCmp.right.roster.length} players`,
                },
                {
                  label: 'Combined Active Playtime',
                  leftVal: teamCmp.left.activity.combinedActiveSeconds,
                  rightVal: teamCmp.right.activity.combinedActiveSeconds,
                  leftFormatted: formatPlaytimeSeconds(
                    teamCmp.left.activity.combinedActiveSeconds,
                  ),
                  rightFormatted: formatPlaytimeSeconds(
                    teamCmp.right.activity.combinedActiveSeconds,
                  ),
                },
              ]}
            />

            <Suspense
              fallback={
                <div className="h-56 border border-white/10 bg-[#050408]" />
              }
            >
              <CompareChartsLazy
                leftName={teamCmp.left.name}
                rightName={teamCmp.right.name}
                leftEloHistory={teamCmp.left.eloHistory}
                rightEloHistory={teamCmp.right.eloHistory}
                leftDaily={teamCmp.left.activity.dailySeconds}
                rightDaily={teamCmp.right.activity.dailySeconds}
                leftWins={teamCmp.left.combat.ratedVictories}
                leftLosses={teamCmp.left.combat.ratedDefeats}
                rightWins={teamCmp.right.combat.ratedVictories}
                rightLosses={teamCmp.right.combat.ratedDefeats}
                leftHex={leftTeamAccent}
                rightHex={rightTeamAccent}
              />
            </Suspense>

            {/* Full Unlimited Roster & Contribution Comparison */}
            <section className="border border-white/10 bg-[#050408] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                  <Users className="h-4 w-4" />
                  Complete Roster Breakdown ({teamCmp.left.roster.length} vs{' '}
                  {teamCmp.right.roster.length})
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllRosters((v) => !v)}
                  className="min-h-[38px] border border-white/15 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4D0DE] hover:border-[#8429E8] hover:text-white"
                >
                  {showAllRosters ? 'Compact View' : 'Expand Full Rosters'}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
                {([teamCmp.left, teamCmp.right] as TeamProfileFull[]).map(
                  (team) => {
                    const visibleMembers = showAllRosters
                      ? team.roster
                      : team.roster.slice(0, 6);
                    return (
                      <div key={team.id} className="space-y-2">
                        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#A4A0AC]">
                          <span className="flex items-center gap-1.5 text-white">
                            <Shield className="h-3.5 w-3.5 text-[#8429E8]" />
                            {team.name}
                          </span>
                          <span>{team.roster.length} Total</span>
                        </div>
                        <div className="divide-y divide-white/[0.06] border border-white/10 bg-[#030206]">
                          {visibleMembers.map((m: TeamMemberProfileRef) => (
                            <button
                              key={m.uuid}
                              type="button"
                              onClick={() =>
                                navigateWithTransition(
                                  `/players/${encodeURIComponent(m.uuid)}`,
                                )
                              }
                              className="flex min-h-[46px] w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-white/[0.04]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <MinecraftHeadAvatar
                                  skin={m.skin}
                                  sizePx={24}
                                  alt={m.username}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 font-semibold text-white">
                                    <span className="truncate">{m.username}</span>
                                    {m.online && (
                                      <span className="h-1.5 w-1.5 bg-emerald-400" />
                                    )}
                                  </div>
                                  <div className="font-mono text-[10px] uppercase text-[#726E7C]">
                                    {m.role}
                                  </div>
                                </div>
                              </div>
                              <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                                <div className="text-white">
                                  {m.playerElo !== null
                                    ? `${m.playerElo} ELO`
                                    : 'Unranked'}
                                </div>
                                {m.contributionKills !== null && (
                                  <div className="text-[10px] text-[#8E8B98]">
                                    {m.contributionKills}K / {m.contributionDeaths ?? 0}D
                                  </div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            </section>
          </div>
        )}

        {/* Searchable Categorized Comparison Matrix (Shared for PvP & TvT) */}
        {hasReadyComparison && (
          <section className="border border-white/10 bg-[#050408]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
              <div className="flex flex-wrap gap-1.5">
                {activeCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setStatCategory(cat.id)}
                    className={`min-h-[38px] px-3 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                      statCategory === cat.id
                        ? 'bg-[#8429E8]/30 text-white'
                        : 'border border-white/10 text-[#8E8B98] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#726E7C]" />
                <input
                  type="text"
                  value={statFilter}
                  onChange={(e) => setStatFilter(e.target.value)}
                  placeholder="Filter comparison metrics..."
                  className="min-h-[38px] w-full border border-white/10 bg-[#0B0911] py-1.5 pr-3 pl-8 text-xs text-white placeholder-[#726E7C] outline-none focus:border-[#8429E8]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-white/10 bg-[#0B0911] font-mono uppercase tracking-wider text-[#8E8B98]">
                  <tr>
                    <th className="px-4 py-3">Verified Metric</th>
                    <th className="px-4 py-3 text-right">
                      {mode === 'players'
                        ? playerCmp?.left.username
                        : teamCmp?.left.name}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {mode === 'players'
                        ? playerCmp?.right.username
                        : teamCmp?.right.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono">
                  {filteredMatrixRows.map((row) => {
                    const leftHigher =
                      row.polarity !== 'neutral' &&
                      row.rawLeft !== undefined &&
                      row.rawLeft !== null &&
                      row.rawRight !== undefined &&
                      row.rawRight !== null &&
                      row.rawLeft > row.rawRight;
                    const rightHigher =
                      row.polarity !== 'neutral' &&
                      row.rawLeft !== undefined &&
                      row.rawLeft !== null &&
                      row.rawRight !== undefined &&
                      row.rawRight !== null &&
                      row.rawRight > row.rawLeft;
                    return (
                      <tr key={`${row.category}-${row.label}`}>
                        <td className="px-4 py-3 font-sans text-[#D4D0DE]">
                          {row.label}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${
                            leftHigher ? 'text-[#C084FC]' : 'text-white'
                          }`}
                        >
                          {row.leftVal}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${
                            rightHigher ? 'text-[#F2BC45]' : 'text-white'
                          }`}
                        >
                          {row.rightVal}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredMatrixRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-8 text-center text-[#726E7C]"
                      >
                        No comparison metrics match your current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
