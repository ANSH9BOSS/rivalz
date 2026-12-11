import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  List,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ApiMeta,
  LeaderboardCategory,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  RankedSlotEntry,
  RegisteredTeamSummary,
  TeamProfileFull,
} from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { buildSkinFromFlatFields } from '../services/rivalzValidators';
import { rivalzWsClient, type WsConnectionState } from '../services/rivalzWsClient';
import {
  buildFallbackRosterFromTeamEntry,
  DominionStage3D,
  getDominionRankAccent,
  type DominionEntry,
} from '../components/leaderboards/DominionStage3D';
import { QuickProfileOverlay } from '../components/leaderboards/QuickProfileOverlay';
import { TeamRosterModal } from '../components/leaderboards/TeamRosterModal';
import { resolveLeaderMember } from '../engine/minecraft/teamFormationLayout';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { MaskedSlideText } from '../components/corrupted/corruptions/MaskedSlideText';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import {
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';

const CATEGORIES: Array<{
  id: LeaderboardCategory;
  label: string;
  shortLabel: string;
  metricLabel: string;
  subtitle: string;
}> = [
  {
    id: 'ranked',
    label: 'Ranked Players',
    shortLabel: 'Ranked',
    metricLabel: 'RankedSMPX',
    subtitle: 'RankedSMPX Positions #1–30',
  },
  {
    id: 'elo',
    label: 'Player ELO',
    shortLabel: 'Player ELO',
    metricLabel: 'Player ELO',
    subtitle: 'Top 20 Competitive Ratings',
  },
  {
    id: 'playtime',
    label: 'Most Playtime',
    shortLabel: 'Playtime',
    metricLabel: 'Active Time',
    subtitle: 'Top 20 Active Non-AFK Time',
  },
  {
    id: 'team_elo',
    label: 'Team ELO',
    shortLabel: 'Team ELO',
    metricLabel: 'Team ELO',
    subtitle: 'Top 20 Teams by Independent ELO',
  },
];

function isValidCategory(val: string | null): val is LeaderboardCategory {
  return (
    val === 'ranked' ||
    val === 'elo' ||
    val === 'playtime' ||
    val === 'team_elo'
  );
}

function getEntryPrimaryMetric(
  item: DominionEntry,
  category: LeaderboardCategory,
): string {
  if (item.kind === 'team') {
    return `${formatNullableNumber(item.entry.teamElo)} ELO`;
  }
  const p = item.entry;
  if (category === 'playtime') {
    return formatPlaytimeSeconds(p.activePlaytimeSeconds);
  }
  if (category === 'ranked') {
    return p.playerElo !== null
      ? `${formatNullableNumber(p.playerElo)} ELO`
      : `#${p.position}`;
  }
  return `${formatNullableNumber(p.playerElo)} ELO`;
}

function getEntryShortMetric(
  item: DominionEntry,
  category: LeaderboardCategory,
): string {
  if (item.kind === 'team') {
    return formatNullableNumber(item.entry.teamElo);
  }
  const p = item.entry;
  if (category === 'playtime') {
    return formatPlaytimeSeconds(p.activePlaytimeSeconds);
  }
  return formatNullableNumber(p.playerElo);
}

export const LeaderboardsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigateWithTransition } = useRouteTransition();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { capabilities } = usePerformance();

  const initialCatParam = searchParams.get('category');
  const initialFocusParam = searchParams.get('focus');

  const [category, setCategory] = useState<LeaderboardCategory>(() => {
    if (isValidCategory(initialCatParam)) return initialCatParam;
    const saved = preservedStateRef.current.leaderboardCategory;
    return isValidCategory(saved ?? null)
      ? (saved as LeaderboardCategory)
      : 'ranked';
  });

  const [playerEntries, setPlayerEntries] = useState<LeaderboardPlayerEntry[]>([]);
  const [teamEntries, setTeamEntries] = useState<LeaderboardTeamEntry[]>([]);
  const [directoryTeams, setDirectoryTeams] = useState<LeaderboardTeamEntry[]>([]);
  const [rankedSlots, setRankedSlots] = useState<RankedSlotEntry[]>([]);
  const [ratingEngineActive, setRatingEngineActive] = useState<boolean | undefined>(
    undefined,
  );
  const [teamSourceMode, setTeamSourceMode] = useState<'ranked' | 'directory'>('ranked');
  const [activeTeamProfile, setActiveTeamProfile] = useState<TeamProfileFull | null>(null);
  const [teamProfileCache, setTeamProfileCache] = useState<Record<string, TeamProfileFull>>({});
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(0, Math.round(preservedStateRef.current.leaderboardScrollIndex ?? 0)),
  );
  const [direction, setDirection] = useState<1 | -1>(1);
  const [inspecting, setInspecting] = useState(false);
  const [focusedMemberUuid, setFocusedMemberUuid] = useState<string | null>(null);
  const [isCharacterRotated, setIsCharacterRotated] = useState(false);
  const [resetYawSignal, setResetYawSignal] = useState(0);
  const [showStandingsDrawer, setShowStandingsDrawer] = useState(false);
  const [showTeamRosterModal, setShowTeamRosterModal] = useState(false);

  const dirRowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const wheelAccumRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const mapRegisteredTeamToEntry = useCallback(
    (t: RegisteredTeamSummary, idx: number): LeaderboardTeamEntry => {
      const lu = t.leaderUuid || '';
      const ln = t.leaderUsername || 'Team Leader';
      return {
        position: idx + 1,
        teamId: t.id,
        name: t.name,
        tag: t.tag,
        colorHex: t.colorHex ?? null,
        banner: t.banner,
        teamElo: t.teamElo ?? 1000,
        peakRating: null,
        ratedWins: null,
        ratedLosses: null,
        matchesPlayed: null,
        division: null,
        leader: {
          uuid: lu,
          username: ln,
          skin: buildSkinFromFlatFields(lu, ln, 'UNKNOWN', null),
        },
        memberCount: t.memberCount,
        onlineCount: null,
        membersPreview: [],
        kills: null,
        deaths: null,
        kdRatio: null,
      };
    },
    [],
  );

  const fetchLeaderboard = useCallback(
    async (
      cat: LeaderboardCategory,
      bypassCache = false,
      signal?: AbortSignal,
    ) => {
      setStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
      if (cat === 'team_elo') {
        const [lbSettled, dirSettled] = await Promise.allSettled([
          rivalzApiClient.getTeamLeaderboardBundle(signal, bypassCache),
          rivalzApiClient.getTeamsList('', false, 50, 0, signal, bypassCache),
        ]);
        if (signal?.aborted) return;

        const lbRes = lbSettled.status === 'fulfilled' ? lbSettled.value : null;
        const dirRes = dirSettled.status === 'fulfilled' ? dirSettled.value : null;

        const dirItems: LeaderboardTeamEntry[] =
          dirRes?.ok && dirRes.data
            ? dirRes.data.items.map((t, i) => mapRegisteredTeamToEntry(t, i))
            : [];
        setDirectoryTeams(dirItems);

        if (lbRes && lbRes.ok && lbRes.data) {
          setMeta(lbRes.meta);
          setTeamEntries(lbRes.data.entries);
          setRatingEngineActive(lbRes.data.ratingEngineActive);
          setStatus(lbRes.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(lbRes.errorMessage);
          if (lbRes.data.entries.length === 0 && dirItems.length > 0) {
            setTeamSourceMode('directory');
          }
        } else if (dirRes?.ok && dirItems.length > 0) {
          setMeta(dirRes.meta);
          setTeamEntries([]);
          setRatingEngineActive(false);
          setTeamSourceMode('directory');
          setStatus(dirRes.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(null);
        } else {
          setMeta(lbRes?.meta ?? dirRes?.meta ?? null);
          setTeamEntries([]);
          setStatus('unavailable');
          setErrorMsg(lbRes?.errorMessage ?? dirRes?.errorMessage ?? null);
        }
      } else if (cat === 'ranked') {
        const res = await rivalzApiClient.getRankedBoardSnapshot(
          signal,
          bypassCache,
        );
        if (signal?.aborted) return;
        setMeta(res.meta);
        if (res.ok && res.data) {
          setPlayerEntries(res.data.entries);
          setRankedSlots(res.data.positions);
          setRatingEngineActive(undefined);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);
        } else {
          setPlayerEntries([]);
          setRankedSlots([]);
          setStatus('unavailable');
          setErrorMsg(res.errorMessage);
        }
      } else if (cat === 'elo') {
        const res = await rivalzApiClient.getEloLeaderboardBundle(
          signal,
          bypassCache,
        );
        if (signal?.aborted) return;
        setMeta(res.meta);
        if (res.ok && res.data) {
          setPlayerEntries(res.data.entries);
          setRatingEngineActive(res.data.ratingEngineActive);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);
        } else {
          setPlayerEntries([]);
          setStatus('unavailable');
          setErrorMsg(res.errorMessage);
        }
      } else {
        const res = await rivalzApiClient.getPlaytimeLeaderboardBundle(
          signal,
          bypassCache,
          'all',
        );
        if (signal?.aborted) return;
        setMeta(res.meta);
        if (res.ok && res.data) {
          setPlayerEntries(res.data.entries);
          setRatingEngineActive(undefined);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);
        } else {
          setPlayerEntries([]);
          setStatus('unavailable');
          setErrorMsg(res.errorMessage);
        }
      }
    },
    [mapRegisteredTeamToEntry],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void fetchLeaderboard(category, false, ctrl.signal);
    updatePreservedState({ leaderboardCategory: category });
    return () => ctrl.abort();
  }, [category, fetchLeaderboard, updatePreservedState]);

  // Real-time WebSocket reconciliation + 30s passive REST sync while visible
  useEffect(() => {
    const unsubState = rivalzWsClient.subscribeState((s) => setWsState(s));
    const unsubEvents = rivalzWsClient.subscribeEvents((ev) => {
      if (
        ev.type === 'ranked_update' ||
        ev.type === 'elo_update' ||
        ev.type === 'team_elo_update' ||
        ev.type === 'team_membership' ||
        ev.type === 'player_presence' ||
        ev.type === 'revision_gap'
      ) {
        rivalzApiClient.invalidateCache('lb:');
        rivalzApiClient.invalidateCache('team-full:');
        void fetchLeaderboard(category, true);
      }
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLeaderboard(category, true);
      }
    }, 30_000);
    return () => {
      window.clearInterval(timer);
      unsubState();
      unsubEvents();
    };
  }, [category, fetchLeaderboard]);

  const effectiveTeamEntries = useMemo<LeaderboardTeamEntry[]>(() => {
    if (teamSourceMode === 'directory' && directoryTeams.length > 0) {
      return directoryTeams.map((dirItem, idx) => {
        const rankedMatch = teamEntries.find((e) => e.teamId === dirItem.teamId);
        return rankedMatch
          ? { ...rankedMatch, position: idx + 1 }
          : { ...dirItem, position: idx + 1 };
      });
    }
    if (teamEntries.length > 0) return teamEntries;
    return directoryTeams;
  }, [teamSourceMode, teamEntries, directoryTeams]);

  const isTeamDirectoryActive =
    category === 'team_elo' &&
    (ratingEngineActive === false ||
      teamSourceMode === 'directory' ||
      teamEntries.length === 0);

  const dominionEntries = useMemo<DominionEntry[]>(() => {
    if (category === 'team_elo') {
      return effectiveTeamEntries.map((entry) => ({
        kind: 'team',
        key: entry.teamId,
        rank: entry.position,
        entry,
      }));
    }
    return playerEntries.map((entry) => ({
      kind: 'player',
      key: entry.uuid,
      rank: entry.position,
      entry,
    }));
  }, [category, playerEntries, effectiveTeamEntries]);

  // Clamp index cleanly whenever dataset length changes
  useEffect(() => {
    if (dominionEntries.length === 0) return;
    setActiveIndex((prev) =>
      Math.max(0, Math.min(dominionEntries.length - 1, prev)),
    );
  }, [dominionEntries.length]);

  // Jump directly to requested entry (?focus=uuid|teamId)
  useEffect(() => {
    if (!initialFocusParam || dominionEntries.length === 0) return;
    const idx = dominionEntries.findIndex(
      (e) => e.key.toLowerCase() === initialFocusParam.toLowerCase(),
    );
    if (idx >= 0) {
      setDirection(idx >= activeIndex ? 1 : -1);
      setActiveIndex(idx);
      setInspecting(true);
      setFocusedMemberUuid(null);
      updatePreservedState({ leaderboardScrollIndex: idx });
    }
    // Intentionally respond to focus param / entries hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFocusParam, dominionEntries]);

  // Keep active row scrolled comfortably inside compact vertical directory
  useEffect(() => {
    if (inspecting || showStandingsDrawer) return;
    const rowEl = dirRowRefs.current[activeIndex];
    if (rowEl) {
      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeIndex, inspecting, showStandingsDrawer, category]);

  const safeIndex =
    dominionEntries.length > 0
      ? Math.max(0, Math.min(dominionEntries.length - 1, activeIndex))
      : 0;
  const activeEntry = dominionEntries[safeIndex] ?? null;

  // Hydrate full team roster (/members), /statistics, /analytics, /elo-history,
  // and per-member skins + capes (/players/:uuid/skin) whenever a Team is active on stage.
  useEffect(() => {
    if (!activeEntry || activeEntry.kind !== 'team') {
      setActiveTeamProfile(null);
      return;
    }

    const teamId = activeEntry.entry.teamId;
    const cached = teamProfileCache[teamId] ?? null;
    if (cached) {
      setActiveTeamProfile(cached);
    } else {
      setActiveTeamProfile(null);
    }

    const ctrl = new AbortController();
    let cancelled = false;

    const loadTeamShowcase = async () => {
      try {
        const profileRes = await rivalzApiClient.getTeamProfile(teamId, ctrl.signal);
        if (cancelled || ctrl.signal.aborted) return;

        if (profileRes.ok && profileRes.data) {
          const profile = profileRes.data;
          setActiveTeamProfile(profile);
          setTeamProfileCache((prev) => ({ ...prev, [teamId]: profile }));

          const enrichedRoster = await rivalzApiClient.enrichTeamShowcaseMembers(
            profile.roster,
            ctrl.signal,
          );
          if (cancelled || ctrl.signal.aborted) return;
          const resolvedLeader = resolveLeaderMember(
            enrichedRoster,
            profile.leader.uuid,
          );
          const hydratedProfile: TeamProfileFull = {
            ...profile,
            leader: resolvedLeader
              ? {
                  uuid: resolvedLeader.uuid,
                  username: resolvedLeader.username,
                  skin: resolvedLeader.skin,
                }
              : profile.leader,
            roster: enrichedRoster,
          };
          setActiveTeamProfile(hydratedProfile);
          setTeamProfileCache((prev) => ({ ...prev, [teamId]: hydratedProfile }));
        }
      } catch (err) {
        if (
          cancelled ||
          ctrl.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
      }
    };

    void loadTeamShowcase();
    return () => {
      cancelled = true;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEntry?.kind, activeEntry?.key]);

  const activeTeamRoster = useMemo(() => {
    if (!activeEntry || activeEntry.kind !== 'team') return [];
    if (
      activeTeamProfile &&
      activeTeamProfile.id === activeEntry.entry.teamId &&
      activeTeamProfile.roster.length > 0
    ) {
      return activeTeamProfile.roster;
    }
    return buildFallbackRosterFromTeamEntry(activeEntry.entry);
  }, [activeEntry, activeTeamProfile]);

  const selectIndex = useCallback(
    (nextIdx: number, openInspect?: boolean) => {
      if (dominionEntries.length === 0) return;
      const clamped = Math.max(
        0,
        Math.min(dominionEntries.length - 1, nextIdx),
      );
      setActiveIndex((prev) => {
        if (clamped !== prev) {
          setDirection(clamped > prev ? 1 : -1);
        }
        return clamped;
      });
      setFocusedMemberUuid(null);
      if (typeof openInspect === 'boolean') {
        setInspecting(openInspect);
      }
      updatePreservedState({ leaderboardScrollIndex: clamped });
    },
    [dominionEntries.length, updatePreservedState],
  );

  const stepIndex = useCallback(
    (delta: number) => {
      if (dominionEntries.length === 0) return;
      setDirection(delta >= 0 ? 1 : -1);
      setFocusedMemberUuid(null);
      setActiveIndex((prev) => {
        const next = Math.max(
          0,
          Math.min(dominionEntries.length - 1, prev + delta),
        );
        updatePreservedState({ leaderboardScrollIndex: next });
        return next;
      });
    },
    [dominionEntries.length, updatePreservedState],
  );

  const handleSelectCategory = (nextCat: LeaderboardCategory) => {
    if (nextCat === category) return;
    setDirection(1);
    setInspecting(false);
    setFocusedMemberUuid(null);
    setShowTeamRosterModal(false);
    setActiveIndex(0);
    setIsCharacterRotated(false);
    updatePreservedState({
      leaderboardCategory: nextCat,
      leaderboardScrollIndex: 0,
    });
    setCategory(nextCat);
    setSearchParams({ category: nextCat });
  };

  // Keyboard navigation: ArrowUp/ArrowDown traverse ranks, Escape exits modal/focus/inspect
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (showTeamRosterModal) {
          setShowTeamRosterModal(false);
        } else if (showStandingsDrawer) {
          setShowStandingsDrawer(false);
        } else if (focusedMemberUuid) {
          setFocusedMemberUuid(null);
        } else if (inspecting) {
          setInspecting(false);
        }
        return;
      }

      if (showStandingsDrawer || showTeamRosterModal) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        stepIndex(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stepIndex(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspecting, focusedMemberUuid, showStandingsDrawer, showTeamRosterModal, stepIndex]);

  // Smooth wheel step over the stage (yields to scrollable directory / drawers)
  const handleStageWheel = (e: React.WheelEvent) => {
    if (inspecting || showStandingsDrawer || showTeamRosterModal || dominionEntries.length <= 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-scroll-isolated="true"]')) return;

    const now = performance.now();
    if (now < wheelLockUntilRef.current) return;

    wheelAccumRef.current += e.deltaY;
    if (Math.abs(wheelAccumRef.current) >= 42) {
      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      wheelLockUntilRef.current = now + 135;
      stepIndex(dir);
    }
  };

  const handleResetView = () => {
    setResetYawSignal((n) => n + 1);
    setInspecting(false);
    setFocusedMemberUuid(null);
  };

  const handleSelectTeamMember = useCallback((uuid: string) => {
    setFocusedMemberUuid(uuid);
    setInspecting(true);
  }, []);

  const handleReturnToFormation = useCallback(() => {
    setFocusedMemberUuid(null);
  }, []);

  const currentMeta = CATEGORIES.find((c) => c.id === category)!;
  const reduced = capabilities.reducedMotion;
  const rankAccent = activeEntry ? getDominionRankAccent(activeEntry.rank) : '#8429E8';

  // Full Standings Table JSX shared by both Accessible Standings Drawer and WebGL-unavailable fallback
  const renderStandingsTable = (isFallbackMode: boolean) => (
    <div className="w-full overflow-x-auto">
      {category !== 'team_elo' ? (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.1] font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
            <tr>
              <th className="px-4 py-3.5">Rank</th>
              <th className="px-4 py-3.5">Player</th>
              <th className="px-4 py-3.5">Team</th>
              <th className="px-4 py-3.5">Division</th>
              <th className="px-4 py-3.5 text-right">Player ELO</th>
              <th className="px-4 py-3.5 text-right">RankedSMPX</th>
              <th className="px-4 py-3.5 text-right">K / D</th>
              <th className="px-4 py-3.5 text-right">Playtime</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] tabular-nums">
            {playerEntries.map((p, idx) => {
              const isSelected = activeEntry?.key === p.uuid;
              return (
                <tr
                  key={p.uuid}
                  className={`transition-colors hover:bg-white/[0.03] ${
                    isSelected ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <td
                    className="px-4 py-3 font-mono text-xs font-bold"
                    style={{ color: getDominionRankAccent(p.position) }}
                  >
                    #{String(p.position).padStart(2, '0')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <MinecraftHeadAvatar skin={p.skin} size={20} />
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/players/${encodeURIComponent(p.uuid)}`,
                          )
                        }
                        className="font-semibold text-white transition-colors hover:text-[#A855F7]"
                      >
                        {p.username}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#C8C4D0]">
                    {p.team ? (
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/teams/${encodeURIComponent(p.team!.id)}`,
                          )
                        }
                        className="flex items-center gap-2 hover:text-white"
                      >
                        {p.team.banner && (
                          <MinecraftBannerView
                            banner={p.team.banner}
                            alt={`${p.team.name} banner`}
                            widthPx={11}
                            heightPx={22}
                          />
                        )}
                        <span>
                          {p.team.tag ? `[${p.team.tag}] ` : ''}
                          {p.team.name}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[#5C5866]">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    <span style={{ color: p.division?.colorHex || '#8E8B98' }}>
                      {p.division?.name || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-white">
                    {formatNullableNumber(p.playerElo)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-amber-300">
                    {p.rankedPosition !== null && p.rankedPosition > 0
                      ? `#${p.rankedPosition}`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#C8C4D0]">
                    {formatNullableNumber(p.kills)} /{' '}
                    {formatNullableNumber(p.deaths)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#C8C4D0]">
                    {formatPlaytimeSeconds(p.activePlaytimeSeconds)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-3">
                      {!isFallbackMode && (
                        <button
                          type="button"
                          onClick={() => {
                            selectIndex(idx, true);
                            setShowStandingsDrawer(false);
                          }}
                          className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-white"
                        >
                          Stage
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/players/${encodeURIComponent(p.uuid)}`,
                          )
                        }
                        className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:text-[#A855F7]"
                      >
                        Profile
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/[0.1] font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
            <tr>
              <th className="px-4 py-3.5">Rank</th>
              <th className="px-4 py-3.5">Team</th>
              <th className="px-4 py-3.5">Leader</th>
              <th className="px-4 py-3.5">Division</th>
              <th className="px-4 py-3.5 text-right">Team ELO</th>
              <th className="px-4 py-3.5 text-right">Members</th>
              <th className="px-4 py-3.5 text-right">K / D</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] tabular-nums">
            {effectiveTeamEntries.map((t, idx) => {
              const isSelected = activeEntry?.key === t.teamId;
              const hydrated = teamProfileCache[t.teamId];
              const leaderName = hydrated?.leader.username || t.leader.username;
              const memberTotal = hydrated?.roster.length ?? t.memberCount;
              const kills = hydrated?.combat.lifetimeKills ?? hydrated?.combat.currentRosterKills ?? t.kills;
              const deaths = hydrated?.combat.lifetimeDeaths ?? hydrated?.combat.currentRosterDeaths ?? t.deaths;
              return (
                <tr
                  key={t.teamId}
                  className={`transition-colors hover:bg-white/[0.03] ${
                    isSelected ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <td
                    className="px-4 py-3 font-mono text-xs font-bold"
                    style={{ color: getDominionRankAccent(t.position) }}
                  >
                    #{String(t.position).padStart(2, '0')}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        navigateWithTransition(
                          `/teams/${encodeURIComponent(t.teamId)}`,
                        )
                      }
                      className="flex items-center gap-3 font-semibold text-white hover:text-[#A855F7]"
                    >
                      <MinecraftBannerView
                        banner={hydrated?.banner ?? t.banner}
                        alt={`${t.name} banner`}
                        widthPx={13}
                        heightPx={26}
                      />
                      <span>
                        {t.tag ? `[${t.tag}] ` : ''}
                        {t.name}
                      </span>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#C8C4D0]">
                    {leaderName}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px]">
                    <span style={{ color: (hydrated?.division ?? t.division)?.colorHex || '#8E8B98' }}>
                      {(hydrated?.division ?? t.division)?.name || 'Unranked'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-white">
                    {formatNullableNumber(hydrated?.teamElo ?? t.teamElo)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#C8C4D0]">
                    {memberTotal}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#C8C4D0]">
                    {formatNullableNumber(kills)} /{' '}
                    {formatNullableNumber(deaths)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-3">
                      {!isFallbackMode && (
                        <button
                          type="button"
                          onClick={() => {
                            selectIndex(idx, true);
                            setShowStandingsDrawer(false);
                          }}
                          className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-white"
                        >
                          Stage
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/teams/${encodeURIComponent(t.teamId)}`,
                          )
                        }
                        className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:text-[#A855F7]"
                      >
                        Team
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );

  // Full fallback view when WebGL is disabled/unsupported
  if (!capabilities.webglSupported) {
    return (
      <div className="min-h-screen bg-[#000000] px-5 pt-24 pb-20 text-[#F4F2F7] sm:px-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.1] pb-5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#A855F7]">
                Rivalz Dominion
              </p>
              <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white">
                {currentMeta.label}
              </h1>
            </div>
            <nav
              aria-label="Leaderboard categories"
              className="flex flex-wrap items-center gap-6"
            >
              {CATEGORIES.map((c) => {
                const active = c.id === category;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCategory(c.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative pb-2 font-mono text-xs uppercase tracking-[0.16em] transition-colors ${
                      active ? 'text-white' : 'text-[#726E7C] hover:text-white'
                    }`}
                  >
                    {c.label}
                    {active && (
                      <span className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#8429E8]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <BackendStateNotice
            status={status}
            meta={meta}
            errorMessage={errorMsg}
            onRetry={() => void fetchLeaderboard(category, true)}
            onFixturesToggled={() => void fetchLeaderboard(category, true)}
          />

          {dominionEntries.length > 0 && renderStandingsTable(true)}
        </div>
      </div>
    );
  }

  return (
    <div
      onWheel={handleStageWheel}
      className="relative h-[100dvh] min-h-[620px] w-full overflow-hidden bg-[#000000] text-[#F4F2F7]"
    >
      {/* Full-bleed Pure Black 3D Studio Character Stage */}
      {activeEntry && (
        <div className="absolute inset-0 z-0">
          <DominionStage3D
            category={category}
            activeEntry={activeEntry}
            teamRosterMembers={
              activeEntry.kind === 'team' ? activeTeamRoster : undefined
            }
            direction={direction}
            inspecting={inspecting}
            focusedMemberUuid={focusedMemberUuid}
            resetYawSignal={resetYawSignal}
            onSelectTeamMember={handleSelectTeamMember}
            onToggleInspect={() => {
              if (activeEntry.kind === 'team' && focusedMemberUuid) {
                setFocusedMemberUuid(null);
              } else {
                setInspecting((prev) => !prev);
              }
            }}
            onRotatedChange={setIsCharacterRotated}
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-black px-6 pt-20">
                <div className="w-full max-w-5xl">{renderStandingsTable(true)}</div>
              </div>
            }
          />
        </div>
      )}

      {/* Subtle Ambient Vignette Edge Readability Layer (no blur over WebGL) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, transparent 34%, rgba(0,0,0,0.52) 100%)',
        }}
      />

      {/* Top Editorial Category Navigation Bar */}
      <header className="relative z-20 mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 pt-[84px] md:px-10 lg:px-14">
        <div className="flex items-center gap-6 lg:gap-9">
          <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.26em] text-[#726E7C]">
            Dominion
          </span>
          <nav
            aria-label="Leaderboard categories"
            className="flex items-center gap-5 sm:gap-7"
          >
            {CATEGORIES.map((c) => {
              const active = c.id === category;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCategory(c.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative pb-2 text-xs sm:text-[13px] font-medium tracking-[0.02em] transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-[#726E7C] hover:text-[#D5D1DF]'
                  }`}
                >
                  <span className="hidden sm:inline">{c.label}</span>
                  <span className="sm:hidden">{c.shortLabel}</span>
                  {active && (
                    <motion.span
                      layoutId="dominion-category-underline"
                      transition={{
                        duration: reduced ? 0.01 : 0.28,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#8429E8]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quiet Utility Text Actions */}
        <div className="hidden md:flex items-center gap-5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#726E7C]">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('rivalz:open-search'))}
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <Search className="h-3 w-3" />
            <span>Search</span>
          </button>
          <button
            type="button"
            onClick={() => setShowStandingsDrawer(true)}
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
          >
            <List className="h-3 w-3" />
            <span>Full Roster</span>
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/players')}
            className="transition-colors hover:text-white"
          >
            Players
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/hall-of-fame')}
            className="transition-colors hover:text-white"
          >
            Hall of Fame
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/compare')}
            className="transition-colors hover:text-white"
          >
            Compare
          </button>
        </div>
      </header>

      {/* Unavailable / Loading State inside Studio Stage */}
      {(status === 'unavailable' ||
        (status === 'loading' && dominionEntries.length === 0)) && (
        <div className="relative z-20 mx-auto flex h-[calc(100%-150px)] max-w-2xl items-center justify-center px-6">
          <BackendStateNotice
            status={status}
            meta={meta}
            errorMessage={errorMsg}
            title={
              status === 'loading'
                ? 'Synchronizing Rivalz Dominion...'
                : 'Rivalz Dominion Telemetry Unavailable'
            }
            onRetry={() => void fetchLeaderboard(category, true)}
            onFixturesToggled={() => void fetchLeaderboard(category, true)}
          />
        </div>
      )}

      {/* Confirmed Empty / Inactive Rating Engine State (HTTP 200 with 0 populated entries) */}
      {(status === 'ready' || status === 'stale') &&
        dominionEntries.length === 0 && (
          <div
            data-scroll-isolated="true"
            className="relative z-20 mx-auto flex h-[calc(100%-140px)] max-w-5xl flex-col justify-center overflow-y-auto px-5 py-6 sm:px-10"
          >
            <div className="border border-white/15 bg-[#09080E]/90 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-purple-400">
                    {currentMeta.subtitle}
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
                    {category === 'ranked'
                      ? '0 / 30 Ranked Positions Occupied'
                      : ratingEngineActive === false
                        ? 'Competitive Rating Engine Inactive'
                        : `No ${currentMeta.label} Recorded Yet`}
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm text-zinc-400">
                    {category === 'ranked'
                      ? 'All 30 RankedSMPX positions and tier perks are configured on Rivalz Core and currently vacant. Active playtime and full player profiles remain live.'
                      : ratingEngineActive === false
                        ? 'The Rivalz Core ELO rating engine is currently offline while baseline survival statistics and active playtime tracking operate live.'
                        : 'No verified entries are recorded in this category yet.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {category !== 'playtime' && (
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('playtime')}
                      className="border border-purple-500/45 bg-purple-950/35 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-white transition hover:bg-purple-800/40"
                    >
                      View Most Playtime
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateWithTransition('/players')}
                    className="border border-white/20 bg-black px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-200 transition hover:border-purple-400 hover:text-white"
                  >
                    Browse Registered Players
                  </button>
                </div>
              </div>

              {category === 'ranked' && rankedSlots.length > 0 && (
                <div className="space-y-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">
                    Configured RankedSMPX Slots & Perks (#1–#30)
                  </div>
                  <div className="max-h-[42vh] overflow-y-auto border border-white/10">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="sticky top-0 border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="px-4 py-2.5">Slot</th>
                          <th className="px-4 py-2.5">Holder</th>
                          <th className="px-4 py-2.5 text-right">Hearts</th>
                          <th className="px-4 py-2.5 text-right">XP Mult</th>
                          <th className="px-4 py-2.5 text-right">Potion Mult</th>
                          <th className="px-4 py-2.5 text-right">Extra Slots</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono">
                        {rankedSlots.map((slot) => (
                          <tr key={slot.position} className="hover:bg-white/[0.02]">
                            <td
                              className="px-4 py-2 font-bold"
                              style={{ color: getDominionRankAccent(slot.position) }}
                            >
                              #{String(slot.position).padStart(2, '0')}
                            </td>
                            <td className="px-4 py-2 text-zinc-500">
                              {slot.occupied && slot.holderUsername
                                ? slot.holderUsername
                                : 'Vacant Slot'}
                            </td>
                            <td className="px-4 py-2 text-right text-zinc-300">
                              {slot.perks.hearts !== null ? `${slot.perks.hearts}` : '—'}
                            </td>
                            <td className="px-4 py-2 text-right text-zinc-300">
                              {slot.perks.xpMultiplier !== null
                                ? `${slot.perks.xpMultiplier}x`
                                : '—'}
                            </td>
                            <td className="px-4 py-2 text-right text-zinc-300">
                              {slot.perks.potionMultiplier !== null
                                ? `${slot.perks.potionMultiplier}x`
                                : '—'}
                            </td>
                            <td className="px-4 py-2 text-right text-zinc-300">
                              {slot.perks.extraSlots !== null
                                ? `+${slot.perks.extraSlots}`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      {/* DESKTOP 3-COLUMN COMPOSITION */}
      {activeEntry && (
        <div className="pointer-events-none relative z-10 mx-auto hidden h-[calc(100%-120px)] max-w-[1440px] grid-cols-12 items-center px-10 pb-8 lg:grid lg:px-14">
          {/* LEFT: Oversized Rank Number, Identity, Essential Hairline Stats, View Profile */}
          <div className="pointer-events-auto col-span-4 flex flex-col justify-center pr-6">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[#726E7C]">
              <span>
                {isTeamDirectoryActive
                  ? 'Teams Directory · Unranked'
                  : currentMeta.subtitle}
              </span>
              {category === 'team_elo' &&
                teamEntries.length > 0 &&
                directoryTeams.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTeamSourceMode((prev) =>
                        prev === 'ranked' ? 'directory' : 'ranked',
                      )
                    }
                    className="underline text-[#A4A0AC] transition-colors hover:text-white"
                  >
                    {teamSourceMode === 'ranked' ? 'All Teams' : 'Ranked Only'}
                  </button>
                )}
            </div>

            <MaskedSlideText
              textKey={`rank-${activeEntry.key}-${category}`}
              direction={direction}
              reducedMotion={reduced}
              className="mt-2"
            >
              <div
                className="font-display text-[82px] xl:text-[98px] font-extrabold leading-[0.88] tracking-[-0.05em] tabular-nums select-none"
                style={{ color: rankAccent }}
              >
                {String(activeEntry.rank).padStart(2, '0')}
              </div>
            </MaskedSlideText>

            <MaskedSlideText
              textKey={`name-${activeEntry.key}-${category}`}
              direction={direction}
              reducedMotion={reduced}
              className="mt-4"
            >
              {activeEntry.kind === 'player' ? (
                <div>
                  <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-[-0.025em] text-white">
                    {activeEntry.entry.username}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8E8B98]">
                    {activeEntry.entry.division && (
                      <span
                        style={{
                          color:
                            activeEntry.entry.division.colorHex || '#C8C4D0',
                        }}
                      >
                        {activeEntry.entry.division.name}
                      </span>
                    )}
                    {activeEntry.entry.rankedPosition !== null &&
                      activeEntry.entry.rankedPosition > 0 && (
                        <>
                          <span className="text-[#45414F]">·</span>
                          <span className="text-amber-300">
                            RankedSMPX #{activeEntry.entry.rankedPosition}
                          </span>
                        </>
                      )}
                    {activeEntry.entry.team && (
                      <>
                        <span className="text-[#45414F]">·</span>
                        <span className="text-[#C8C4D0]">
                          {activeEntry.entry.team.tag
                            ? `[${activeEntry.entry.team.tag}] `
                            : ''}
                          {activeEntry.entry.team.name}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                (() => {
                  const t = activeEntry.entry;
                  const hydrated =
                    activeTeamProfile && activeTeamProfile.id === t.teamId
                      ? activeTeamProfile
                      : null;
                  const leaderObj = resolveLeaderMember(
                    activeTeamRoster,
                    hydrated?.leader.uuid ?? t.leader.uuid,
                  );
                  const leaderName =
                    hydrated?.leader.username ||
                    leaderObj?.username ||
                    t.leader.username;
                  const totalMembers = Math.max(
                    activeTeamRoster.length,
                    t.memberCount,
                  );
                  const onlineCount =
                    hydrated?.onlineMemberCount ??
                    activeTeamRoster.filter((m) => m.online).length;
                  const divObj = hydrated?.division ?? t.division;
                  return (
                    <div className="flex items-center gap-3.5">
                      <MinecraftBannerView
                        banner={hydrated?.banner ?? t.banner}
                        alt={`${t.name} banner`}
                        widthPx={20}
                        heightPx={40}
                      />
                      <div className="min-w-0">
                        <h1 className="truncate font-display text-3xl xl:text-4xl font-bold tracking-[-0.025em] text-white">
                          {t.tag ? `[${t.tag}] ` : ''}
                          {t.name}
                        </h1>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8E8B98] tabular-nums">
                          <span>Led by {leaderName}</span>
                          <span className="text-[#45414F]">·</span>
                          <span>{totalMembers} Members</span>
                          <span className="text-[#45414F]">·</span>
                          <span
                            className={
                              onlineCount > 0 ? 'text-emerald-400' : 'text-[#8E8B98]'
                            }
                          >
                            {onlineCount} Online
                          </span>
                          {divObj && (
                            <>
                              <span className="text-[#45414F]">·</span>
                              <span style={{ color: divObj.colorHex }}>
                                {divObj.name}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </MaskedSlideText>

            {/* Minimal Hairline Stat Rows (zero boxes) */}
            <dl className="mt-5 max-w-[330px] divide-y divide-white/[0.08] border-t border-b border-white/[0.08] text-xs tabular-nums">
              {activeEntry.kind === 'player' ? (
                <>
                  <div className="flex items-baseline justify-between py-2.5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                      {currentMeta.metricLabel}
                    </dt>
                    <dd className="font-mono text-sm font-bold text-white">
                      {getEntryPrimaryMetric(activeEntry, category)}
                    </dd>
                  </div>
                  {activeEntry.entry.kills !== null ||
                  activeEntry.entry.deaths !== null ? (
                    <div className="flex items-baseline justify-between py-2.5">
                      <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                        Kills / Deaths
                      </dt>
                      <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                        {formatNullableNumber(activeEntry.entry.kills)} /{' '}
                        {formatNullableNumber(activeEntry.entry.deaths)}
                      </dd>
                    </div>
                  ) : (
                    <div className="flex items-baseline justify-between py-2.5">
                      <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                        Total Online
                      </dt>
                      <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                        {formatPlaytimeSeconds(
                          activeEntry.entry.totalOnlineSeconds ??
                            activeEntry.entry.activePlaytimeSeconds,
                        )}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between py-2.5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                      Active Playtime
                    </dt>
                    <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                      {formatPlaytimeSeconds(
                        activeEntry.entry.activePlaytimeSeconds,
                      )}
                    </dd>
                  </div>
                </>
              ) : (
                (() => {
                  const t = activeEntry.entry;
                  const hydrated =
                    activeTeamProfile && activeTeamProfile.id === t.teamId
                      ? activeTeamProfile
                      : null;
                  const elo = hydrated?.teamElo ?? t.teamElo;
                  const kills =
                    hydrated?.combat.lifetimeKills ??
                    hydrated?.combat.currentRosterKills ??
                    t.kills;
                  const deaths =
                    hydrated?.combat.lifetimeDeaths ??
                    hydrated?.combat.currentRosterDeaths ??
                    t.deaths;
                  const kdRatio = hydrated?.combat.lifetimeKd ?? t.kdRatio;
                  const wins = hydrated?.combat.ratedVictories ?? t.ratedWins ?? null;
                  const losses = hydrated?.combat.ratedDefeats ?? t.ratedLosses ?? null;
                  const recentForm =
                    hydrated?.recentPerformanceSummary?.recentForm ?? [];

                  return (
                    <>
                      <div className="flex items-baseline justify-between py-2">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                          Team ELO
                        </dt>
                        <dd className="font-mono text-sm font-bold text-white">
                          {formatNullableNumber(elo)}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between py-2">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                          Kills / Deaths (K/D)
                        </dt>
                        <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                          {formatNullableNumber(kills)} / {formatNullableNumber(deaths)}
                          <span className="ml-2 text-xs text-[#8E8B98]">
                            ({formatNullableNumber(kdRatio, 2)})
                          </span>
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between py-2">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                          Rated Wins / Losses
                        </dt>
                        <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                          {formatNullableNumber(wins)} / {formatNullableNumber(losses)}
                        </dd>
                      </div>
                      <div className="flex items-baseline justify-between py-2">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                          Recent Form
                        </dt>
                        <dd className="font-mono text-xs">
                          {recentForm.length > 0 ? (
                            <span className="flex items-center gap-1.5 font-bold">
                              {recentForm.map((r, i) => (
                                <span
                                  key={i}
                                  className={
                                    r === 'W'
                                      ? 'text-emerald-400'
                                      : r === 'L'
                                        ? 'text-rose-400'
                                        : 'text-[#8E8B98]'
                                  }
                                >
                                  {r}
                                </span>
                              ))}
                            </span>
                          ) : (
                            <span className="text-[#726E7C]">No rated matches</span>
                          )}
                        </dd>
                      </div>
                    </>
                  );
                })()
              )}
            </dl>

            {/* Primary Action */}
            <div className="mt-5 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => setInspecting((prev) => !prev)}
                className="inline-flex items-center gap-2 border border-white/25 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-white transition-colors hover:border-[#8429E8] hover:bg-[#8429E8]/15"
              >
                <span>
                  {inspecting
                    ? 'Close Inspect'
                    : activeEntry.kind === 'team'
                      ? 'Inspect Team'
                      : 'View Profile'}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
              </button>

              {activeEntry.kind === 'team' && (
                <button
                  type="button"
                  onClick={() => setShowTeamRosterModal(true)}
                  className="inline-flex items-center gap-1.5 border border-white/15 px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D5D1DF] transition-colors hover:border-[#8429E8] hover:text-white"
                >
                  <Users className="h-3.5 w-3.5 text-[#A855F7]" />
                  <span>
                    Roster ({Math.max(activeTeamRoster.length, activeEntry.entry.memberCount)})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  navigateWithTransition(
                    activeEntry.kind === 'player'
                      ? `/players/${encodeURIComponent(activeEntry.entry.uuid)}`
                      : `/teams/${encodeURIComponent(activeEntry.entry.teamId)}`,
                  )
                }
                className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#8E8B98] transition-colors hover:text-white"
              >
                Full Stats
              </button>
            </div>

            {status === 'stale' && (
              <div className="mt-4 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-amber-300">
                <span>Stale Cache</span>
                <button
                  type="button"
                  onClick={() => void fetchLeaderboard(category, true)}
                  className="underline hover:text-white"
                >
                  Retry Sync
                </button>
              </div>
            )}
          </div>

          {/* CENTER: Unobstructed Interactive 3D Character + Minimal Footer Anchor */}
          <div className="col-span-4 flex h-full flex-col justify-end items-center pb-2">
            <div className="pointer-events-auto flex items-center gap-4">
              <button
                type="button"
                onClick={() => stepIndex(-1)}
                disabled={safeIndex <= 0}
                aria-label="Previous rank"
                className="p-1.5 text-[#726E7C] transition-colors hover:text-white disabled:opacity-25"
              >
                <ChevronUp className="h-4 w-4" />
              </button>

              <span className="font-mono text-[11px] tracking-[0.18em] text-[#8E8B98] tabular-nums">
                {String(activeEntry.rank).padStart(2, '0')} /{' '}
                {String(dominionEntries.length).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={() => stepIndex(1)}
                disabled={safeIndex >= dominionEntries.length - 1}
                aria-label="Next rank"
                className="p-1.5 text-[#726E7C] transition-colors hover:text-white disabled:opacity-25"
              >
                <ChevronDown className="h-4 w-4" />
              </button>

              {activeEntry.kind === 'team' && focusedMemberUuid && (
                <button
                  type="button"
                  onClick={handleReturnToFormation}
                  className="ml-1 inline-flex items-center gap-1.5 border border-white/20 bg-black/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white transition-colors hover:border-[#8429E8]"
                >
                  <ArrowLeft className="h-3 w-3 text-[#A855F7]" />
                  Full Formation
                </button>
              )}

              {(isCharacterRotated || inspecting || Boolean(focusedMemberUuid)) && (
                <button
                  type="button"
                  onClick={handleResetView}
                  className="ml-1 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98] transition-colors hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset View
                </button>
              )}
            </div>

            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#5C5866]">
              {activeEntry.kind === 'team'
                ? 'Drag to rotate · Hover or click any member · Scroll or keys to browse'
                : 'Drag to rotate · Scroll or keys to browse · Click character to inspect'}
            </p>
          </div>

          {/* RIGHT: Compact Vertical Directory OR Statistical Inspection Panel */}
          <div className="pointer-events-auto col-span-4 flex justify-end items-center pl-4">
            <AnimatePresence mode="wait">
              {inspecting ? (
                <motion.div
                  key={`inspect-${activeEntry.key}`}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, x: 18 }}
                  transition={{
                    duration: reduced ? 0.01 : 0.28,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="w-full flex justify-end"
                >
                  <QuickProfileOverlay
                    selected={activeEntry}
                    teamProfile={
                      activeEntry.kind === 'team' ? activeTeamProfile : null
                    }
                    isDirectoryMode={isTeamDirectoryActive}
                    focusedMemberUuid={focusedMemberUuid}
                    onSelectTeamMember={handleSelectTeamMember}
                    onReturnToFormation={handleReturnToFormation}
                    onOpenFullRoster={() => setShowTeamRosterModal(true)}
                    onClose={() => {
                      setInspecting(false);
                      setFocusedMemberUuid(null);
                    }}
                    onInspectFullProfile={(path) => {
                      updatePreservedState({
                        leaderboardCategory: category,
                        leaderboardScrollIndex: safeIndex,
                      });
                      navigateWithTransition(path);
                    }}
                  />
                </motion.div>
              ) : (
                <motion.aside
                  key="directory"
                  initial={reduced ? { opacity: 0 } : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, x: 12 }}
                  transition={{
                    duration: reduced ? 0.01 : 0.24,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  aria-label="Ranked directory"
                  className="w-full max-w-[300px]"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                    <span>Standings</span>
                    <span className="tabular-nums">
                      {wsState === 'connected' ? 'Live' : 'Synced'} ·{' '}
                      {dominionEntries.length}
                    </span>
                  </div>

                  <div
                    data-scroll-isolated="true"
                    className="max-h-[400px] overflow-y-auto divide-y divide-white/[0.05] pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {dominionEntries.map((item, idx) => {
                      const active = idx === safeIndex;
                      const accent = getDominionRankAccent(item.rank);
                      return (
                        <button
                          key={item.key}
                          ref={(el) => {
                            dirRowRefs.current[idx] = el;
                          }}
                          type="button"
                          onClick={() => {
                            if (active) {
                              setInspecting(true);
                            } else {
                              selectIndex(idx);
                            }
                          }}
                          className={`group flex w-full items-center justify-between gap-2.5 py-2 pl-2.5 pr-1 text-left transition-colors ${
                            active
                              ? 'border-l-2 bg-white/[0.04] text-white'
                              : 'border-l-2 border-transparent text-[#8E8B98] hover:text-white'
                          }`}
                          style={
                            active ? { borderLeftColor: accent } : undefined
                          }
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="w-5 shrink-0 font-mono text-[11px] font-bold tabular-nums"
                              style={{
                                color: active ? accent : '#5C5866',
                              }}
                            >
                              {String(item.rank).padStart(2, '0')}
                            </span>

                            {item.kind === 'player' ? (
                              <MinecraftHeadAvatar
                                skin={item.entry.skin}
                                size={18}
                                className="shrink-0"
                              />
                            ) : (
                              <MinecraftBannerView
                                banner={item.entry.banner}
                                alt={`${item.entry.name} banner`}
                                widthPx={10}
                                heightPx={20}
                                className="shrink-0"
                              />
                            )}

                            <span className="truncate text-[13px] font-medium">
                              {item.kind === 'player'
                                ? item.entry.username
                                : item.entry.name}
                            </span>
                          </div>

                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#A4A0AC] group-hover:text-white">
                            {getEntryShortMetric(item, category)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.08] pt-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                    <button
                      type="button"
                      onClick={() => selectIndex(0)}
                      className="transition-colors hover:text-white"
                    >
                      Top #01
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowStandingsDrawer(true)}
                      className="transition-colors hover:text-white"
                    >
                      All {dominionEntries.length} Entries
                    </button>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* DEDICATED MOBILE & TABLET COMPOSITION (< lg) */}
      {activeEntry && (
        <div
          className="pointer-events-none relative z-10 flex h-[calc(100%-116px)] flex-col justify-between px-5 pb-6 lg:hidden"
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              touchSwipeStartRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
              };
            }
          }}
          onTouchEnd={(e) => {
            if (!touchSwipeStartRef.current || inspecting) return;
            const dx = e.changedTouches[0].clientX - touchSwipeStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchSwipeStartRef.current.y;
            touchSwipeStartRef.current = null;
            if (Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx)) {
              stepIndex(dy < 0 ? 1 : -1);
            }
          }}
        >
          {/* Upper stage rank indicator */}
          <div className="flex items-start justify-between pt-3">
            <MaskedSlideText
              textKey={`m-rank-${activeEntry.key}-${category}`}
              direction={direction}
              reducedMotion={reduced}
            >
              <span
                className="font-display text-5xl font-extrabold leading-none tracking-[-0.04em] tabular-nums"
                style={{ color: rankAccent }}
              >
                {String(activeEntry.rank).padStart(2, '0')}
              </span>
            </MaskedSlideText>

            <div className="pointer-events-auto flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              {activeEntry.kind === 'team' && (
                <button
                  type="button"
                  onClick={() => setShowTeamRosterModal(true)}
                  className="border border-white/15 px-2.5 py-1.5 text-white"
                >
                  Members
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowStandingsDrawer(true)}
                className="border border-white/15 px-2.5 py-1.5 text-white"
              >
                {category === 'team_elo' ? 'Teams' : 'Roster'}
              </button>
              <button
                type="button"
                onClick={() => stepIndex(-1)}
                disabled={safeIndex <= 0}
                aria-label="Previous rank"
                className="border border-white/15 p-1.5 text-white disabled:opacity-30"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepIndex(1)}
                disabled={safeIndex >= dominionEntries.length - 1}
                aria-label="Next rank"
                className="border border-white/15 p-1.5 text-white disabled:opacity-30"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Lower Editorial Info Dock */}
          <div className="pointer-events-auto border-t border-white/[0.1] bg-[#000000]/90 pt-4">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
                  {isTeamDirectoryActive ? 'Teams Directory' : currentMeta.label} · #{activeEntry.rank}
                </div>
                <h1 className="mt-0.5 truncate font-display text-2xl font-bold text-white">
                  {activeEntry.kind === 'player'
                    ? activeEntry.entry.username
                    : activeEntry.entry.name}
                </h1>
                <div className="mt-1 font-mono text-xs text-[#C8C4D0] tabular-nums">
                  {getEntryPrimaryMetric(activeEntry, category)}
                  {' · '}
                  {activeEntry.kind === 'player'
                    ? `K/D ${formatNullableNumber(activeEntry.entry.kills)}/${formatNullableNumber(activeEntry.entry.deaths)}`
                    : `${Math.max(activeTeamRoster.length, activeEntry.entry.memberCount)} Members`}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {activeEntry.kind === 'team' && focusedMemberUuid && (
                  <button
                    type="button"
                    onClick={handleReturnToFormation}
                    className="border border-white/25 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-white"
                  >
                    Formation
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInspecting(true)}
                  className="border border-white/25 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white"
                >
                  Inspect
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Inspection Drawer Sheet (< lg) */}
      <AnimatePresence>
        {inspecting && activeEntry && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: reduced ? 0.01 : 0.24 }}
            className="fixed inset-x-0 bottom-0 z-30 flex max-h-[82dvh] justify-center overflow-y-auto border-t border-white/[0.15] bg-[#050508] p-5 lg:hidden"
            data-scroll-isolated="true"
          >
            <QuickProfileOverlay
              selected={activeEntry}
              teamProfile={activeEntry.kind === 'team' ? activeTeamProfile : null}
              isDirectoryMode={isTeamDirectoryActive}
              focusedMemberUuid={focusedMemberUuid}
              onSelectTeamMember={handleSelectTeamMember}
              onReturnToFormation={handleReturnToFormation}
              onOpenFullRoster={() => setShowTeamRosterModal(true)}
              onClose={() => {
                setInspecting(false);
                setFocusedMemberUuid(null);
              }}
              onInspectFullProfile={(path) => {
                updatePreservedState({
                  leaderboardCategory: category,
                  leaderboardScrollIndex: safeIndex,
                });
                navigateWithTransition(path);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Complete Team Roster Modal (Unrestricted Roster Size) */}
      {activeEntry?.kind === 'team' && (
        <TeamRosterModal
          isOpen={showTeamRosterModal}
          teamId={activeEntry.entry.teamId}
          teamName={activeEntry.entry.name}
          teamTag={activeEntry.entry.tag}
          banner={activeTeamProfile?.banner ?? activeEntry.entry.banner}
          leaderUuid={activeTeamProfile?.leader.uuid ?? activeEntry.entry.leader.uuid}
          teamElo={activeTeamProfile?.teamElo ?? activeEntry.entry.teamElo}
          divisionName={
            (activeTeamProfile?.division ?? activeEntry.entry.division)?.name ?? null
          }
          divisionColorHex={
            (activeTeamProfile?.division ?? activeEntry.entry.division)?.colorHex
          }
          members={activeTeamRoster}
          focusedMemberUuid={focusedMemberUuid}
          onFocusMemberIn3D={handleSelectTeamMember}
          onOpenPlayerProfile={(uuid) => {
            setShowTeamRosterModal(false);
            updatePreservedState({
              leaderboardCategory: category,
              leaderboardScrollIndex: safeIndex,
            });
            navigateWithTransition(`/players/${encodeURIComponent(uuid)}`);
          }}
          onClose={() => setShowTeamRosterModal(false)}
        />
      )}

      {/* Accessible Full Standings Drawer */}
      <AnimatePresence>
        {showStandingsDrawer && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${currentMeta.label} full standings`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.2 }}
            className="fixed inset-0 z-40 overflow-y-auto bg-[#000000]/96 px-5 pt-24 pb-16 sm:px-10"
            data-scroll-isolated="true"
          >
            <div className="mx-auto max-w-6xl">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.1] pb-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#A855F7]">
                    Rivalz Dominion · Verified Telemetry
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white">
                    {isTeamDirectoryActive ? 'Teams Directory' : currentMeta.label} — All{' '}
                    {dominionEntries.length} Entries
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStandingsDrawer(false)}
                  aria-label="Close standings"
                  className="inline-flex items-center gap-2 border border-white/15 px-3.5 py-2 font-mono text-xs uppercase tracking-[0.16em] text-white hover:border-[#8429E8]"
                >
                  <X className="h-3.5 w-3.5" />
                  Close
                </button>
              </div>
              {renderStandingsTable(false)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
