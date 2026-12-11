import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowUpRight,
  GitCompare,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { ApiMeta, RegisteredTeamsPage } from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { formatNullableNumber } from '../utils/security';

const PAGE_LIMIT = 40;

export const TeamsDirectoryPage: React.FC = () => {
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { navigateWithTransition } = useRouteTransition();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [pageData, setPageData] = useState<RegisteredTeamsPage | null>(null);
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

  const loadTeams = useCallback(
    async (bypassCache = false) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setStatus((prev) => (prev === 'ready' && pageData ? prev : 'loading'));

      const res = await rivalzApiClient.getTeamsList(
        debouncedSearch,
        includeArchived,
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
    [debouncedSearch, includeArchived, offset],
  );

  useEffect(() => {
    void loadTeams();
    return () => abortRef.current?.abort();
  }, [loadTeams]);

  const handleCompareTeam = (teamId: string) => {
    const prev = preservedStateRef.current;
    if (
      prev.compareMode === 'teams' &&
      prev.compareLeftId &&
      prev.compareLeftId.toLowerCase() !== teamId.toLowerCase()
    ) {
      const left = prev.compareLeftId;
      updatePreservedState({ compareRightId: teamId });
      navigateWithTransition(
        `/compare?mode=teams&a=${encodeURIComponent(left)}&b=${encodeURIComponent(teamId)}`,
      );
    } else {
      updatePreservedState({ compareMode: 'teams', compareLeftId: teamId, compareRightId: '' });
      navigateWithTransition(`/compare?mode=teams&a=${encodeURIComponent(teamId)}`);
    }
  };

  const items = pageData?.items ?? [];
  const total = pageData?.total ?? 0;

  return (
    <div className="min-h-screen bg-[#07060A] px-4 pt-24 pb-20 text-[#F5F3F8] sm:px-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
        <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
              <Shield className="h-3.5 w-3.5" />
              <span>Rivalz Core · Team Dominion Directory</span>
            </div>
            <h1 className="font-minecraft text-4xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
              Registered Teams
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[#8E8B98]">
              Every competitive roster registered on play.rivalzsmp.fun — inspect multi-row 3D team formations, leadership hierarchy, Team ELO, and combined roster statistics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/players"
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 bg-[#050408] px-3.5 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:border-[#8429E8] hover:text-white"
            >
              <Users className="h-3.5 w-3.5" />
              Players
            </Link>
            <Link
              to="/leaderboards"
              className="inline-flex min-h-[44px] items-center border border-white/15 bg-[#050408] px-3.5 py-2 font-mono text-xs uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:border-[#8429E8] hover:text-white"
            >
              Dominion Stage
            </Link>
            <div className="flex min-h-[44px] items-center border border-white/10 bg-[#050408] px-3.5 py-2 font-mono text-xs text-[#D4D0DE] tabular-nums">
              Total Teams: <strong className="ml-1.5 text-white">{total}</strong>
            </div>
            <button
              type="button"
              onClick={() => void loadTeams(true)}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-black px-3.5 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Search + Archived Filter */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex flex-1 items-center gap-3 border border-white/15 bg-[#050408] px-4 py-3">
            <Search className="h-4 w-4 text-[#A855F7]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Filter registered teams by name or [TAG]..."
              aria-label="Filter registered teams"
              className="w-full bg-transparent text-sm text-white placeholder-[#726E7C] outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear filter"
                className="text-[#726E7C] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOffset(0);
              setIncludeArchived((v) => !v);
            }}
            aria-pressed={includeArchived}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 border px-4 py-3 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
              includeArchived
                ? 'border-[#8429E8] bg-[#8429E8]/20 text-white'
                : 'border-white/15 bg-[#050408] text-[#8E8B98] hover:text-white'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            {includeArchived ? 'Showing Archived' : 'Include Archived'}
          </button>
        </div>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadTeams(true)}
          onFixturesToggled={() => void loadTeams(true)}
        />

        {status !== 'loading' && status !== 'unavailable' && items.length === 0 && (
          <div className="border border-white/10 bg-[#050408] px-6 py-12 text-center">
            <p className="text-sm text-[#D4D0DE]">
              {debouncedSearch
                ? `No registered teams matched "${debouncedSearch}".`
                : includeArchived
                  ? 'No registered or archived teams have been recorded on Rivalz Core yet.'
                  : 'No active registered teams are listed yet on Rivalz Core.'}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[#726E7C]">
              Teams created in-game on play.rivalzsmp.fun appear here automatically once synced.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {debouncedSearch && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="inline-flex min-h-[40px] items-center border border-[#8429E8] bg-[#8429E8]/15 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-white hover:bg-[#8429E8]/30"
                >
                  Clear Filter
                </button>
              )}
              {!includeArchived && !debouncedSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setOffset(0);
                    setIncludeArchived(true);
                  }}
                  className="inline-flex min-h-[40px] items-center border border-white/15 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[#D4D0DE] hover:border-white/35 hover:text-white"
                >
                  Check Archived Teams
                </button>
              )}
              <Link
                to="/players"
                className="inline-flex min-h-[40px] items-center border border-white/15 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[#D4D0DE] hover:border-[#8429E8] hover:text-white"
              >
                Browse Players
              </Link>
            </div>
          </div>
        )}

        {items.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {items.map((team) => {
              const accent = team.colorHex || '#8429E8';
              return (
                <div
                  key={team.id}
                  className="group flex flex-col justify-between gap-4 border border-white/10 bg-[#050408] p-5 transition-colors hover:border-[#8429E8]/55 hover:bg-[#0B0912]"
                  style={{ borderTop: `2px solid ${accent}` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      to={`/teams/${encodeURIComponent(team.id)}`}
                      className="flex min-w-0 items-center gap-3.5"
                    >
                      <MinecraftBannerView
                        banner={team.banner}
                        alt={`${team.name} banner`}
                        widthPx={28}
                        heightPx={56}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {team.tag && (
                            <span
                              className="border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white"
                              style={{ borderColor: `${accent}88` }}
                            >
                              {team.tag}
                            </span>
                          )}
                          <span className="truncate font-display text-xl font-bold uppercase tracking-tight text-white">
                            {team.name}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-[#726E7C]">
                          {team.leaderUsername
                            ? `Owner: ${team.leaderUsername}`
                            : `ID: ${team.id}`}
                          {team.archived ? ' · Archived' : ''}
                        </p>
                      </div>
                    </Link>

                    <Link
                      to={`/teams/${encodeURIComponent(team.id)}`}
                      aria-label={`Open ${team.name} team profile`}
                      className="shrink-0 text-[#726E7C] transition-colors group-hover:text-[#C084FC]"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3 text-xs tabular-nums">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#726E7C]">
                        Team ELO
                      </div>
                      <div className="mt-0.5 font-mono font-bold text-white">
                        {team.teamElo !== null
                          ? formatNullableNumber(team.teamElo)
                          : 'Unrated'}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#726E7C]">
                        Roster
                      </div>
                      <div className="mt-0.5 font-mono font-medium text-[#E2E0E8]">
                        {team.memberCount}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#726E7C]">
                        Status
                      </div>
                      <div className="mt-0.5 font-mono font-medium uppercase text-[#C084FC]">
                        {team.archived ? 'Archived' : team.status || 'Active'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <Link
                      to={`/teams/${encodeURIComponent(team.id)}`}
                      className="inline-flex min-h-[44px] items-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#D4D0DE] hover:text-white"
                    >
                      Inspect Formation
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleCompareTeam(team.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98] hover:text-[#C084FC]"
                    >
                      <GitCompare className="h-3.5 w-3.5" />
                      Compare
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {total > PAGE_LIMIT && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 font-mono text-xs text-[#8E8B98]">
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
