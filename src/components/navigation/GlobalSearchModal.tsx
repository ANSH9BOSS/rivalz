import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ArrowRight, Shield, LocateFixed, Users } from 'lucide-react';
import type { GlobalSearchResults } from '../../types/rivalzCore';
import { rivalzApiClient } from '../../services/rivalzApiClient';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { MinecraftBannerView } from '../minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../minecraft/MinecraftHeadAvatar';
import { formatNullableNumber, formatPlaytimeSeconds } from '../../utils/security';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

type SearchResultItem =
  | {
      kind: 'player';
      id: string;
      title: string;
      subtitle: string;
      path: string;
      jumpPath: string | null;
      skin: GlobalSearchResults['players'][number]['skin'];
      rankedPosition: number | null;
      elo: number | null;
      activePlaytimeSeconds: number | null;
      online: boolean;
    }
  | {
      kind: 'team';
      id: string;
      title: string;
      subtitle: string;
      path: string;
      jumpPath: string;
      banner: GlobalSearchResults['teams'][number]['banner'];
      elo: number | null;
      archived: boolean;
    };

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
}) => {
  const { navigateWithTransition } = useRouteTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<GlobalSearchResults | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults(null);
    setErrorMsg(null);
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setErrorMsg(null);
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    setLoading(true);
    setErrorMsg(null);

    const timer = window.setTimeout(() => {
      void rivalzApiClient
        .searchGlobal(trimmed, ctrl.signal)
        .then((res) => {
          if (ctrl.signal.aborted) return;
          setLoading(false);
          if (res.ok && res.data) {
            setResults(res.data);
            setActiveIndex(0);
          } else {
            setResults(null);
            setErrorMsg(
              res.errorMessage || 'Unable to query Rivalz Core search index.',
            );
          }
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setLoading(false);
          setErrorMsg('Search failed while contacting Rivalz Core.');
        });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, open]);

  const flatItems = useMemo<SearchResultItem[]>(() => {
    if (!results) return [];
    const list: SearchResultItem[] = [];
    for (const p of results.players) {
      const subParts: string[] = [];
      if (p.matchedPreviousName) {
        subParts.push(`Prev. IGN: ${p.matchedPreviousName}`);
      }
      if (p.rankedPosition !== null && p.rankedPosition > 0) {
        subParts.push(`Ranked #${p.rankedPosition}`);
      }
      if (p.teamName) {
        subParts.push(p.teamName);
      }
      list.push({
        kind: 'player',
        id: p.uuid,
        title: p.username,
        subtitle: subParts.join(' · ') || 'Player Profile',
        path: `/players/${encodeURIComponent(p.uuid)}`,
        jumpPath:
          p.rankedPosition && p.rankedPosition > 0
            ? `/leaderboards?category=ranked&focus=${encodeURIComponent(p.uuid)}`
            : p.playerElo !== null
              ? `/leaderboards?category=elo&focus=${encodeURIComponent(p.uuid)}`
              : p.activePlaytimeSeconds !== null && p.activePlaytimeSeconds > 0
                ? `/leaderboards?category=playtime&focus=${encodeURIComponent(p.uuid)}`
                : null,
        skin: p.skin,
        rankedPosition: p.rankedPosition,
        elo: p.playerElo,
        activePlaytimeSeconds: p.activePlaytimeSeconds,
        online: p.online,
      });
    }
    for (const t of results.teams) {
      list.push({
        kind: 'team',
        id: t.id,
        title: t.tag ? `[${t.tag}] ${t.name}` : t.name,
        subtitle: `${t.memberCount} members${t.archived ? ' · Archived' : ''}`,
        path: `/teams/${encodeURIComponent(t.id)}`,
        jumpPath: `/leaderboards?category=team_elo&focus=${encodeURIComponent(t.id)}`,
        banner: t.banner,
        elo: t.teamElo,
        archived: t.archived,
      });
    }
    return list;
  }, [results]);

  if (!open) return null;

  const openPath = (path: string, _label?: string) => {
    onClose();
    navigateWithTransition(path);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatItems.length === 0 ? 0 : (prev + 1) % flatItems.length,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatItems.length === 0
          ? 0
          : (prev - 1 + flatItems.length) % flatItems.length,
      );
    } else if (e.key === 'Enter' && flatItems[activeIndex]) {
      e.preventDefault();
      const target = flatItems[activeIndex];
      openPath(target.path, target.title);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search Rivalz Core players and teams"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-[120] flex items-start justify-center bg-black/80 px-4 pt-16 sm:pt-24"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl border border-white/15 bg-[#0A090F] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Search className="h-4 w-4 text-purple-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Minecraft username, previous IGN, UUID, or team name/tag..."
            aria-label="Search players and teams"
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="text-zinc-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search dialog"
            className="border border-white/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3">
          {!query.trim() && (
            <div className="px-3 py-8 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-400">
                Global Competitive Directory
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Search across all Rivalz players, historical Minecraft usernames, and teams.
              </p>
              <button
                type="button"
                onClick={() => openPath('/players', 'Players Directory')}
                className="mt-4 inline-flex items-center gap-2 border border-white/15 bg-black px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-200 transition hover:border-purple-400/50 hover:text-white"
              >
                <Users className="h-3.5 w-3.5 text-purple-400" />
                Browse All Registered Players
              </button>
            </div>
          )}

          {loading && (
            <div className="px-3 py-6 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400">
              Querying Rivalz Core index...
            </div>
          )}

          {!loading && errorMsg && (
            <div className="border border-rose-500/30 bg-rose-950/20 px-4 py-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {!loading && !errorMsg && query.trim() && flatItems.length === 0 && (
            <div className="px-3 py-8 text-center text-sm text-zinc-400">
              No players or teams matched &ldquo;{query.trim()}&rdquo;.
            </div>
          )}

          {!loading && flatItems.length > 0 && (
            <ul className="space-y-1.5" role="listbox" aria-label="Search results">
              {flatItems.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <li
                    key={`${item.kind}-${item.id}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`flex items-center justify-between gap-3 border px-3.5 py-2.5 transition ${
                      isSelected
                        ? 'border-purple-500/60 bg-purple-950/35'
                        : 'border-white/5 bg-[#100E17] hover:border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openPath(item.path, item.title)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      {item.kind === 'player' ? (
                        <MinecraftHeadAvatar
                          skin={item.skin}
                          sizePx={32}
                          alt={item.title}
                        />
                      ) : item.banner ? (
                        <MinecraftBannerView
                          banner={item.banner}
                          alt={`${item.title} banner`}
                          widthPx={16}
                          heightPx={32}
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/15 bg-[#171422]">
                          <Shield className="h-4 w-4 text-purple-300" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-tight text-sm font-semibold text-white">
                            {item.title}
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            {item.kind === 'player'
                              ? item.online
                                ? 'Online'
                                : 'Offline'
                              : item.archived
                                ? 'Archived Team'
                                : 'Team'}
                          </span>
                        </div>
                        <p className="truncate text-xs text-zinc-400">
                          {item.subtitle}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      {item.elo !== null ? (
                        <span className="font-mono text-xs text-zinc-300">
                          {formatNullableNumber(item.elo)} ELO
                        </span>
                      ) : item.kind === 'player' && item.activePlaytimeSeconds !== null ? (
                        <span className="font-mono text-xs text-zinc-400">
                          {formatPlaytimeSeconds(item.activePlaytimeSeconds)}
                        </span>
                      ) : null}
                      {item.jumpPath && (
                        <button
                          type="button"
                          onClick={() =>
                            openPath(item.jumpPath!, 'Rivalz Dominion')
                          }
                          title="Locate in 3D Leaderboard"
                          className="border border-white/15 bg-black/50 p-1.5 text-zinc-300 transition hover:border-purple-400/60 hover:text-white"
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openPath(item.path, item.title)}
                        aria-label={`Open ${item.title}`}
                        className="border border-white/15 bg-black/50 p-1.5 text-zinc-300 transition hover:border-purple-400/60 hover:text-white"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
