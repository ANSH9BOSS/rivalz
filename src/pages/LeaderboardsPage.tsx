import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GitCompare,
  Layers,
  List,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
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
import type { CharacterPoseMode } from '../engine/minecraft/MinecraftSkinEngine';
import {
  buildFallbackRosterFromTeamEntry,
  DominionStage3D,
  getDominionRankAccent,
  type DominionEntry,
  type DominionStageHandle,
  type StageCameraPreset,
  type StageLightingPreset,
} from '../components/leaderboards/DominionStage3D';
import { QuickProfileOverlay } from '../components/leaderboards/QuickProfileOverlay';
import { TeamRosterModal } from '../components/leaderboards/TeamRosterModal';
import { resolveLeaderMember } from '../engine/minecraft/teamFormationLayout';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { MaskedSlideText } from '../components/corrupted/corruptions/MaskedSlideText';
import { getRankSpec, RANKED_PLUGIN_CONFIG } from '../data/rankedSmpRegistry';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { useAudio } from '../engine/audio/AudioContext';
import {
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';

const CATEGORIES: Array<{
  id: LeaderboardCategory;
  label: string;
  shortLabel: string;
  title: string;
  metricLabel: string;
  subtitle: string;
}> = [
  {
    id: 'ranked',
    label: 'Ranked — The Hierarchy',
    shortLabel: 'Ranked',
    title: 'The Hierarchy',
    metricLabel: 'RankedSMPX',
    subtitle: 'RankedSMPX · Positions #01–#30',
  },
  {
    id: 'elo',
    label: 'Player ELO — The Ascension',
    shortLabel: 'Player ELO',
    title: 'The Ascension',
    metricLabel: 'Player ELO',
    subtitle: 'Competitive ELO · Solo Standings',
  },
  {
    id: 'team_elo',
    label: 'Team ELO — The Dominion',
    shortLabel: 'Team ELO',
    title: 'The Dominion',
    metricLabel: 'Team ELO',
    subtitle: 'Team Formation · Independent ELO',
  },
  {
    id: 'playtime',
    label: 'Playtime — The Legacy',
    shortLabel: 'Playtime',
    title: 'The Legacy',
    metricLabel: 'Active Time',
    subtitle: 'Verified Active Non-AFK Playtime',
  },
];

const CAMERA_PRESETS: Array<{ id: StageCameraPreset; label: string }> = [
  { id: 'hero', label: 'Hero' },
  { id: 'closeup', label: 'Close' },
  { id: 'full', label: 'Full' },
  { id: 'back', label: 'Back' },
  { id: 'overview', label: 'Wide' },
];

const LIGHTING_PRESETS: Array<{ id: StageLightingPreset; label: string }> = [
  { id: 'category', label: 'Auto' },
  { id: 'noir', label: 'Noir' },
  { id: 'monarch', label: 'Gold' },
  { id: 'cryo', label: 'Cryo' },
];

function isValidCategory(val: string | null): val is LeaderboardCategory {
  return (
    val === 'ranked' ||
    val === 'elo' ||
    val === 'playtime' ||
    val === 'team_elo'
  );
}

function getCategoryAccent(category: LeaderboardCategory, rank: number): string {
  if (category === 'playtime') return '#60A5FA';
  if (category === 'ranked') return rank <= 5 ? '#F2BC45' : '#DCE4F0';
  return getDominionRankAccent(rank);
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
      : `#${String(p.position).padStart(2, '0')}`;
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
  if (category === 'ranked' && p.playerElo === null) {
    return `#${String(p.position).padStart(2, '0')}`;
  }
  return formatNullableNumber(p.playerElo);
}

interface EntryDelta {
  ratingDelta: number;
  rankDelta: number;
}

export const LeaderboardsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigateWithTransition } = useRouteTransition();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();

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
  const [rankedViewMode, setRankedViewMode] = useState<'holders' | 'slots'>('holders');
  const [selectedVacantRank, setSelectedVacantRank] = useState<number | null>(null);
  const [activeTeamProfile, setActiveTeamProfile] = useState<TeamProfileFull | null>(null);
  const [teamProfileCache, setTeamProfileCache] = useState<Record<string, TeamProfileFull>>({});
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');

  // Key-locked selection preserves user's inspected player/team across live WS reordering
  const [selectedKey, setSelectedKey] = useState<string | null>(() => {
    if (initialFocusParam) return initialFocusParam;
    return preservedStateRef.current.leaderboardSelectedKey ?? null;
  });
  const [direction, setDirection] = useState<1 | -1>(1);
  const [inspecting, setInspecting] = useState(false);
  const [focusedMemberUuid, setFocusedMemberUuid] = useState<string | null>(null);
  const [isCharacterRotated, setIsCharacterRotated] = useState(false);
  const [resetYawSignal, setResetYawSignal] = useState(0);
  const [showStandingsDrawer, setShowStandingsDrawer] = useState(false);
  const [showTeamRosterModal, setShowTeamRosterModal] = useState(false);

  // V2 Studio Controls
  const [cameraPreset, setCameraPreset] = useState<StageCameraPreset>('hero');
  const [lightingPreset, setLightingPreset] = useState<StageLightingPreset>('category');
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  const [outerLayersVisible, setOuterLayersVisible] = useState<boolean>(true);
  const [poseOverride, setPoseOverride] = useState<CharacterPoseMode | null>(null);
  const [hideHud, setHideHud] = useState<boolean>(false);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);

  // Live WS ELO & Rank delta tracking
  const [deltaMap, setDeltaMap] = useState<Record<string, EntryDelta>>({});
  const prevSnapshotRef = useRef<
    Map<string, { rank: number; rating: number | null; category: LeaderboardCategory }>
  >(new Map());

  const stageRef = useRef<DominionStageHandle>(null);
  const dirRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const wheelAccumRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const userNavSeqRef = useRef(0);
  const [userNavSeq, setUserNavSeq] = useState(0);
  const wsResyncTimerRef = useRef<number | null>(null);
  const teamFetchedAtRef = useRef<Record<string, number>>({});
  const teamProfileCacheRef = useRef<Record<string, TeamProfileFull>>({});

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

  // Real-time WebSocket surgical patching + coalesced REST reconciliation
  useEffect(() => {
    const scheduleResync = (delayMs = 400) => {
      if (wsResyncTimerRef.current !== null) {
        window.clearTimeout(wsResyncTimerRef.current);
      }
      wsResyncTimerRef.current = window.setTimeout(() => {
        wsResyncTimerRef.current = null;
        rivalzApiClient.invalidateCache('lb:');
        void fetchLeaderboard(category, true);
      }, delayMs);
    };

    const unsubState = rivalzWsClient.subscribeState((s) => setWsState(s));
    const unsubEvents = rivalzWsClient.subscribeEvents((ev) => {
      if (ev.type === 'player_presence') {
        const targetUuid = ev.payload.uuid.toLowerCase();
        setPlayerEntries((prev) =>
          prev.map((p) =>
            p.uuid.toLowerCase() === targetUuid
              ? { ...p, online: ev.payload.online }
              : p,
          ),
        );
        setActiveTeamProfile((prev) =>
          prev
            ? {
                ...prev,
                roster: prev.roster.map((m) =>
                  m.uuid.toLowerCase() === targetUuid
                    ? { ...m, online: ev.payload.online }
                    : m,
                ),
              }
            : prev,
        );
        return;
      }

      if (ev.type === 'elo_update') {
        const targetUuid = ev.payload.uuid.toLowerCase();
        setPlayerEntries((prev) => {
          const exists = prev.some((p) => p.uuid.toLowerCase() === targetUuid);
          if (!exists) {
            scheduleResync(450);
            return prev;
          }
          const updated = prev.map((p) =>
            p.uuid.toLowerCase() === targetUuid
              ? {
                  ...p,
                  playerElo: ev.payload.newElo,
                  division: ev.payload.division ?? p.division,
                }
              : p,
          );
          if (category === 'elo') {
            updated.sort((a, b) => (b.playerElo ?? -Infinity) - (a.playerElo ?? -Infinity));
            return updated.map((p, idx) => ({ ...p, position: idx + 1 }));
          }
          return updated;
        });
        return;
      }

      if (ev.type === 'team_elo_update') {
        const targetTeamId = ev.payload.teamId.toLowerCase();
        let matched = false;
        setTeamEntries((prev) => {
          const exists = prev.some((t) => t.teamId.toLowerCase() === targetTeamId);
          if (!exists) return prev;
          matched = true;
          const updated = prev.map((t) =>
            t.teamId.toLowerCase() === targetTeamId
              ? {
                  ...t,
                  teamElo: ev.payload.newTeamElo,
                  division: ev.payload.division ?? t.division,
                }
              : t,
          );
          if (category === 'team_elo') {
            updated.sort((a, b) => (b.teamElo ?? -Infinity) - (a.teamElo ?? -Infinity));
            return updated.map((t, idx) => ({ ...t, position: idx + 1 }));
          }
          return updated;
        });
        setDirectoryTeams((prev) =>
          prev.map((t) =>
            t.teamId.toLowerCase() === targetTeamId
              ? {
                  ...t,
                  teamElo: ev.payload.newTeamElo,
                  division: ev.payload.division ?? t.division,
                }
              : t,
          ),
        );
        setTeamProfileCache((prev) => {
          const existing = prev[ev.payload.teamId];
          if (!existing) return prev;
          return {
            ...prev,
            [ev.payload.teamId]: {
              ...existing,
              teamElo: ev.payload.newTeamElo,
              division: ev.payload.division ?? existing.division,
            },
          };
        });
        if (!matched && category === 'team_elo') {
          scheduleResync(450);
        }
        return;
      }

      if (ev.type === 'ranked_update') {
        const targetUuid = ev.payload.uuid.toLowerCase();
        const toPos = ev.payload.toPosition;
        setPlayerEntries((prev) => {
          const exists = prev.some((p) => p.uuid.toLowerCase() === targetUuid);
          if (!exists) {
            scheduleResync(400);
            return prev;
          }
          const updated = prev.map((p) =>
            p.uuid.toLowerCase() === targetUuid
              ? {
                  ...p,
                  rankedPosition: toPos,
                  position: category === 'ranked' ? toPos : p.position,
                }
              : p,
          );
          if (category === 'ranked') {
            updated.sort((a, b) => a.position - b.position);
          }
          return updated;
        });
        setRankedSlots((prev) => {
          if (prev.length === 0) return prev;
          const prevHolder = prev.find((s) => s.holderUuid?.toLowerCase() === targetUuid);
          return prev.map((s) => {
            if (s.position === toPos) {
              return {
                ...s,
                occupied: true,
                holderUuid: ev.payload.uuid,
                holderUsername: ev.payload.username,
                skin: prevHolder?.skin ?? s.skin,
              };
            }
            if (s.holderUuid?.toLowerCase() === targetUuid) {
              return {
                ...s,
                occupied: false,
                holderUuid: null,
                holderUsername: null,
              };
            }
            return s;
          });
        });
        return;
      }

      if (ev.type === 'team_membership' || ev.type === 'revision_gap') {
        rivalzApiClient.invalidateCache('team-full:');
        rivalzApiClient.invalidateCache('team:members:');
        teamFetchedAtRef.current = {};
        scheduleResync(350);
      }
    });

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLeaderboard(category, true);
      }
    }, 60_000);
    return () => {
      window.clearInterval(timer);
      if (wsResyncTimerRef.current !== null) {
        window.clearTimeout(wsResyncTimerRef.current);
        wsResyncTimerRef.current = null;
      }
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

  // Complete #01-#30 Ranked Hierarchy Registry merging live holders + verified #1-#20 perks (#21-#30 strictly null unless backend sends)
  const resolvedRankedSlots = useMemo<
    Array<RankedSlotEntry & { specialItem: string | null }>
  >(() => {
    const byPos = new Map<number, RankedSlotEntry>();
    for (const slot of rankedSlots) {
      byPos.set(slot.position, slot);
    }
    const list: Array<RankedSlotEntry & { specialItem: string | null }> = [];
    for (let pos = 1; pos <= RANKED_PLUGIN_CONFIG.totalRanks; pos++) {
      const apiSlot = byPos.get(pos);
      const spec = getRankSpec(pos);
      const entryHolder = playerEntries.find((p) => (p.rankedPosition ?? p.position) === pos);
      const occupied = apiSlot ? apiSlot.occupied : Boolean(entryHolder);
      const holderUuid = apiSlot?.holderUuid ?? entryHolder?.uuid ?? null;
      const holderUsername = apiSlot?.holderUsername ?? entryHolder?.username ?? null;
      const holderSkin = apiSlot?.skin ?? entryHolder?.skin ?? null;

      list.push({
        position: pos,
        occupied,
        holderUuid,
        holderUsername,
        assignedAtIso: apiSlot?.assignedAtIso ?? null,
        skin: holderSkin,
        teamId: apiSlot?.teamId ?? entryHolder?.team?.id ?? null,
        perks: {
          hearts:
            apiSlot?.perks.hearts ??
            (spec.perksAvailable ? spec.hearts : null),
          xpMultiplier:
            apiSlot?.perks.xpMultiplier ??
            (spec.perksAvailable ? spec.xpMultiplier : null),
          potionMultiplier:
            apiSlot?.perks.potionMultiplier ??
            (spec.perksAvailable ? spec.potionMultiplier : null),
          extraSlots:
            apiSlot?.perks.extraSlots ??
            (spec.perksAvailable ? spec.extraInventorySlots : null),
          prefix: apiSlot?.perks.prefix ?? spec.prefix,
          suffix: apiSlot?.perks.suffix ?? null,
          list: apiSlot?.perks.list ?? [],
        },
        specialItem: spec.hammerEligible ? 'Hierarchy Hammer' : null,
      });
    }
    return list;
  }, [rankedSlots, playerEntries]);

  // Reconcile selectedKey cleanly against dominionEntries (never lose selection on live reorder)
  useEffect(() => {
    if (dominionEntries.length === 0) return;
    setSelectedKey((prev) => {
      if (
        prev &&
        dominionEntries.some((e) => e.key.toLowerCase() === prev.toLowerCase())
      ) {
        return dominionEntries.find((e) => e.key.toLowerCase() === prev.toLowerCase())!.key;
      }
      const savedIdx = Math.max(
        0,
        Math.min(dominionEntries.length - 1, preservedStateRef.current.leaderboardScrollIndex ?? 0),
      );
      return dominionEntries[savedIdx]?.key ?? dominionEntries[0].key;
    });
  }, [dominionEntries, preservedStateRef]);

  // Detect live WS rating & position deltas cleanly across reorders
  useEffect(() => {
    if (dominionEntries.length === 0) return;

    const nextMap = new Map<
      string,
      { rank: number; rating: number | null; category: LeaderboardCategory }
    >();
    const detected: Record<string, EntryDelta> = {};

    for (const item of dominionEntries) {
      const rating =
        item.kind === 'team' ? item.entry.teamElo : item.entry.playerElo;
      const prev = prevSnapshotRef.current.get(item.key);
      if (prev && prev.category === category) {
        const ratingDelta =
          rating !== null && prev.rating !== null ? Math.round(rating - prev.rating) : 0;
        const rankDelta = prev.rank - item.rank;
        if (ratingDelta !== 0 || rankDelta !== 0) {
          detected[item.key] = { ratingDelta, rankDelta };
        }
      }
      nextMap.set(item.key, { rank: item.rank, rating, category });
    }

    prevSnapshotRef.current = nextMap;

    if (Object.keys(detected).length > 0) {
      setDeltaMap((curr) => ({ ...curr, ...detected }));
      const timer = window.setTimeout(() => {
        setDeltaMap((curr) => {
          const copy = { ...curr };
          for (const k of Object.keys(detected)) {
            delete copy[k];
          }
          return copy;
        });
      }, 6500);
      return () => window.clearTimeout(timer);
    }
  }, [dominionEntries, category]);

  // Jump directly to ?focus=uuid|teamId
  useEffect(() => {
    if (!initialFocusParam || dominionEntries.length === 0) return;
    const match = dominionEntries.find(
      (e) => e.key.toLowerCase() === initialFocusParam.toLowerCase(),
    );
    if (match) {
      setSelectedKey(match.key);
      setSelectedVacantRank(null);
      setInspecting(true);
      setFocusedMemberUuid(null);
      updatePreservedState({ leaderboardSelectedKey: match.key });
    }
  }, [initialFocusParam, dominionEntries, updatePreservedState]);

  const safeIndex = useMemo(() => {
    if (dominionEntries.length === 0) return 0;
    if (!selectedKey) return 0;
    const idx = dominionEntries.findIndex(
      (e) => e.key.toLowerCase() === selectedKey.toLowerCase(),
    );
    return idx >= 0 ? idx : 0;
  }, [dominionEntries, selectedKey]);

  const activeEntry = dominionEntries[safeIndex] ?? null;

  // Keep active row scrolled inside right standings column ONLY on explicit user navigation
  useEffect(() => {
    if (userNavSeq === 0 || inspecting || showStandingsDrawer || !activeEntry) return;
    const rowEl = dirRowRefs.current[activeEntry.key];
    if (rowEl) {
      rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [userNavSeq, activeEntry, inspecting, showStandingsDrawer]);

  useEffect(() => {
    teamProfileCacheRef.current = teamProfileCache;
  }, [teamProfileCache]);

  // Hydrate full team roster & member skins when a team is selected (cached cleanly across switches)
  useEffect(() => {
    if (!activeEntry || activeEntry.kind !== 'team') {
      setActiveTeamProfile(null);
      return;
    }

    const teamId = activeEntry.entry.teamId;
    const cached = teamProfileCacheRef.current[teamId] ?? null;
    if (cached) {
      setActiveTeamProfile(cached);
    } else {
      setActiveTeamProfile(null);
    }

    const lastFetched = teamFetchedAtRef.current[teamId] ?? 0;
    if (cached && Date.now() - lastFetched < 25_000) {
      return;
    }

    const ctrl = new AbortController();
    let cancelled = false;

    const loadTeamShowcase = async () => {
      try {
        const profileRes = await rivalzApiClient.getTeamProfile(teamId, ctrl.signal);
        if (cancelled || ctrl.signal.aborted) return;

        if (profileRes.ok && profileRes.data) {
          const profile = profileRes.data;
          teamFetchedAtRef.current[teamId] = Date.now();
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
      const clamped = Math.max(0, Math.min(dominionEntries.length - 1, nextIdx));
      const target = dominionEntries[clamped];
      if (!target) return;
      setDirection(clamped >= safeIndex ? 1 : -1);
      setSelectedKey(target.key);
      setSelectedVacantRank(null);
      setFocusedMemberUuid(null);
      userNavSeqRef.current += 1;
      setUserNavSeq(userNavSeqRef.current);
      playSfx('click');
      if (typeof openInspect === 'boolean') {
        setInspecting(openInspect);
      }
      updatePreservedState({
        leaderboardScrollIndex: clamped,
        leaderboardSelectedKey: target.key,
      });
    },
    [dominionEntries, safeIndex, playSfx, updatePreservedState],
  );

  const stepIndex = useCallback(
    (delta: number) => {
      if (dominionEntries.length === 0) return;
      const next = Math.max(0, Math.min(dominionEntries.length - 1, safeIndex + delta));
      selectIndex(next);
    },
    [dominionEntries.length, safeIndex, selectIndex],
  );

  const handleSelectCategory = (nextCat: LeaderboardCategory) => {
    if (nextCat === category) return;
    playSfx('click');
    setDirection(1);
    setInspecting(false);
    setFocusedMemberUuid(null);
    setSelectedVacantRank(null);
    setRankedViewMode('holders');
    setShowTeamRosterModal(false);
    setSelectedKey(null);
    userNavSeqRef.current += 1;
    setUserNavSeq(userNavSeqRef.current);
    setIsCharacterRotated(false);
    setCameraPreset('hero');
    setZoomFactor(1);
    setPoseOverride(null);
    updatePreservedState({
      leaderboardCategory: nextCat,
      leaderboardScrollIndex: 0,
      leaderboardSelectedKey: undefined,
    });
    setCategory(nextCat);
    setSearchParams({ category: nextCat });
  };

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (hideHud) {
          setHideHud(false);
        } else if (showTeamRosterModal) {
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
  }, [
    hideHud,
    inspecting,
    focusedMemberUuid,
    showStandingsDrawer,
    showTeamRosterModal,
    stepIndex,
  ]);

  const handleStageWheel = (e: React.WheelEvent) => {
    if (
      inspecting ||
      hideHud ||
      showStandingsDrawer ||
      showTeamRosterModal ||
      dominionEntries.length <= 1
    ) {
      return;
    }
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
    playSfx('click');
    setResetYawSignal((n) => n + 1);
    stageRef.current?.resetCamera();
    setCameraPreset('hero');
    setZoomFactor(1);
    setPoseOverride(null);
    setInspecting(false);
    setFocusedMemberUuid(null);
  };

  const handleScreenshot = () => {
    if (!activeEntry || !stageRef.current) return;
    playSfx('click');
    const slug = (
      activeEntry.kind === 'player'
        ? activeEntry.entry.username
        : activeEntry.entry.name
    )
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-');
    const ok = stageRef.current.captureScreenshot(`rivalz-${category}-${slug}.png`);
    if (ok) {
      setCaptureNotice('Saved PNG');
      window.setTimeout(() => setCaptureNotice(null), 2200);
    }
  };

  const handleSelectTeamMember = useCallback(
    (uuid: string) => {
      playSfx('click');
      setFocusedMemberUuid(uuid);
      setInspecting(true);
    },
    [playSfx],
  );

  const handleReturnToFormation = useCallback(() => {
    playSfx('click');
    setFocusedMemberUuid(null);
  }, [playSfx]);

  const handleCompareTarget = useCallback(
    (kind: 'players' | 'teams', id: string) => {
      playSfx('click');
      const prev = preservedStateRef.current;
      updatePreservedState({
        leaderboardCategory: category,
        leaderboardScrollIndex: safeIndex,
        leaderboardSelectedKey: selectedKey ?? id,
      });
      if (
        prev.compareMode === kind &&
        prev.compareLeftId &&
        prev.compareLeftId.toLowerCase() !== id.toLowerCase()
      ) {
        updatePreservedState({
          compareMode: kind,
          compareLeftId: prev.compareLeftId,
          compareRightId: id,
        });
        navigateWithTransition(
          `/compare?mode=${kind}&a=${encodeURIComponent(prev.compareLeftId)}&b=${encodeURIComponent(id)}`,
        );
      } else {
        updatePreservedState({
          compareMode: kind,
          compareLeftId: id,
          compareRightId: '',
        });
        navigateWithTransition(
          `/compare?mode=${kind}&a=${encodeURIComponent(id)}`,
        );
      }
    },
    [
      category,
      navigateWithTransition,
      playSfx,
      preservedStateRef,
      safeIndex,
      selectedKey,
      updatePreservedState,
    ],
  );

  const currentMeta = CATEGORIES.find((c) => c.id === category)!;
  const reduced = capabilities.reducedMotion;
  const activeRank = selectedVacantRank ?? activeEntry?.rank ?? 1;
  const rankAccent = getCategoryAccent(category, activeRank);

  const activeRankedSlot = useMemo<
    (RankedSlotEntry & { specialItem: string | null }) | null
  >(() => {
    if (category !== 'ranked') return null;
    if (selectedVacantRank !== null) {
      return (
        resolvedRankedSlots.find((s) => s.position === selectedVacantRank) ?? null
      );
    }
    if (activeEntry && activeEntry.kind === 'player') {
      const targetPos = activeEntry.entry.rankedPosition ?? activeEntry.rank;
      return resolvedRankedSlots.find((s) => s.position === targetPos) ?? null;
    }
    return null;
  }, [category, selectedVacantRank, activeEntry, resolvedRankedSlots]);

  const activeDelta = activeEntry ? deltaMap[activeEntry.key] : undefined;

  // Full Standings Table JSX shared by Accessible Drawer and WebGL-unavailable fallback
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
              <th className="px-4 py-3.5 text-right">Active / AFK / Total</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] tabular-nums">
            {playerEntries.map((p, idx) => {
              const isSelected = activeEntry?.key === p.uuid;
              const d = deltaMap[p.uuid];
              return (
                <tr
                  key={p.uuid}
                  className={`transition-colors hover:bg-white/[0.03] ${
                    isSelected ? 'bg-white/[0.04]' : ''
                  }`}
                >
                  <td
                    className="px-4 py-3 font-mono text-xs font-bold"
                    style={{ color: getCategoryAccent(category, p.position) }}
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
                    <span>{formatNullableNumber(p.playerElo)}</span>
                    {d && d.ratingDelta !== 0 && (
                      <span
                        className={`ml-2 text-[11px] ${
                          d.ratingDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {d.ratingDelta > 0 ? `+${d.ratingDelta}` : d.ratingDelta}
                      </span>
                    )}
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
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#C8C4D0]">
                    <span className="text-[#93C5FD]">
                      {formatPlaytimeSeconds(p.activePlaytimeSeconds)}
                    </span>
                    <span className="mx-1 text-[#5C5866]">/</span>
                    <span>{formatPlaytimeSeconds(p.afkPlaytimeSeconds ?? null)}</span>
                    <span className="mx-1 text-[#5C5866]">/</span>
                    <span className="text-white">
                      {formatPlaytimeSeconds(
                        p.totalOnlineSeconds ?? p.activePlaytimeSeconds,
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-3">
                      {!isFallbackMode && (
                        <button
                          type="button"
                          onClick={() => {
                            selectIndex(idx, true);
                            setShowStandingsDrawer(false);
                          }}
                          className="min-h-[36px] font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-white"
                        >
                          Stage
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setShowStandingsDrawer(false);
                          handleCompareTarget('players', p.uuid);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A855F7] hover:text-white"
                      >
                        <GitCompare className="h-3 w-3" />
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/players/${encodeURIComponent(p.uuid)}`,
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:text-[#A855F7]"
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
              const kills =
                hydrated?.combat.lifetimeKills ??
                hydrated?.combat.currentRosterKills ??
                t.kills;
              const deaths =
                hydrated?.combat.lifetimeDeaths ??
                hydrated?.combat.currentRosterDeaths ??
                t.deaths;
              const d = deltaMap[t.teamId];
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
                    <span
                      style={{
                        color:
                          (hydrated?.division ?? t.division)?.colorHex || '#8E8B98',
                      }}
                    >
                      {(hydrated?.division ?? t.division)?.name || 'Unranked'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-white">
                    <span>{formatNullableNumber(hydrated?.teamElo ?? t.teamElo)}</span>
                    {d && d.ratingDelta !== 0 && (
                      <span
                        className={`ml-2 text-[11px] ${
                          d.ratingDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {d.ratingDelta > 0 ? `+${d.ratingDelta}` : d.ratingDelta}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#C8C4D0]">
                    {memberTotal}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[#C8C4D0]">
                    {formatNullableNumber(kills)} /{' '}
                    {formatNullableNumber(deaths)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap justify-end gap-3">
                      {!isFallbackMode && (
                        <button
                          type="button"
                          onClick={() => {
                            selectIndex(idx, true);
                            setShowStandingsDrawer(false);
                          }}
                          className="min-h-[36px] font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-white"
                        >
                          Stage
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setShowStandingsDrawer(false);
                          handleCompareTarget('teams', t.teamId);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A855F7] hover:text-white"
                      >
                        <GitCompare className="h-3 w-3" />
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/teams/${encodeURIComponent(t.teamId)}`,
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:text-[#A855F7]"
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
      className="relative min-h-[100dvh] w-full overflow-x-clip bg-[#07060A] text-[#F5F3F8] lg:h-[100dvh] lg:overflow-hidden"
    >
      {/* TOP: Minimal Category Navigation & Utility Links */}
      <header
        className={`relative z-20 mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 pt-[calc(72px+var(--safe-top))] transition-opacity duration-200 sm:px-6 md:px-10 lg:px-14 lg:pt-[84px] ${
          hideHud ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4 lg:gap-9">
          <span className="hidden sm:inline font-minecraft text-xs tracking-[0.16em] uppercase text-[#A4A0AC]">
            Dominion
          </span>
          <nav
            aria-label="Leaderboard categories"
            className="flex flex-wrap items-center gap-4 sm:gap-7"
          >
            {CATEGORIES.map((c) => {
              const active = c.id === category;
              const tabAccent =
                c.id === 'ranked'
                  ? '#F2BC45'
                  : c.id === 'playtime'
                    ? '#60A5FA'
                    : '#8429E8';
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCategory(c.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex min-h-[44px] items-center pb-1 text-xs sm:text-[13px] font-medium tracking-[0.02em] transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-[#726E7C] hover:text-[#D5D1DF]'
                  }`}
                >
                  <span className="hidden xl:inline">{c.label}</span>
                  <span className="hidden sm:inline xl:hidden">{c.shortLabel} · {c.title}</span>
                  <span className="sm:hidden">{c.shortLabel}</span>
                  {active && (
                    <motion.span
                      layoutId="dominion-category-underline"
                      transition={{
                        duration: reduced ? 0.01 : 0.28,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="absolute right-0 bottom-0 left-0 h-[1.5px]"
                      style={{ backgroundColor: tabAccent }}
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
            className="inline-flex min-h-[44px] items-center gap-1.5 transition-colors hover:text-white"
          >
            <Search className="h-3 w-3" />
            <span>Search</span>
          </button>
          <button
            type="button"
            onClick={() => setShowStandingsDrawer(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 transition-colors hover:text-white"
          >
            <List className="h-3 w-3" />
            <span>Standings</span>
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/players')}
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-white"
          >
            Players
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/teams')}
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-white"
          >
            Teams
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/hall-of-fame')}
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-white"
          >
            Hall of Fame
          </button>
          <button
            type="button"
            onClick={() => navigateWithTransition('/compare')}
            className="inline-flex min-h-[44px] items-center text-[#A855F7] transition-colors hover:text-white"
          >
            Compare
          </button>
        </div>
      </header>

      {/* LAYER 2: Persistent Transparent 3D Studio Stage (flow-stacked on mobile < lg, full-bleed on desktop) */}
      {activeEntry && (
        <div className="relative z-[2] h-[44dvh] min-h-[290px] w-full lg:absolute lg:inset-0 lg:h-full">
          <DominionStage3D
            ref={stageRef}
            category={category}
            activeEntry={activeEntry}
            teamRosterMembers={
              activeEntry.kind === 'team' ? activeTeamRoster : undefined
            }
            direction={direction}
            inspecting={inspecting}
            focusedMemberUuid={focusedMemberUuid}
            resetYawSignal={resetYawSignal}
            cameraPreset={cameraPreset}
            lightingPreset={lightingPreset}
            zoomFactor={zoomFactor}
            outerLayersVisible={outerLayersVisible}
            poseOverride={poseOverride}
            centeredFraming={hideHud}
            allowWheelZoom={hideHud || inspecting}
            onZoomChange={setZoomFactor}
            onSelectTeamMember={handleSelectTeamMember}
            onToggleInspect={() => {
              if (hideHud) return;
              if (activeEntry.kind === 'team' && focusedMemberUuid) {
                setFocusedMemberUuid(null);
              } else {
                setInspecting((prev) => !prev);
              }
            }}
            onRotatedChange={setIsCharacterRotated}
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-black px-6 pt-6 lg:pt-20">
                <div className="w-full max-w-5xl">{renderStandingsTable(true)}</div>
              </div>
            }
          />
        </div>
      )}

      {/* LAYER 3: Edge Readability Vignette (desktop full-bleed) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[3] hidden lg:block"
        style={{
          background: hideHud
            ? 'radial-gradient(circle at 50% 48%, transparent 55%, rgba(0,0,0,0.45) 100%)'
            : 'radial-gradient(circle at 50% 48%, transparent 34%, rgba(0,0,0,0.56) 100%)',
        }}
      />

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
            <div className="space-y-6 border border-white/15 bg-[#09080E]/92 p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <p
                    className="font-mono text-[10px] uppercase tracking-[0.22em]"
                    style={{
                      color: category === 'ranked' ? '#F2BC45' : '#A855F7',
                    }}
                  >
                    {currentMeta.subtitle}
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white">
                    {category === 'ranked'
                      ? '0 / 30 Ranked Positions Occupied'
                      : ratingEngineActive === false
                        ? 'Competitive Rating Engine Inactive'
                        : `No ${currentMeta.shortLabel} Recorded Yet`}
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm text-zinc-400">
                    {category === 'ranked'
                      ? 'All 30 RankedSMPX hierarchy slots (#01–#30) are live below with verified perk tables for #01–#20. Slots #21–#30 remain unconfigured unless supplied by RankedSMPX.'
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
                      View Playtime
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateWithTransition('/players')}
                    className="border border-white/20 bg-black px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-200 transition hover:border-purple-400 hover:text-white"
                  >
                    Players Directory
                  </button>
                </div>
              </div>

              {category === 'ranked' && (
                <div className="space-y-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#DCE4F0]">
                    RankedSMPX All 30 Hierarchy Slots (#01–#30)
                  </div>
                  <div className="max-h-[42vh] overflow-y-auto border border-white/10">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="sticky top-0 border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="px-4 py-2.5">Slot</th>
                          <th className="px-4 py-2.5">Holder</th>
                          <th className="px-4 py-2.5">Privilege</th>
                          <th className="px-4 py-2.5 text-right">Hearts</th>
                          <th className="px-4 py-2.5 text-right">XP Mult</th>
                          <th className="px-4 py-2.5 text-right">Potion Mult</th>
                          <th className="px-4 py-2.5 text-right">Extra Slots</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 font-mono">
                        {resolvedRankedSlots.map((slot) => (
                          <tr key={slot.position} className="hover:bg-white/[0.02]">
                            <td
                              className="px-4 py-2 font-bold"
                              style={{ color: getCategoryAccent('ranked', slot.position) }}
                            >
                              #{String(slot.position).padStart(2, '0')}
                            </td>
                            <td className="px-4 py-2 text-zinc-500">
                              {slot.occupied && slot.holderUsername
                                ? slot.holderUsername
                                : 'Vacant Slot'}
                            </td>
                            <td className="px-4 py-2 text-amber-300/90">
                              {slot.specialItem ?? '—'}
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

      {/* DESKTOP FULL-VIEWPORT COMPOSITION */}
      {activeEntry && (
        <div className="pointer-events-none relative z-10 mx-auto hidden h-[calc(100%-122px)] max-w-[1440px] grid-cols-12 items-center px-10 pb-6 lg:grid lg:px-14">
          {/* LEFT: Selected Rank, Identity, Category-Specific Telemetry & Profile Controls */}
          <div
            className={`col-span-4 flex flex-col justify-center pr-6 transition-all duration-200 ${
              hideHud
                ? 'pointer-events-none -translate-x-4 opacity-0'
                : 'pointer-events-auto translate-x-0 opacity-100'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[#726E7C]">
              <span style={{ color: category === 'playtime' ? '#60A5FA' : category === 'ranked' ? '#DCE4F0' : undefined }}>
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

            {selectedVacantRank !== null && activeRankedSlot ? (
              /* VACANT RANKED SLOT PERK INSPECTOR */
              <div className="mt-3 space-y-4">
                <div
                  className="font-display text-[82px] xl:text-[96px] font-extrabold leading-[0.88] tracking-[-0.05em] tabular-nums"
                  style={{ color: rankAccent }}
                >
                  {String(activeRankedSlot.position).padStart(2, '0')}
                </div>
                <div>
                  <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-[-0.025em] text-[#DCE4F0]">
                    Vacant Hierarchy Slot
                  </h1>
                  <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8E8B98]">
                    {activeRankedSlot.perks.prefix || `Rank #${activeRankedSlot.position}`}
                    {activeRankedSlot.specialItem ? ` · ${activeRankedSlot.specialItem}` : ''}
                  </p>
                </div>

                <dl className="max-w-[330px] divide-y divide-white/[0.08] border-t border-b border-white/[0.08] text-xs tabular-nums">
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                      Hearts / Max HP
                    </dt>
                    <dd className="font-mono text-sm font-bold text-white">
                      {activeRankedSlot.perks.hearts !== null
                        ? `${activeRankedSlot.perks.hearts} ♥ (${activeRankedSlot.perks.hearts * 2} HP)`
                        : 'Unavailable'}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                      XP / Potion Mult
                    </dt>
                    <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                      {activeRankedSlot.perks.xpMultiplier !== null
                        ? `${activeRankedSlot.perks.xpMultiplier}x`
                        : '—'}{' '}
                      /{' '}
                      {activeRankedSlot.perks.potionMultiplier !== null
                        ? `${activeRankedSlot.perks.potionMultiplier}x`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                      Extra Vault Slots
                    </dt>
                    <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                      {activeRankedSlot.perks.extraSlots !== null
                        ? `+${activeRankedSlot.perks.extraSlots}`
                        : 'Unavailable'}
                    </dd>
                  </div>
                </dl>

                {activeRankedSlot.position > RANKED_PLUGIN_CONFIG.verifiedDefaultsUpToRank &&
                  activeRankedSlot.perks.hearts === null && (
                    <p className="max-w-[320px] font-mono text-[10px] leading-relaxed text-[#726E7C]">
                      Positions #21–#30 perks stay hidden unless explicitly configured on RankedSMPX.
                    </p>
                  )}

                <button
                  type="button"
                  onClick={() => setSelectedVacantRank(null)}
                  className="inline-flex items-center gap-2 border border-white/25 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-[#F2BC45]"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-[#F2BC45]" />
                  <span>Return to Active Holder</span>
                </button>
              </div>
            ) : (
              /* OCCUPIED PLAYER / TEAM TELEMETRY */
              <>
                <MaskedSlideText
                  textKey={`rank-${activeEntry.key}-${category}`}
                  direction={direction}
                  reducedMotion={reduced}
                  className="mt-2"
                >
                  <div className="flex items-baseline gap-4">
                    <div
                      className="font-display text-[82px] xl:text-[98px] font-extrabold leading-[0.88] tracking-[-0.05em] tabular-nums select-none"
                      style={{ color: rankAccent }}
                    >
                      {String(activeEntry.rank).padStart(2, '0')}
                    </div>
                    {activeDelta && activeDelta.rankDelta !== 0 && (
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          activeDelta.rankDelta > 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {activeDelta.rankDelta > 0
                          ? `▲ +${activeDelta.rankDelta}`
                          : `▼ ${activeDelta.rankDelta}`}
                      </span>
                    )}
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
                              <span className="text-[#F2BC45]">
                                Ranked #{activeEntry.entry.rankedPosition}
                                {activeEntry.entry.rankedPosition === 1
                                  ? ' · Hammer'
                                  : activeEntry.entry.rankedPosition <= 5
                                    ? ' · Spear Eligible'
                                    : ''}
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
                              <span>Owner {leaderName}</span>
                              <span className="text-[#45414F]">·</span>
                              <span>{totalMembers} Members</span>
                              <span className="text-[#45414F]">·</span>
                              <span
                                className={
                                  onlineCount > 0
                                    ? 'text-emerald-400'
                                    : 'text-[#8E8B98]'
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

                {/* Minimal Hairline Category-Specific Telemetry */}
                <dl className="mt-5 max-w-[338px] divide-y divide-white/[0.08] border-t border-b border-white/[0.08] text-xs tabular-nums">
                  {activeEntry.kind === 'player' ? (
                    category === 'ranked' && activeRankedSlot ? (
                      <>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            Hearts / Max HP
                          </dt>
                          <dd className="font-mono text-sm font-bold text-[#F2BC45]">
                            {activeRankedSlot.perks.hearts !== null
                              ? `${activeRankedSlot.perks.hearts} ♥ (${activeRankedSlot.perks.hearts * 2} HP)`
                              : '—'}
                          </dd>
                        </div>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            XP / Potion Boost
                          </dt>
                          <dd className="font-mono text-sm font-medium text-[#DCE4F0]">
                            {activeRankedSlot.perks.xpMultiplier !== null
                              ? `${activeRankedSlot.perks.xpMultiplier}x`
                              : '—'}{' '}
                            /{' '}
                            {activeRankedSlot.perks.potionMultiplier !== null
                              ? `${activeRankedSlot.perks.potionMultiplier}x`
                              : '—'}
                          </dd>
                        </div>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            Extra Vault / ELO
                          </dt>
                          <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                            {activeRankedSlot.perks.extraSlots !== null
                              ? `+${activeRankedSlot.perks.extraSlots}`
                              : '—'}{' '}
                            · {formatNullableNumber(activeEntry.entry.playerElo)} ELO
                          </dd>
                        </div>
                      </>
                    ) : category === 'playtime' ? (
                      <>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            Active Playtime
                          </dt>
                          <dd className="font-mono text-sm font-bold text-[#93C5FD]">
                            {formatPlaytimeSeconds(
                              activeEntry.entry.activePlaytimeSeconds,
                            )}
                          </dd>
                        </div>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            AFK Time
                          </dt>
                          <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                            {formatPlaytimeSeconds(
                              activeEntry.entry.afkPlaytimeSeconds ?? null,
                            )}
                          </dd>
                        </div>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            Total Online Time
                          </dt>
                          <dd className="font-mono text-sm font-medium text-white">
                            {formatPlaytimeSeconds(
                              activeEntry.entry.totalOnlineSeconds ??
                                activeEntry.entry.activePlaytimeSeconds,
                            )}
                          </dd>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            {currentMeta.metricLabel}
                          </dt>
                          <dd className="font-mono text-sm font-bold text-white">
                            <span>{getEntryPrimaryMetric(activeEntry, category)}</span>
                            {activeDelta && activeDelta.ratingDelta !== 0 && (
                              <span
                                className={`ml-2 text-xs ${
                                  activeDelta.ratingDelta > 0
                                    ? 'text-emerald-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {activeDelta.ratingDelta > 0
                                  ? `+${activeDelta.ratingDelta}`
                                  : activeDelta.ratingDelta}
                              </span>
                            )}
                          </dd>
                        </div>
                        <div className="flex items-baseline justify-between py-2.5">
                          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                            Kills / Deaths
                          </dt>
                          <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                            {formatNullableNumber(activeEntry.entry.kills)} /{' '}
                            {formatNullableNumber(activeEntry.entry.deaths)}
                            {activeEntry.entry.kdRatio !== null && (
                              <span className="ml-2 text-xs text-[#8E8B98]">
                                ({formatNullableNumber(activeEntry.entry.kdRatio, 2)})
                              </span>
                            )}
                          </dd>
                        </div>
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
                    )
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
                      const wins =
                        hydrated?.combat.ratedVictories ?? t.ratedWins ?? null;
                      const losses =
                        hydrated?.combat.ratedDefeats ?? t.ratedLosses ?? null;
                      const recentForm =
                        hydrated?.recentPerformanceSummary?.recentForm ?? [];

                      return (
                        <>
                          <div className="flex items-baseline justify-between py-2">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                              Team ELO
                            </dt>
                            <dd className="font-mono text-sm font-bold text-white">
                              <span>{formatNullableNumber(elo)}</span>
                              {activeDelta && activeDelta.ratingDelta !== 0 && (
                                <span
                                  className={`ml-2 text-xs ${
                                    activeDelta.ratingDelta > 0
                                      ? 'text-emerald-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {activeDelta.ratingDelta > 0
                                    ? `+${activeDelta.ratingDelta}`
                                    : activeDelta.ratingDelta}
                                </span>
                              )}
                            </dd>
                          </div>
                          <div className="flex items-baseline justify-between py-2">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                              Kills / Deaths (K/D)
                            </dt>
                            <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                              {formatNullableNumber(kills)} /{' '}
                              {formatNullableNumber(deaths)}
                              <span className="ml-2 text-xs text-[#8E8B98]">
                                ({formatNullableNumber(kdRatio, 2)})
                              </span>
                            </dd>
                          </div>
                          <div className="flex items-baseline justify-between py-2">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                              Rated W / L
                            </dt>
                            <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                              {formatNullableNumber(wins)} /{' '}
                              {formatNullableNumber(losses)}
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
                                <span className="text-[#726E7C]">
                                  No rated matches
                                </span>
                              )}
                            </dd>
                          </div>
                        </>
                      );
                    })()
                  )}
                </dl>

                {/* Primary Profile Controls */}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setInspecting((prev) => !prev);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-white/25 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-white transition-colors hover:border-[#8429E8] hover:bg-[#8429E8]/15"
                  >
                    <span>
                      {inspecting
                        ? 'Close Inspect'
                        : activeEntry.kind === 'team'
                          ? 'Inspect Team'
                          : 'Quick Inspect'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleCompareTarget(
                        activeEntry.kind === 'player' ? 'players' : 'teams',
                        activeEntry.key,
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#8429E8]/55 bg-[#8429E8]/12 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-[#A855F7] hover:bg-[#8429E8]/25"
                  >
                    <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
                    <span>Compare</span>
                  </button>

                  {activeEntry.kind === 'team' && (
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('click');
                        setShowTeamRosterModal(true);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D5D1DF] transition-colors hover:border-[#8429E8] hover:text-white"
                    >
                      <Users className="h-3.5 w-3.5 text-[#A855F7]" />
                      <span>
                        Roster (
                        {Math.max(
                          activeTeamRoster.length,
                          activeEntry.entry.memberCount,
                        )}
                        )
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      updatePreservedState({
                        leaderboardCategory: category,
                        leaderboardScrollIndex: safeIndex,
                        leaderboardSelectedKey: activeEntry.key,
                      });
                      navigateWithTransition(
                        activeEntry.kind === 'player'
                          ? `/players/${encodeURIComponent(activeEntry.entry.uuid)}`
                          : `/teams/${encodeURIComponent(activeEntry.entry.teamId)}`,
                      );
                    }}
                    className="inline-flex min-h-[44px] items-center font-mono text-[11px] uppercase tracking-[0.16em] text-[#8E8B98] transition-colors hover:text-white"
                  >
                    Full Profile →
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
              </>
            )}
          </div>

          {/* CENTER: Unobstructed 3D Stage + Subtle Bottom Controls & Instructions */}
          <div className="col-span-4 flex h-full flex-col items-center justify-end pb-1">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 border border-white/[0.1] bg-[#040406]/88 px-3 py-1.5">
              {!hideHud && (
                <>
                  <button
                    type="button"
                    onClick={() => stepIndex(-1)}
                    disabled={safeIndex <= 0}
                    aria-label="Previous rank"
                    className="p-1 text-[#726E7C] transition-colors hover:text-white disabled:opacity-25"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>

                  <span className="font-mono text-[10px] tracking-[0.16em] text-[#8E8B98] tabular-nums">
                    {String(activeEntry.rank).padStart(2, '0')}/
                    {String(dominionEntries.length).padStart(2, '0')}
                  </span>

                  <button
                    type="button"
                    onClick={() => stepIndex(1)}
                    disabled={safeIndex >= dominionEntries.length - 1}
                    aria-label="Next rank"
                    className="p-1 text-[#726E7C] transition-colors hover:text-white disabled:opacity-25"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>

                  <span className="h-3 w-[1px] bg-white/10" />
                </>
              )}

              {/* Camera Presets */}
              <div className="flex items-center gap-1">
                {CAMERA_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setCameraPreset(p.id);
                    }}
                    className={`px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                      cameraPreset === p.id
                        ? 'bg-white/[0.12] text-white'
                        : 'text-[#726E7C] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <span className="h-3 w-[1px] bg-white/10" />

              {/* Lighting Presets */}
              <div className="flex items-center gap-1" title="Lighting preset">
                <Sparkles className="h-3 w-3 text-[#726E7C]" />
                {LIGHTING_PRESETS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setLightingPreset(l.id);
                    }}
                    className={`px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                      lightingPreset === l.id
                        ? 'bg-white/[0.12] text-white'
                        : 'text-[#726E7C] hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <span className="h-3 w-[1px] bg-white/10" />

              {/* Pose Selector */}
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: null, label: 'Idle' },
                    { id: 'walk', label: 'Walk' },
                    { id: 'combat_pose', label: 'Combat' },
                  ] as const
                ).map((pose) => (
                  <button
                    key={pose.label}
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setPoseOverride(pose.id);
                    }}
                    className={`px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                      poseOverride === pose.id
                        ? 'bg-white/[0.12] text-white'
                        : 'text-[#726E7C] hover:text-white'
                    }`}
                  >
                    {pose.label}
                  </button>
                ))}
              </div>

              <span className="h-3 w-[1px] bg-white/10" />

              {/* Zoom Controls */}
              <div className="flex items-center gap-1 font-mono text-[9px] text-[#A4A0AC] tabular-nums">
                <button
                  type="button"
                  onClick={() =>
                    setZoomFactor((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))
                  }
                  aria-label="Zoom out"
                  className="p-0.5 hover:text-white"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-8 text-center">{Math.round(zoomFactor * 100)}%</span>
                <button
                  type="button"
                  onClick={() =>
                    setZoomFactor((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))
                  }
                  aria-label="Zoom in"
                  className="p-0.5 hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              <span className="h-3 w-[1px] bg-white/10" />

              {/* Outer Layer Toggle */}
              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  setOuterLayersVisible((v) => !v);
                }}
                title="Toggle outer skin layer"
                aria-label="Toggle outer skin layer"
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                  outerLayersVisible
                    ? 'text-white'
                    : 'text-[#726E7C] line-through'
                }`}
              >
                <Layers className="h-3 w-3" />
              </button>

              {/* Screenshot PNG Export */}
              <button
                type="button"
                onClick={handleScreenshot}
                title="Save character PNG screenshot"
                aria-label="Save character PNG screenshot"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#A4A0AC] transition-colors hover:text-white"
              >
                <Camera className="h-3 w-3" />
                {captureNotice && <span className="text-emerald-400">Saved</span>}
              </button>

              {/* Fullscreen Cinematic Hide-UI */}
              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  setHideHud((h) => !h);
                }}
                title={hideHud ? 'Show interface' : 'Fullscreen character view'}
                aria-label={hideHud ? 'Show interface' : 'Fullscreen character view'}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#A4A0AC] transition-colors hover:text-white"
              >
                {hideHud ? (
                  <>
                    <Minimize2 className="h-3 w-3 text-[#A855F7]" />
                    <Eye className="h-3 w-3" />
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3 w-3" />
                    <EyeOff className="h-3 w-3" />
                  </>
                )}
              </button>

              {activeEntry.kind === 'team' && focusedMemberUuid && (
                <button
                  type="button"
                  onClick={handleReturnToFormation}
                  className="inline-flex items-center gap-1 border border-white/20 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-white hover:border-[#8429E8]"
                >
                  <ArrowLeft className="h-2.5 w-2.5 text-[#A855F7]" />
                  Team
                </button>
              )}

              {(isCharacterRotated ||
                inspecting ||
                Boolean(focusedMemberUuid) ||
                cameraPreset !== 'hero' ||
                zoomFactor !== 1) && (
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Reset stage view"
                  title="Reset stage view"
                  className="p-1 text-[#8E8B98] transition-colors hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>

            <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#5C5866]">
              {activeEntry.kind === 'team'
                ? 'Drag to rotate · Hover or click member · Scroll wheel or keys to browse'
                : 'Drag to rotate · Ctrl+Wheel to zoom · Click character to inspect'}
            </p>
          </div>

          {/* RIGHT: Compact Key-Locked Standings OR Quick Inspection Panel */}
          <div
            className={`col-span-4 flex items-center justify-end pl-4 transition-all duration-200 ${
              hideHud
                ? 'pointer-events-none translate-x-4 opacity-0'
                : 'pointer-events-auto translate-x-0 opacity-100'
            }`}
          >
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
                  className="flex w-full justify-end"
                >
                  <QuickProfileOverlay
                    selected={activeEntry}
                    category={category}
                    rankedSlot={activeRankedSlot}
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
                        leaderboardSelectedKey: activeEntry.key,
                      });
                      navigateWithTransition(path);
                    }}
                    onCompareTarget={handleCompareTarget}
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
                  aria-label="Ranked standings"
                  className="w-full max-w-[318px]"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-white/[0.08] pb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                    <div className="flex items-center gap-3">
                      {category === 'ranked' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRankedViewMode('holders');
                              setSelectedVacantRank(null);
                            }}
                            className={
                              rankedViewMode === 'holders'
                                ? 'text-white'
                                : 'text-[#726E7C] hover:text-white'
                            }
                          >
                            Holders ({dominionEntries.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setRankedViewMode('slots')}
                            className={
                              rankedViewMode === 'slots'
                                ? 'text-[#F2BC45]'
                                : 'text-[#726E7C] hover:text-white'
                            }
                          >
                            All 30 Slots
                          </button>
                        </>
                      ) : (
                        <span>Standings</span>
                      )}
                    </div>
                    <span className="tabular-nums">
                      {wsState === 'connected' ? 'Live' : 'Synced'} ·{' '}
                      {category === 'ranked' && rankedViewMode === 'slots'
                        ? '30'
                        : dominionEntries.length}
                    </span>
                  </div>

                  {category === 'ranked' && rankedViewMode === 'slots' ? (
                    <div
                      data-scroll-isolated="true"
                      className="max-h-[415px] divide-y divide-white/[0.05] overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {resolvedRankedSlots.map((slot) => {
                        const isOccupied = slot.occupied && Boolean(slot.holderUuid);
                        const isActiveSlot =
                          selectedVacantRank === slot.position ||
                          (!selectedVacantRank &&
                            activeEntry.kind === 'player' &&
                            (activeEntry.entry.rankedPosition ?? activeEntry.rank) ===
                              slot.position);
                        const slotColor = getCategoryAccent('ranked', slot.position);

                        return (
                          <button
                            key={slot.position}
                            type="button"
                            onClick={() => {
                              playSfx('click');
                              if (isOccupied && slot.holderUuid) {
                                const holderIdx = dominionEntries.findIndex(
                                  (e) =>
                                    e.key.toLowerCase() ===
                                    slot.holderUuid!.toLowerCase(),
                                );
                                if (holderIdx >= 0) {
                                  selectIndex(holderIdx);
                                  return;
                                }
                              }
                              setSelectedVacantRank(slot.position);
                            }}
                            className={`group flex w-full items-center justify-between gap-2.5 py-2 pl-2 pr-1 text-left transition-colors ${
                              isActiveSlot
                                ? 'bg-white/[0.05] text-white'
                                : 'text-[#8E8B98] hover:text-white'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-1 w-1 shrink-0"
                                style={{
                                  backgroundColor: isActiveSlot
                                    ? slotColor
                                    : 'transparent',
                                }}
                              />
                              <span
                                className="w-5 shrink-0 font-mono text-[11px] font-bold tabular-nums"
                                style={{
                                  color: isActiveSlot ? slotColor : '#5C5866',
                                }}
                              >
                                {String(slot.position).padStart(2, '0')}
                              </span>
                              {slot.skin && (
                                <MinecraftHeadAvatar
                                  skin={slot.skin}
                                  size={18}
                                  className="shrink-0"
                                />
                              )}
                              <span
                                className={`truncate text-[13px] ${
                                  isOccupied
                                    ? 'font-medium text-white'
                                    : 'font-normal text-[#5C5866]'
                                }`}
                              >
                                {isOccupied && slot.holderUsername
                                  ? slot.holderUsername
                                  : 'Vacant Slot'}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#8E8B98]">
                              {slot.perks.hearts !== null
                                ? `${slot.perks.hearts}♥`
                                : '—'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      data-scroll-isolated="true"
                      className="max-h-[415px] divide-y divide-white/[0.05] overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {dominionEntries.map((item, idx) => {
                        const active = activeEntry.key === item.key;
                        const accent = getCategoryAccent(category, item.rank);
                        const itemDelta = deltaMap[item.key];
                        return (
                          <motion.button
                            layout={!reduced}
                            key={item.key}
                            ref={(el) => {
                              dirRowRefs.current[item.key] = el;
                            }}
                            type="button"
                            onClick={() => {
                              if (active) {
                                playSfx('click');
                                setInspecting(true);
                              } else {
                                selectIndex(idx);
                              }
                            }}
                            className={`group flex w-full items-center justify-between gap-2.5 py-2 pl-2 pr-1 text-left transition-colors ${
                              active
                                ? 'bg-white/[0.05] text-white'
                                : 'text-[#8E8B98] hover:text-white'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-1 w-1 shrink-0"
                                style={{
                                  backgroundColor: active ? accent : 'transparent',
                                }}
                              />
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

                            <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] tabular-nums">
                              {itemDelta && itemDelta.ratingDelta !== 0 && (
                                <span
                                  className={`text-[10px] font-semibold ${
                                    itemDelta.ratingDelta > 0
                                      ? 'text-emerald-400'
                                      : 'text-rose-400'
                                  }`}
                                >
                                  {itemDelta.ratingDelta > 0
                                    ? `+${itemDelta.ratingDelta}`
                                    : itemDelta.ratingDelta}
                                </span>
                              )}
                              <span className="text-[#A4A0AC] group-hover:text-white">
                                {getEntryShortMetric(item, category)}
                              </span>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  )}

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
      {activeEntry && !hideHud && (
        <div
          className="relative z-10 flex flex-col justify-between gap-4 px-4 pb-[max(1.5rem,var(--safe-bottom))] sm:px-6 lg:hidden"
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
            if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
              stepIndex(dx < 0 ? 1 : -1);
            }
          }}
        >
          {/* Upper stage rank indicator & mobile browsing controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <MaskedSlideText
              textKey={`m-rank-${activeEntry.key}-${category}`}
              direction={direction}
              reducedMotion={reduced}
            >
              <span
                className="font-display text-4xl font-extrabold leading-none tracking-[-0.04em] tabular-nums sm:text-5xl"
                style={{ color: rankAccent }}
              >
                {String(activeEntry.rank).padStart(2, '0')}
              </span>
            </MaskedSlideText>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              {activeEntry.kind === 'team' && (
                <button
                  type="button"
                  onClick={() => setShowTeamRosterModal(true)}
                  className="inline-flex min-h-[44px] items-center border border-white/15 px-3 py-2 text-white"
                >
                  Members
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowStandingsDrawer(true)}
                className="inline-flex min-h-[44px] items-center border border-white/15 px-3 py-2 text-white"
              >
                {category === 'team_elo' ? 'Teams' : 'Roster'}
              </button>
              <button
                type="button"
                onClick={() => stepIndex(-1)}
                disabled={safeIndex <= 0}
                aria-label="Previous rank"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/15 p-2 text-white disabled:opacity-30"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => stepIndex(1)}
                disabled={safeIndex >= dominionEntries.length - 1}
                aria-label="Next rank"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/15 p-2 text-white disabled:opacity-30"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Lower Editorial Info Dock */}
          <div className="border-t border-white/[0.1] bg-[#000000]/95 pt-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
                  {isTeamDirectoryActive ? 'Teams Directory' : currentMeta.shortLabel} · #
                  {activeEntry.rank}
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

              <div className="flex flex-wrap items-center gap-2">
                {activeEntry.kind === 'team' && focusedMemberUuid && (
                  <button
                    type="button"
                    onClick={handleReturnToFormation}
                    className="inline-flex min-h-[44px] items-center border border-white/25 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-white"
                  >
                    Formation
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleCompareTarget(
                      activeEntry.kind === 'player' ? 'players' : 'teams',
                      activeEntry.key,
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#8429E8]/55 bg-[#8429E8]/12 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white"
                >
                  <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
                  Compare
                </button>
                <button
                  type="button"
                  onClick={() => setInspecting(true)}
                  className="inline-flex min-h-[44px] items-center border border-white/25 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white"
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
            className="fixed inset-x-0 bottom-0 z-30 flex max-h-[82dvh] justify-center overflow-y-auto border-t border-white/[0.15] bg-[#050508] p-4 pb-[max(1.25rem,var(--safe-bottom))] sm:p-5 lg:hidden"
            data-scroll-isolated="true"
          >
            <QuickProfileOverlay
              selected={activeEntry}
              category={category}
              rankedSlot={activeRankedSlot}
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
                  leaderboardSelectedKey: activeEntry.key,
                });
                navigateWithTransition(path);
              }}
              onCompareTarget={handleCompareTarget}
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
          leaderUuid={
            activeTeamProfile?.leader.uuid ?? activeEntry.entry.leader.uuid
          }
          teamElo={activeTeamProfile?.teamElo ?? activeEntry.entry.teamElo}
          divisionName={
            (activeTeamProfile?.division ?? activeEntry.entry.division)?.name ??
            null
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
              leaderboardSelectedKey: activeEntry.key,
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
                    {isTeamDirectoryActive ? 'Teams Directory' : currentMeta.label}{' '}
                    — All {dominionEntries.length} Entries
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
