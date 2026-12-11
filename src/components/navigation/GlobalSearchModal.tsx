import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Compass,
  Flame,
  Hammer,
  LocateFixed,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { GlobalSearchResults } from '../../types/rivalzCore';
import { rivalzApiClient } from '../../services/rivalzApiClient';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { MinecraftBannerView } from '../minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../minecraft/MinecraftHeadAvatar';
import {
  formatNullableNumber,
  formatPlaytimeSeconds,
  sanitizeDisplayText,
} from '../../utils/security';
import {
  searchStaticAtlas,
  type AtlasStaticCategory,
} from '../../data/globalSearchIndex';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

type AtlasTab =
  | 'all'
  | 'players'
  | 'teams'
  | 'concepts'
  | 'powers_weapons'
  | 'recipes'
  | 'rules_guides';

const ATLAS_TABS: Array<{ id: AtlasTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'players', label: 'Players' },
  { id: 'teams', label: 'Teams' },
  { id: 'concepts', label: 'Concepts' },
  { id: 'powers_weapons', label: 'Powers & Weapons' },
  { id: 'recipes', label: 'Recipes' },
  { id: 'rules_guides', label: 'Rules & Guides' },
];

const RECENT_SEARCHES_KEY = 'rivalz_atlas_recent_searches_v1';

function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, 6);
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string): string[] {
  const clean = sanitizeDisplayText(term, '', 48);
  if (!clean) return readRecentSearches();
  const next = [
    clean,
    ...readRecentSearches().filter(
      (prev) => prev.toLowerCase() !== clean.toLowerCase(),
    ),
  ].slice(0, 6);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

const HighlightMatch: React.FC<{ text: string; query: string }> = ({
  text,
  query,
}) => {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return <>{text}</>;

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <>
      {before}
      <mark className="bg-[#8429E8]/35 px-0.5 text-white">{match}</mark>
      {after}
    </>
  );
};

