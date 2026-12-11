import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Clock,
  GitCompare,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type {
  ApiMeta,
  RegisteredPlayersPage,
} from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import {
  formatIsoDateShort,
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';

const PAGE_LIMIT = 40;

export const PlayersDirectoryPage: React.FC = () => {
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { navigateWithTransition } = useRouteTransition();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [pageData, setPageData] = useState<RegisteredPlayersPage | null>(null);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setOffset(0);
      setDebouncedSearch(searchInput.trim());
    }, 240);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadPlayers = useCallback(
    async (bypassCache = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setStatus((prev) => (prev === 'ready' && pageData ? prev : 'loading'));

      const res = await rivalzApiClient.getPlayersList(
        debouncedSearch,
        PAGE_LIMIT,
        offset,
        ctrl.signal,
        bypassCache,
      );
      if (ctrl.signal.aborted) return;

      setMeta(res.meta);
      if (res.ok && res.data) {
        setPageData(res.data);
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);
      } else {
        setStatus('unavailable');
        setErrorMsg(res.errorMessage);
      }
    },
    [debouncedSearch, offset],
  );

  useEffect(() => {
    void loadPlayers();
    return () => abortRef.current?.abort();
  }, [loadPlayers]);

  const handleComparePlayer = (uuid: string) => {
    const prev = preservedStateRef.current;
    if (
      prev.compareMode === 'players' &&
      prev.compareLeftId &&
      prev.compareLeftId.toLowerCase() !== uuid.toLowerCase()
    ) {
      const left = prev.compareLeftId;
      updatePreservedState({ compareRightId: uuid });
      navigateWithTransition(
        `/compare?mode=players&a=${encodeURIComponent(left)}&b=${encodeURIComponent(uuid)}`,
      );
    } else {
      updatePreservedState({ compareMode: 'players', compareLeftId: uuid, compareRightId: '' });
      navigateWithTransition(`/compare?mode=players&a=${encodeURIComponent(uuid)}`);
    }
  };

  const items = pageData?.items ?? [];
  const total = pageData?.total ?? 0;

  return (
    <div className="min-h-screen bg-[#07060A] px-4 pb-20 pt-24 text-white sm:px-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
        <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-purple-400">
              <Users className="h-3.5 w-3.5" />
              <span>Rivalz Core · Player Directory</span>
            </div>
            <h1 className="font-minecraft text-3xl font-bold tracking-[-0.01em] sm:text-5xl">
              Registered Players
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Every verified Minecraft account recorded on play.rivalzsmp.fun —
              search by IGN or inspect lifetime world statistics, advancements,
              and active playtime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/teams"
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 bg-[#050408] px-3.5 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:border-[#8429E8] hover:text-white"
            >
              <Shield className="h-3.5 w-3.5" />
              Teams
            </Link>
            <div className="flex min-h-[44px] items-center border border-white/10 bg-[#050408] px-3.5 py-2 font-mono text-xs text-zinc-300 tabular-nums">
              Total Profiles: <strong className="ml-1.5 text-white">{total}</strong>
            </div>
            <button
              type="button"
              onClick={() => void loadPlayers(true)}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-black px-3.5 py-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-300 transition hover:border-purple-400/50 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-3 border border-white/15 bg-[#0A090F] px-4 py-3">
          <Search className="h-4 w-4 text-purple-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Filter registered players by Minecraft username..."
            aria-label="Filter registered players"
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="Clear filter"
              className="text-zinc-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadPlayers(true)}
          onFixturesToggled={() => void loadPlayers(true)}
        />

        {status !== 'loading' && status !== 'unavailable' && items.length === 0 && (
          <div className="border border-white/10 bg-[#0A090F] px-6 py-12 text-center text-sm text-zinc-400">
            No registered players matched &ldquo;{debouncedSearch || 'current query'}&rdquo;.
          </div>
        )}

        {items.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {items.map((player) => (
              <div
                key={player.uuid}
                className="group flex flex-col justify-between gap-4 border border-white/10 bg-[#0A090F] p-5 transition hover:border-purple-500/45 hover:bg-[#100D18]"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link
                    to={`/players/${encodeURIComponent(player.uuid)}`}
                    className="flex min-w-0 flex-1 items-center gap-3.5"
                  >
                    <MinecraftHeadAvatar
                      skin={player.skin}
                      sizePx={44}
                      alt={player.username}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-tight text-lg font-bold tracking-tight text-white">
                          {player.username}
                        </span>
                        <span
                          className={`inline-block h-2 w-2 shrink-0 ${
                            player.online ? 'bg-emerald-400' : 'bg-zinc-600'
                          }`}
                          title={player.online ? 'Online' : 'Offline'}
                        />
                      </div>
                      <p className="truncate font-mono text-[11px] text-zinc-500">
                        {player.uuidKind ? `${player.uuidKind} · ` : ''}
                        {player.uuid.slice(0, 8)}...
                      </p>
                    </div>
                  </Link>
                  <Link
                    to={`/players/${encodeURIComponent(player.uuid)}`}
                    aria-label={`Open ${player.username} player profile`}
                    className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center text-zinc-600 transition group-hover:text-purple-300"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-white/5 pt-3 text-xs tabular-nums">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Playtime
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 truncate font-medium text-zinc-200">
                      <Clock className="h-3 w-3 shrink-0 text-purple-400" />
                      <span className="truncate">
                        {player.activePlaytimeSeconds !== null
                          ? formatPlaytimeSeconds(player.activePlaytimeSeconds)
                          : '0s'}
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Ranked
                    </div>
                    <div className="mt-0.5 truncate font-medium text-zinc-200">
                      {player.currentRank ? `#${player.currentRank}` : 'Unranked'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      ELO
                    </div>
                    <div className="mt-0.5 truncate font-medium text-zinc-200">
                      {player.rating !== null
                        ? formatNullableNumber(player.rating)
                        : 'Unrated'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  <span>Joined {formatIsoDateShort(player.firstJoinedAtIso)}</span>
                  <span>Last seen {formatIsoDateShort(player.lastSeenAtIso)}</span>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-white/5 pt-3">
                  <Link
                    to={`/players/${encodeURIComponent(player.uuid)}`}
                    className="inline-flex min-h-[44px] items-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4D0DE] hover:text-white"
                  >
                    Inspect Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleComparePlayer(player.uuid)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98] hover:text-[#C084FC]"
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    Compare
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {total > PAGE_LIMIT && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 font-mono text-xs text-zinc-400">
            <span>
              Showing {offset + 1}–{Math.min(total, offset + items.length)} of{' '}
              {total}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE_LIMIT))}
                className="min-h-[44px] border border-white/15 px-4 py-1.5 uppercase tracking-wider disabled:opacity-35"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={offset + PAGE_LIMIT >= total}
                onClick={() => setOffset(offset + PAGE_LIMIT)}
                className="min-h-[44px] border border-white/15 px-4 py-1.5 uppercase tracking-wider disabled:opacity-35"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