type UnifiedAtlasItem =
  | {
      kind: 'player';
      id: string;
      title: string;
      subtitle: string;
      path: string;
      jumpPath: string | null;
      skin: GlobalSearchResults['players'][number]['skin'];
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
    }
  | {
      kind: 'static';
      id: string;
      staticCategory: AtlasStaticCategory;
      badge: string;
      title: string;
      subtitle: string;
      path: string;
      accentHex?: string;
    };

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
}) => {
  const { navigateWithTransition } = useRouteTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<AtlasTab>('all');
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteResults, setRemoteResults] =
    useState<GlobalSearchResults | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveTab('all');
    setRemoteResults(null);
    setRemoteError(null);
    setActiveIndex(0);
    setRecentSearches(readRecentSearches());
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Debounced live Rivalz Core player & team directory query
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const wantsRemote =
      activeTab === 'all' || activeTab === 'players' || activeTab === 'teams';

    if (!trimmed || !wantsRemote) {
      setRemoteResults(null);
      setRemoteError(null);
      setLoadingRemote(false);
      return;
    }

    const ctrl = new AbortController();
    setLoadingRemote(true);
    setRemoteError(null);

    const timer = window.setTimeout(() => {
      void rivalzApiClient
        .searchGlobal(trimmed, ctrl.signal)
        .then((res) => {
          if (ctrl.signal.aborted) return;
          setLoadingRemote(false);
          if (res.ok && res.data) {
            setRemoteResults(res.data);
            setActiveIndex(0);
          } else {
            setRemoteResults(null);
            setRemoteError(
              res.errorMessage || 'Rivalz Core live search unavailable.',
            );
          }
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setLoadingRemote(false);
          setRemoteError('Live search failed while contacting Rivalz Core.');
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, activeTab, open]);

  const staticMatches = useMemo(() => {
    if (activeTab === 'players' || activeTab === 'teams') return [];
    const catFilter: AtlasStaticCategory | 'all' =
      activeTab === 'all' ? 'all' : activeTab;
    return searchStaticAtlas(query, catFilter, 24);
  }, [query, activeTab]);

  const flatItems = useMemo<UnifiedAtlasItem[]>(() => {
    const list: UnifiedAtlasItem[] = [];

    if (
      remoteResults &&
      (activeTab === 'all' || activeTab === 'players')
    ) {
      for (const p of remoteResults.players) {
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
                : p.activePlaytimeSeconds !== null &&
                    p.activePlaytimeSeconds > 0
                  ? `/leaderboards?category=playtime&focus=${encodeURIComponent(p.uuid)}`
                  : null,
          skin: p.skin,
          elo: p.playerElo,
          activePlaytimeSeconds: p.activePlaytimeSeconds,
          online: p.online,
        });
      }
    }

    if (remoteResults && (activeTab === 'all' || activeTab === 'teams')) {
      for (const t of remoteResults.teams) {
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
    }

    for (const s of staticMatches) {
      list.push({
        kind: 'static',
        id: s.id,
        staticCategory: s.category,
        badge: s.badge,
        title: s.title,
        subtitle: s.subtitle,
        path: s.path,
        accentHex: s.accentHex,
      });
    }

    return list;
  }, [remoteResults, staticMatches, activeTab]);

  useEffect(() => {
    setActiveIndex(0);
  }, [activeTab, flatItems.length]);

  if (!open) return null;

  const openPath = (path: string) => {
    if (query.trim()) {
      setRecentSearches(saveRecentSearch(query));
    }
    onClose();
    navigateWithTransition(path);
  };

  const clearRecents = () => {
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
    setRecentSearches([]);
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
      openPath(flatItems[activeIndex].path);
    }
  };

  const renderStaticIcon = (cat: AtlasStaticCategory, accentHex?: string) => {
    const color = accentHex || '#A855F7';
    switch (cat) {
      case 'concepts':
        return <Sparkles className="h-4 w-4" style={{ color }} />;
      case 'powers_weapons':
        return <Flame className="h-4 w-4" style={{ color }} />;
      case 'recipes':
        return <Hammer className="h-4 w-4" style={{ color }} />;
      case 'rules_guides':
        return <BookOpen className="h-4 w-4" style={{ color }} />;
    }
  };

  const showEmptyLanding =
    !query.trim() &&
    activeTab !== 'concepts' &&
    activeTab !== 'powers_weapons' &&
    activeTab !== 'recipes' &&
    activeTab !== 'rules_guides';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rivalz Atlas Global Search"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-[120] flex items-start justify-center bg-black/85 sm:px-4 sm:pt-16"
      onClick={onClose}
    >
      <div
        className="flex h-[100dvh] w-full flex-col border-white/15 bg-[#0A090F] shadow-2xl sm:h-auto sm:max-h-[82dvh] sm:max-w-3xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Bar */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Compass className="h-4 w-4 shrink-0 text-[#A855F7]" />
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none mr-2.5 h-3.5 w-3.5 shrink-0 text-[#726E7C]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rivalz Atlas: search players, teams, corruptions, weapons, recipes, or rules..."
              aria-label="Search Rivalz Atlas"
              className="min-h-[38px] w-full bg-transparent text-sm text-white placeholder-[#726E7C] outline-none"
            />
          </div>
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="inline-flex h-9 w-9 items-center justify-center text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search dialog"
            className="min-h-[36px] border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white"
          >
            ESC
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Atlas search categories"
          className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] bg-[#07060B] px-3 py-2 no-scrollbar"
        >
          {ATLAS_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[36px] shrink-0 border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                  active
                    ? 'border-[#8429E8] bg-[#8429E8]/20 text-white'
                    : 'border-white/10 bg-transparent text-[#8E8B98] hover:border-white/25 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          {showEmptyLanding && (
            <div className="space-y-6 px-2 py-4">
              {recentSearches.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                      <Clock className="h-3 w-3" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={clearRecents}
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#726E7C] hover:text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="min-h-[36px] border border-white/12 bg-[#060509] px-3 py-1 font-mono text-xs text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-white/[0.08] bg-[#060509] p-5 text-center space-y-3">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                  Rivalz Atlas · Unified Search
                </p>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-[#8E8B98]">
                  Search live Rivalz Core players and teams alongside all
                  verified Corruptions, 33 Weapons, 17 Custom Recipes, Rules,
                  and Competitive Kit policies.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => openPath('/players')}
                    className="inline-flex min-h-[40px] items-center gap-2 border border-white/15 bg-black px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-zinc-200 transition hover:border-[#8429E8] hover:text-white"
                  >
                    <Users className="h-3.5 w-3.5 text-[#A855F7]" />
                    Players Directory
                  </button>
                  <button
                    type="button"
                    onClick={() => openPath('/events')}
                    className="inline-flex min-h-[40px] items-center gap-2 border border-white/15 bg-black px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-zinc-200 transition hover:border-[#F2BC45]/60 hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#F2BC45]" />
                    Competitive Events
                  </button>
                  <button
                    type="button"
                    onClick={() => openPath('/community')}
                    className="inline-flex min-h-[40px] items-center gap-2 border border-white/15 bg-black px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-zinc-200 transition hover:border-[#8429E8] hover:text-white"
                  >
                    <Compass className="h-3.5 w-3.5 text-[#A855F7]" />
                    Rivalz Social
                  </button>
                </div>
              </div>
            </div>
          )}

          {loadingRemote && (
            <div className="px-3 py-3 font-mono text-xs uppercase tracking-[0.16em] text-[#A855F7]">
              Querying Rivalz Core live directory...
            </div>
          )}

          {!loadingRemote && remoteError && query.trim() && (
            <div className="mb-3 border border-rose-500/30 bg-rose-950/20 px-3.5 py-2.5 text-xs text-rose-200">
              {remoteError} (Showing verified local Atlas results below.)
            </div>
          )}

          {!loadingRemote &&
            query.trim() &&
            flatItems.length === 0 && (
              <div className="px-3 py-10 text-center text-sm text-[#8E8B98]">
                No players, teams, or guides matched &ldquo;{query.trim()}
                &rdquo;.
              </div>
            )}

          {flatItems.length > 0 && (
            <ul className="space-y-1.5" role="listbox" aria-label="Atlas results">
              {flatItems.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <li
                    key={`${item.kind}-${item.id}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`flex items-center justify-between gap-3 border px-3.5 py-2.5 transition ${
                      isSelected
                        ? 'border-[#8429E8]/70 bg-[#8429E8]/15'
                        : 'border-white/[0.07] bg-[#100E17] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openPath(item.path)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      {item.kind === 'player' ? (
                        <MinecraftHeadAvatar
                          skin={item.skin}
                          sizePx={32}
                          alt={item.title}
                        />
                      ) : item.kind === 'team' ? (
                        item.banner ? (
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
                        )
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/12 bg-[#07060B]">
                          {renderStaticIcon(
                            item.staticCategory,
                            item.accentHex,
                          )}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-tight text-sm font-semibold text-white">
                            <HighlightMatch text={item.title} query={query} />
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8B98]">
                            {item.kind === 'player'
                              ? item.online
                                ? 'Online'
                                : 'Offline'
                              : item.kind === 'team'
                                ? item.archived
                                  ? 'Archived Team'
                                  : 'Team'
                                : item.badge}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[#9A96A4]">
                          <HighlightMatch text={item.subtitle} query={query} />
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      {item.kind !== 'static' && item.elo !== null ? (
                        <span className="hidden font-mono text-xs text-zinc-300 sm:inline">
                          {formatNullableNumber(item.elo)} ELO
                        </span>
                      ) : item.kind === 'player' &&
                        item.activePlaytimeSeconds !== null ? (
                        <span className="hidden font-mono text-xs text-zinc-400 sm:inline">
                          {formatPlaytimeSeconds(item.activePlaytimeSeconds)}
                        </span>
                      ) : null}

                      {item.kind !== 'static' && item.jumpPath && (
                        <button
                          type="button"
                          onClick={() => openPath(item.jumpPath!)}
                          title="Locate in 3D Leaderboard"
                          className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/50 text-zinc-300 transition hover:border-[#8429E8] hover:text-white"
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openPath(item.path)}
                        aria-label={`Open ${item.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center border border-white/15 bg-black/50 text-zinc-300 transition hover:border-[#8429E8] hover:text-white"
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
