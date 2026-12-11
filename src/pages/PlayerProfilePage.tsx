import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Share2,
  Check,
  GitCompare,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Swords,
  TrendingUp,
  Crown,
  Shield,
  Calendar,
  Globe,
  Package,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  ApiMeta,
  CombatEncounterSummary,
  PlayerProfileFull,
} from '../types/rivalzCore';
import { CORRUPTION_ENTRIES } from '../data/corruptionRegistry';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { rivalzWsClient } from '../services/rivalzWsClient';
import { PlayerCharacter3DCanvas } from '../components/minecraft/PlayerCharacter3DCanvas';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import {
  ActivityHeatmapChart,
  ComparativeBarChart,
  EloProgressionChart,
} from '../components/charts/RivalzCharts';
import { EncounterDetailModal } from '../components/profiles/EncounterDetailModal';
import {
  VirtualizedItemStatsTable,
  VirtualizedWorldStatsTable,
} from '../components/profiles/VirtualizedStatsTable';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import {
  formatIsoDateShort,
  formatIsoDateTime,
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';
import { setRouteSeo } from '../utils/seo';

type ProfileTab =
  | 'overview'
  | 'combat'
  | 'elo'
  | 'ranked'
  | 'team'
  | 'activity'
  | 'world'
  | 'items'
  | 'advancements'
  | 'records'
  | 'rivalries';

const TABS: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'combat', label: 'Combat', icon: <Swords className="h-3.5 w-3.5" /> },
  { id: 'elo', label: 'ELO', icon: <TrendingUp className="h-3.5 w-3.5" /> },
  { id: 'ranked', label: 'Ranked', icon: <Crown className="h-3.5 w-3.5" /> },
  { id: 'team', label: 'Team', icon: <Shield className="h-3.5 w-3.5" /> },
  { id: 'activity', label: 'Activity', icon: <Calendar className="h-3.5 w-3.5" /> },
  { id: 'world', label: 'World', icon: <Globe className="h-3.5 w-3.5" /> },
  { id: 'items', label: 'Items', icon: <Package className="h-3.5 w-3.5" /> },
  { id: 'advancements', label: 'Advancements', icon: <Award className="h-3.5 w-3.5" /> },
  { id: 'records', label: 'Records', icon: <Trophy className="h-3.5 w-3.5" /> },
  { id: 'rivalries', label: 'Rivalries', icon: <Users className="h-3.5 w-3.5" /> },
];

function isValidTab(raw: string | null): raw is ProfileTab {
  return TABS.some((t) => t.id === raw);
}

export const PlayerProfilePage: React.FC = () => {
  const { identifier = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigateWithTransition } = useRouteTransition();

  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    isValidTab(initialTabParam) ? initialTabParam : 'overview',
  );

  const [profile, setProfile] = useState<PlayerProfileFull | null>(null);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'not_found' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pose, setPose] = useState<'standing_idle' | 'combat_pose'>('standing_idle');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [selectedEncounter, setSelectedEncounter] =
    useState<CombatEncounterSummary | null>(null);
  const [advQuery, setAdvQuery] = useState('');

  const loadProfile = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      if (!identifier) return;
      setStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
      const res = await rivalzApiClient.getPlayerProfile(
        identifier,
        signal,
        bypassCache,
      );
      if (signal?.aborted) return;
      setMeta(res.meta);
      if (res.ok && res.data) {
        setProfile(res.data);
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);
      } else {
        setProfile(null);
        setStatus(res.status === 'not_found' ? 'not_found' : 'unavailable');
        setErrorMsg(res.errorMessage);
      }
    },
    [identifier],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadProfile(false, ctrl.signal);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadProfile(true, ctrl.signal);
      }
    }, 30_000);
    return () => {
      ctrl.abort();
      window.clearInterval(id);
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    setRouteSeo({
      title: `${profile.username} — Rivalz SMP Competitive Profile`,
      description: `Verified statistics, ELO progression, RankedSMPX status, and match history for ${profile.username} on Rivalz SMP.`,
      canonicalPath: `/players/${encodeURIComponent(profile.uuid)}`,
    });
  }, [profile]);

  // Live WS updates for this player
  useEffect(() => {
    if (!profile) return;
    const unsub = rivalzWsClient.subscribeEvents((ev) => {
      if (
        (ev.type === 'player_presence' && ev.payload.uuid === profile.uuid) ||
        (ev.type === 'elo_update' && ev.payload.uuid === profile.uuid) ||
        (ev.type === 'ranked_update' && ev.payload.uuid === profile.uuid) ||
        (ev.type === 'stats_update' && ev.payload.uuid === profile.uuid) ||
        ev.type === 'encounter_recorded' ||
        ev.type === 'revision_gap'
      ) {
        rivalzApiClient.invalidateCache(`player:${identifier.toLowerCase()}`);
        void loadProfile(true);
      }
    });
    return () => unsub();
  }, [profile, identifier, loadProfile]);

  const accentTheme = useMemo(() => {
    if (!profile) return { hex: '#8429E8', sourceLabel: 'Rivalz Core' };
    if (profile.corruptionId) {
      const corr = CORRUPTION_ENTRIES.find(
        (c) => c.id.toLowerCase() === profile.corruptionId!.toLowerCase(),
      );
      if (corr) {
        return {
          hex: corr.decorativeVisual.accentHex,
          sourceLabel: `${corr.name} Corruption`,
        };
      }
    }
    if (profile.elo.division) {
      return {
        hex: profile.elo.division.accentHex,
        sourceLabel: profile.elo.division.name,
      };
    }
    if (profile.ranked && profile.ranked.position === 1) {
      return { hex: '#F2BC45', sourceLabel: 'Ranked #1 Sovereign' };
    }
    return { hex: '#8429E8', sourceLabel: 'Rivalz Core' };
  }, [profile]);

  const handleTabChange = (tab: ProfileTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const filteredAdvancements = useMemo(() => {
    if (!profile) return [];
    const q = advQuery.trim().toLowerCase();
    if (!q) return profile.advancements;
    return profile.advancements.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.description?.toLowerCase().includes(q) ?? false),
    );
  }, [profile, advQuery]);

  const advancementCounts = useMemo(() => {
    if (!profile) return { completed: 0, inProgress: 0 };
    let completed = 0;
    let inProgress = 0;
    for (const a of profile.advancements) {
      if (a.completed || a.completedAtIso) completed += 1;
      else inProgress += 1;
    }
    return { completed, inProgress };
  }, [profile]);

  return (
    <div className="min-h-screen bg-[#000000] px-4 pt-24 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              navigateWithTransition('/leaderboards')
            }
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dominion
          </button>

          {profile && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  navigateWithTransition(
                    `/compare?mode=players&a=${encodeURIComponent(profile.uuid)}`,
                  )
                }
                className="flex items-center gap-2 border border-white/15 bg-[#110F18] px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-purple-500/60"
              >
                <GitCompare className="h-3.5 w-3.5 text-purple-400" />
                Compare Player
              </button>
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="flex items-center gap-2 border border-white/15 bg-[#110F18] px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-purple-500/60"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-purple-300" />
                    Share Profile
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadProfile(true)}
          onFixturesToggled={() => void loadProfile(true)}
        />

        {profile && (
          <>
            {/* Hero Identity Header + 3D Character */}
            <section
              aria-label="Player Identity Summary"
              className="grid grid-cols-1 gap-8 border-t border-b border-white/[0.1] bg-[#000000] py-7 lg:grid-cols-12"
              style={{ borderTop: `1.5px solid ${accentTheme.hex}` }}
            >
              <div className="lg:col-span-4 space-y-3">
                <PlayerCharacter3DCanvas
                  skin={profile.skin}
                  pose={pose}
                  accentHex={accentTheme.hex}
                />
                <div className="flex items-center justify-center gap-6 border-t border-white/[0.08] pt-3">
                  <button
                    type="button"
                    onClick={() => setPose('standing_idle')}
                    className={`relative pb-1.5 font-mono text-[11px] uppercase tracking-[0.16em] transition ${
                      pose === 'standing_idle'
                        ? 'text-white'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    Standing Pose
                    {pose === 'standing_idle' && (
                      <span className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#8429E8]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPose('combat_pose')}
                    className={`relative pb-1.5 font-mono text-[11px] uppercase tracking-[0.16em] transition ${
                      pose === 'combat_pose'
                        ? 'text-white'
                        : 'text-zinc-500 hover:text-white'
                    }`}
                  >
                    Combat Stance
                    {pose === 'combat_pose' && (
                      <span className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#8429E8]" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-6 lg:col-span-8">
                <div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-[0.18em]">
                    <span
                      className="flex items-center gap-2"
                      style={{ color: accentTheme.hex }}
                    >
                      <span
                        className={`h-2 w-2 ${
                          profile.online ? 'bg-emerald-400' : 'bg-zinc-600'
                        }`}
                      />
                      {profile.online ? 'Online on Rivalz' : 'Offline'}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400">{accentTheme.sourceLabel}</span>
                    {profile.ranked && profile.ranked.position > 0 && (
                      <>
                        <span className="text-zinc-600">·</span>
                        <span className="text-amber-300">
                          RankedSMPX #{profile.ranked.position}
                        </span>
                      </>
                    )}
                  </div>

                  <h1 className="mt-2 font-tight text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                    {profile.username}
                  </h1>

                  <p className="mt-1 font-mono text-xs text-zinc-500">
                    UUID: {profile.uuid}
                    {profile.previousUsernames.length > 0 &&
                      ` · Previous IGNs: ${profile.previousUsernames.join(', ')}`}
                  </p>

                  {profile.team && (
                    <button
                      type="button"
                      onClick={() =>
                        navigateWithTransition(
                          `/teams/${encodeURIComponent(profile.team!.id)}`,
                        )
                      }
                      className="mt-4 inline-flex items-center gap-3 border border-white/10 bg-[#12101A] px-3.5 py-2 text-left transition hover:border-purple-500/60"
                    >
                      {profile.team.banner && (
                        <MinecraftBannerView
                          banner={profile.team.banner}
                          alt={`${profile.team.name} banner`}
                          widthPx={16}
                          heightPx={32}
                        />
                      )}
                      <div>
                        <div className="text-sm font-bold text-white">
                          {profile.team.tag ? `[${profile.team.tag}] ` : ''}
                          {profile.team.name}
                        </div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          {profile.team.role || 'Member'} ·{' '}
                          {formatNullableNumber(profile.team.elo)} Team ELO
                        </div>
                      </div>
                      <ArrowUpRight className="ml-2 h-4 w-4 text-zinc-400" />
                    </button>
                  )}
                </div>

                <dl className="grid grid-cols-2 divide-y divide-white/[0.08] border-t border-white/[0.08] sm:grid-cols-4 sm:divide-y-0 sm:divide-x tabular-nums">
                  <div className="py-3.5 sm:pr-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Current ELO
                    </dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-white">
                      {profile.competitiveEngineEnabled === false && !profile.accountInitialized
                        ? 'Unrated'
                        : formatNullableNumber(profile.elo.current)}
                    </dd>
                    <dd
                      className="mt-0.5 font-mono text-[11px]"
                      style={{ color: profile.elo.division?.colorHex || '#A1A1AA' }}
                    >
                      {profile.competitiveEngineEnabled === false && !profile.accountInitialized
                        ? `Rating Engine Inactive (${formatNullableNumber(profile.elo.current)} base)`
                        : profile.elo.division?.name || 'Uncalibrated'}
                    </dd>
                  </div>

                  <div className="py-3.5 sm:px-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Ordinary K / D
                    </dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-white">
                      {formatNullableNumber(profile.combat.ordinaryKd, 2)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[11px] text-zinc-400">
                      {formatNullableNumber(profile.combat.ordinaryKills)}K /{' '}
                      {formatNullableNumber(profile.combat.ordinaryDeaths)}D
                    </dd>
                  </div>

                  <div className="py-3.5 sm:px-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Rated W / L
                    </dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-white">
                      {formatNullableNumber(profile.combat.ratedVictories)} -{' '}
                      {formatNullableNumber(profile.combat.ratedDefeats)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[11px] text-zinc-400">
                      Win Rate:{' '}
                      {profile.combat.ratedWinRatePct !== null
                        ? `${profile.combat.ratedWinRatePct.toFixed(1)}%`
                        : '—'}
                    </dd>
                  </div>

                  <div className="py-3.5 sm:pl-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Active Playtime
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-white">
                      {formatPlaytimeSeconds(profile.activity.activePlaytimeSeconds)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[11px] text-zinc-500">
                      AFK: {formatPlaytimeSeconds(profile.activity.afkPlaytimeSeconds)}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>

            {/* 10 Minimal Editorial Profile Category Tabs */}
            <nav
              aria-label="Player statistics categories"
              className="flex flex-wrap gap-x-6 gap-y-2 border-b border-white/[0.1]"
            >
              {TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTabChange(t.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex items-center gap-2 pb-3 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {t.icon}
                    {t.label}
                    {active && (
                      <span className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#8429E8]" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Tab Views */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-8">
                  <EloProgressionChart
                    points={profile.elo.history}
                    accentHex={accentTheme.hex}
                    label="Player ELO Trajectory"
                  />

                  <div className="border border-white/10 bg-[#0B0910] p-5">
                    <h2 className="border-b border-white/10 pb-3 font-tight text-base font-bold uppercase tracking-wider text-white">
                      Recent Combat Encounters
                    </h2>
                    {profile.combat.recentEncounters.length === 0 ? (
                      <p className="py-6 text-sm text-zinc-500">
                        No combat encounters recorded yet.
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-white/5">
                        {profile.combat.recentEncounters.slice(0, 6).map((enc) => (
                          <button
                            key={enc.id}
                            type="button"
                            onClick={() => setSelectedEncounter(enc)}
                            className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left text-xs transition hover:bg-white/[0.03] tabular-nums"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`w-16 font-mono font-bold uppercase ${
                                  enc.outcome === 'victory'
                                    ? 'text-emerald-400'
                                    : enc.outcome === 'defeat'
                                      ? 'text-rose-400'
                                      : 'text-zinc-400'
                                }`}
                              >
                                {enc.outcome}
                              </span>
                              <div>
                                <div className="font-semibold text-white">
                                  vs {enc.opponentUsername || `${enc.participantCount} Fighters`}
                                </div>
                                <div className="font-mono text-[10px] text-zinc-500">
                                  {enc.finalWeaponName || 'Unknown Weapon'} ·{' '}
                                  {enc.rated ? 'Rated' : 'Unrated'}
                                </div>
                              </div>
                            </div>
                            <div className="text-right font-mono">
                              <div className="text-zinc-200">
                                {enc.playerEloDelta !== null
                                  ? `${enc.playerEloDelta >= 0 ? '+' : ''}${enc.playerEloDelta} ELO`
                                  : 'Unrated'}
                              </div>
                              <div className="text-[10px] text-zinc-500">
                                {formatIsoDateShort(enc.occurredAtIso)}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-6 lg:col-span-4">
                  <div className="border border-white/10 bg-[#0B0910] p-5">
                    <h2 className="border-b border-white/10 pb-3 font-tight text-base font-bold uppercase tracking-wider text-white">
                      Profile Telemetry
                    </h2>
                    <dl className="mt-3 space-y-2.5 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">Peak ELO</dt>
                        <dd className="font-mono font-semibold text-white">
                          {formatNullableNumber(profile.elo.highest)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">Current Streak</dt>
                        <dd className="font-mono text-white">
                          {formatNullableNumber(profile.combat.currentStreak)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">Best Win Streak</dt>
                        <dd className="font-mono text-emerald-400">
                          {formatNullableNumber(profile.combat.bestWinStreak)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">Last Active</dt>
                        <dd className="font-mono text-zinc-300">
                          {formatIsoDateShort(profile.lastRecordedActivityIso)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-zinc-400">Tracking Since</dt>
                        <dd className="font-mono text-zinc-300">
                          {formatIsoDateShort(profile.trackingStartedAtIso)}
                        </dd>
                      </div>
                      {profile.vanillaHighlights && (
                        <>
                          <div className="flex justify-between border-t border-white/5 pt-2">
                            <dt className="text-zinc-400">Blocks Mined</dt>
                            <dd className="font-mono text-zinc-200">
                              {formatNullableNumber(profile.vanillaHighlights.blocksMinedTotal)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-zinc-400">Items Used</dt>
                            <dd className="font-mono text-zinc-200">
                              {formatNullableNumber(profile.vanillaHighlights.itemsUsedTotal)}
                            </dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-zinc-400">Mobs Eliminated</dt>
                            <dd className="font-mono text-zinc-200">
                              {formatNullableNumber(profile.vanillaHighlights.mobsKilledTotal)}
                            </dd>
                          </div>
                        </>
                      )}
                      {profile.corruptionAvailability && (
                        <div className="flex justify-between border-t border-white/5 pt-2">
                          <dt className="text-zinc-400">Corrupted SMP</dt>
                          <dd className="font-mono text-[11px] uppercase text-zinc-400">
                            {profile.corruptionId || profile.corruptionAvailability}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  <ComparativeBarChart
                    title="Top Weapons"
                    accentHex={accentTheme.hex}
                    items={profile.combat.mostUsedWeapons.slice(0, 5).map((w) => ({
                      id: w.weaponId,
                      label: w.weaponName,
                      value: w.uses,
                      formattedValue: `${w.uses} uses`,
                      subLabel:
                        w.kills !== null ? `${w.kills} kills` : undefined,
                    }))}
                  />
                </div>
              </div>
            )}

            {activeTab === 'combat' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="border border-white/10 bg-[#0B0910] p-5 tabular-nums">
                    <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-400">
                      Ordinary World Combat
                    </h2>
                    <div className="mt-4 grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-xs text-zinc-500">Kills</div>
                        <div className="font-mono text-xl font-bold text-white">
                          {formatNullableNumber(profile.combat.ordinaryKills)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-zinc-500">Deaths</div>
                        <div className="font-mono text-xl font-bold text-white">
                          {formatNullableNumber(profile.combat.ordinaryDeaths)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-zinc-500">K / D</div>
                        <div className="font-mono text-xl font-bold text-white">
                          {formatNullableNumber(profile.combat.ordinaryKd, 2)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#0B0910] p-5 tabular-nums">
                    <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-purple-300">
                      Rated Competitive Record
                    </h2>
                    <div className="mt-4 grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-xs text-zinc-500">Victories</div>
                        <div className="font-mono text-xl font-bold text-emerald-400">
                          {formatNullableNumber(profile.combat.ratedVictories)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-zinc-500">Defeats</div>
                        <div className="font-mono text-xl font-bold text-rose-400">
                          {formatNullableNumber(profile.combat.ratedDefeats)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-zinc-500">Win Rate</div>
                        <div className="font-mono text-xl font-bold text-white">
                          {profile.combat.ratedWinRatePct !== null
                            ? `${profile.combat.ratedWinRatePct.toFixed(1)}%`
                            : '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <ComparativeBarChart
                    title="Weapon Distribution"
                    accentHex={accentTheme.hex}
                    items={profile.combat.mostUsedWeapons.map((w) => ({
                      id: w.weaponId,
                      label: w.weaponName,
                      value: w.uses,
                      formattedValue: `${w.uses} uses`,
                      subLabel: `Kills: ${formatNullableNumber(w.kills)} · Damage: ${formatNullableNumber(w.damageDealt, 1)}`,
                    }))}
                  />

                  <div className="border border-white/10 bg-[#0B0910] p-5">
                    <h3 className="border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                      Primary Rivalries
                    </h3>
                    {profile.rivalries.length === 0 ? (
                      <p className="py-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
                        No verified rivalries recorded
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-white/5 tabular-nums">
                        {profile.rivalries.map((r) => (
                          <div
                            key={r.opponentId}
                            className="flex items-center justify-between py-2.5 text-xs"
                          >
                            <div>
                              <button
                                type="button"
                                onClick={() =>
                                  navigateWithTransition(
                                    r.opponentKind === 'team'
                                      ? `/teams/${encodeURIComponent(r.opponentId)}`
                                      : `/players/${encodeURIComponent(r.opponentId)}`,
                                  )
                                }
                                className="font-semibold text-white hover:text-purple-300"
                              >
                                {r.opponentName}
                              </button>
                              <div className="font-mono text-[10px] text-zinc-500">
                                {r.totalEncounters} encounters · Last{' '}
                                {formatIsoDateShort(r.lastEncounterIso)}
                              </div>
                            </div>
                            <div className="text-right font-mono">
                              <span className="text-emerald-400">{r.victories}W</span>
                              {' - '}
                              <span className="text-rose-400">{r.defeats}L</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="border border-white/10 bg-[#09080E]">
                  <div className="border-b border-white/10 px-5 py-3.5 font-tight text-sm font-bold uppercase tracking-wider text-white">
                    Recorded Encounter Ledger (Click any row for full breakdown)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Opponent</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Outcome</th>
                          <th className="px-4 py-3">Weapon</th>
                          <th className="px-4 py-3 text-right">Dmg Dealt / Recv</th>
                          <th className="px-4 py-3 text-right">ELO Δ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 tabular-nums">
                        {profile.combat.recentEncounters.map((enc) => (
                          <tr
                            key={enc.id}
                            onClick={() => setSelectedEncounter(enc)}
                            className="cursor-pointer transition hover:bg-white/[0.04]"
                          >
                            <td className="px-4 py-3 font-mono text-zinc-400">
                              {formatIsoDateTime(enc.occurredAtIso)}
                            </td>
                            <td className="px-4 py-3 font-semibold text-white">
                              {enc.opponentUsername || `${enc.participantCount}-player clash`}
                            </td>
                            <td className="px-4 py-3 font-mono uppercase text-zinc-400">
                              {enc.rated ? 'Rated' : 'Unrated'}
                            </td>
                            <td className="px-4 py-3 font-mono font-bold uppercase">
                              <span
                                className={
                                  enc.outcome === 'victory'
                                    ? 'text-emerald-400'
                                    : enc.outcome === 'defeat'
                                      ? 'text-rose-400'
                                      : 'text-zinc-300'
                                }
                              >
                                {enc.outcome}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-zinc-300">
                              {enc.finalWeaponName || '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-zinc-300">
                              {formatNullableNumber(enc.damageDealt, 1)} /{' '}
                              {formatNullableNumber(enc.damageReceived, 1)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-white">
                              {enc.playerEloDelta !== null
                                ? `${enc.playerEloDelta >= 0 ? '+' : ''}${enc.playerEloDelta}`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'elo' && (
              <div className="space-y-6">
                {profile.competitiveEngineEnabled === false && (
                  <div className="border border-white/10 bg-[#0B0910] px-5 py-4 font-mono text-xs text-zinc-400">
                    Competitive Rating Engine is currently inactive on Rivalz Core. Players start at{' '}
                    <span className="text-white">
                      {formatNullableNumber(profile.elo.current ?? 1000)}
                    </span>{' '}
                    baseline until rated combat launches.
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 tabular-nums">
                  {[
                    ['Current ELO', formatNullableNumber(profile.elo.current)],
                    ['Peak ELO', formatNullableNumber(profile.elo.highest)],
                    ['Lowest ELO', formatNullableNumber(profile.elo.lowest)],
                    [
                      'Total Gained',
                      profile.elo.totalGained !== null
                        ? `+${formatNullableNumber(profile.elo.totalGained)}`
                        : '—',
                    ],
                    [
                      'Total Lost',
                      profile.elo.totalLost !== null
                        ? `-${formatNullableNumber(profile.elo.totalLost)}`
                        : '—',
                    ],
                    [
                      'Biggest Match Gain',
                      profile.elo.biggestGain !== null
                        ? `+${formatNullableNumber(profile.elo.biggestGain)}`
                        : '—',
                    ],
                  ].map(([k, v]) => (
                    <div key={k} className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        {k}
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold text-white">{v}</dd>
                    </div>
                  ))}
                </dl>

                {profile.elo.divisionProgressPct !== null && (
                  <div className="border border-white/10 bg-[#0B0910] p-5">
                    <div className="flex items-center justify-between font-mono text-xs uppercase tracking-wider text-zinc-300">
                      <span>
                        Current Division: {profile.elo.division?.name || '—'}
                      </span>
                      <span>
                        {profile.elo.nextDivision
                          ? `Next: ${profile.elo.nextDivision.name} (${profile.elo.divisionProgressPct}%)`
                          : `${profile.elo.divisionProgressPct}%`}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full bg-white/10">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.max(0, Math.min(100, profile.elo.divisionProgressPct))}%`,
                          backgroundColor: accentTheme.hex,
                        }}
                      />
                    </div>
                  </div>
                )}

                <EloProgressionChart
                  points={profile.elo.history}
                  accentHex={accentTheme.hex}
                  label="Complete ELO History & Division Transitions"
                />

                {profile.elo.strongestDefeated && (
                  <div className="border border-white/10 bg-[#0B0910] p-5 text-sm">
                    <span className="font-mono text-xs uppercase tracking-wider text-zinc-500">
                      Strongest Rated Opponent Defeated:{' '}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigateWithTransition(
                          `/players/${encodeURIComponent(profile.elo.strongestDefeated!.uuid)}`,
                        )
                      }
                      className="font-bold text-white hover:text-purple-300"
                    >
                      {profile.elo.strongestDefeated.username}
                    </button>
                    <span className="ml-2 font-mono text-xs text-zinc-400">
                      ({formatNullableNumber(profile.elo.strongestDefeated.eloAtMatch)} ELO on{' '}
                      {formatIsoDateShort(profile.elo.strongestDefeated.occurredAtIso)})
                    </span>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'ranked' && (
              <div className="space-y-6">
                {!profile.ranked ? (
                  <div className="border border-white/10 bg-[#0B0910] p-8 text-center text-sm text-zinc-400">
                    No RankedSMPX status is currently assigned to this player.
                  </div>
                ) : (
                  <>
                    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 tabular-nums">
                      <div className="border border-white/10 bg-[#0D0B12] p-5">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                          Current RankedSMPX Position
                        </dt>
                        <dd className="mt-1 font-mono text-3xl font-extrabold text-amber-300">
                          {profile.ranked.position > 0
                            ? `#${profile.ranked.position}`
                            : profile.ranked.position === 0
                              ? 'UNRANKED (0)'
                              : 'BLACKLISTED (-1)'}
                        </dd>
                      </div>
                      <div className="border border-white/10 bg-[#0D0B12] p-5">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                          Highest Recorded Rank
                        </dt>
                        <dd className="mt-1 font-mono text-2xl font-bold text-white">
                          {profile.ranked.highestPosition && profile.ranked.highestPosition > 0
                            ? `#${profile.ranked.highestPosition}`
                            : '—'}
                        </dd>
                      </div>
                      <div className="border border-white/10 bg-[#0D0B12] p-5">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                          Assigned At
                        </dt>
                        <dd className="mt-1 font-mono text-base text-zinc-200">
                          {formatIsoDateShort(profile.ranked.assignedAtIso)}
                        </dd>
                      </div>
                    </dl>

                    <div className="border border-white/10 bg-[#0B0910] p-5">
                      <h2 className="border-b border-white/10 pb-3 font-tight text-base font-bold uppercase tracking-wider text-white">
                        Verified Position Perks
                      </h2>
                      {!profile.ranked.perksAvailable ? (
                        <p className="mt-4 text-sm text-zinc-400">
                          Perks for position #{profile.ranked.position} are not verified or assigned by Rivalz Core. Unverified perks are never extrapolated.
                        </p>
                      ) : (
                        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                          <div className="border border-white/10 bg-[#121018] p-3">
                            <dt className="font-mono text-[10px] uppercase text-zinc-500">Hearts</dt>
                            <dd className="mt-1 font-mono text-base font-bold text-white">
                              {formatNullableNumber(profile.ranked.hearts)}
                            </dd>
                          </div>
                          <div className="border border-white/10 bg-[#121018] p-3">
                            <dt className="font-mono text-[10px] uppercase text-zinc-500">XP Multiplier</dt>
                            <dd className="mt-1 font-mono text-base font-bold text-white">
                              {profile.ranked.xpMultiplier !== null
                                ? `${profile.ranked.xpMultiplier}x`
                                : '—'}
                            </dd>
                          </div>
                          <div className="border border-white/10 bg-[#121018] p-3">
                            <dt className="font-mono text-[10px] uppercase text-zinc-500">Potion Multiplier</dt>
                            <dd className="mt-1 font-mono text-base font-bold text-white">
                              {profile.ranked.potionMultiplier !== null
                                ? `${profile.ranked.potionMultiplier}x`
                                : '—'}
                            </dd>
                          </div>
                          <div className="border border-white/10 bg-[#121018] p-3">
                            <dt className="font-mono text-[10px] uppercase text-zinc-500">Extra Slots</dt>
                            <dd className="mt-1 font-mono text-base font-bold text-white">
                              {formatNullableNumber(profile.ranked.extraInventorySlots)}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>

                    {profile.rankHistory.length > 0 && (
                      <div className="border border-white/10 bg-[#0B0910] p-5">
                        <h3 className="border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                          Rank Change History
                        </h3>
                        <ul className="mt-3 divide-y divide-white/5 text-xs tabular-nums">
                          {profile.rankHistory.map((h, i) => (
                            <li key={i} className="flex items-center justify-between py-2.5">
                              <div>
                                <span className="font-mono font-bold text-white">
                                  #{h.fromRank ?? '?'} → #{h.toRank}
                                </span>
                                {h.reason && (
                                  <span className="ml-2 text-zinc-400">· {h.reason}</span>
                                )}
                              </div>
                              <span className="font-mono text-zinc-500">
                                {formatIsoDateTime(h.timestampIso)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'team' && (
              <div className="border border-white/10 bg-[#0B0910] p-6">
                {!profile.team ? (
                  <p className="text-sm text-zinc-400">
                    {profile.username} is not currently affiliated with an active team.
                  </p>
                ) : (
                  <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-4">
                      <MinecraftBannerView
                        banner={profile.team.banner}
                        alt={`${profile.team.name} banner`}
                        widthPx={40}
                        heightPx={80}
                      />
                      <div>
                        <div className="font-mono text-xs uppercase tracking-wider text-purple-400">
                          {profile.team.role || 'Team Member'}
                        </div>
                        <h2 className="mt-1 font-tight text-2xl font-bold text-white">
                          {profile.team.tag ? `[${profile.team.tag}] ` : ''}
                          {profile.team.name}
                        </h2>
                        <p className="mt-1 font-mono text-xs text-zinc-400">
                          Team ELO: {formatNullableNumber(profile.team.elo)} · Joined:{' '}
                          {formatIsoDateShort(profile.team.joinedAtIso)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        navigateWithTransition(
                          `/teams/${encodeURIComponent(profile.team!.id)}`,
                        )
                      }
                      className="flex items-center gap-2 border border-purple-500/50 bg-purple-950/35 px-5 py-3 font-mono text-xs uppercase tracking-[0.16em] text-white hover:bg-purple-800/40"
                    >
                      Open Full Team Profile
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'activity' && (
              <div className="space-y-6">
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4 tabular-nums">
                  <div className="border border-white/10 bg-[#0D0B12] p-4">
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Active Playtime (Non-AFK)
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-white">
                      {formatPlaytimeSeconds(profile.activity.activePlaytimeSeconds)}
                    </dd>
                  </div>
                  <div className="border border-white/10 bg-[#0D0B12] p-4">
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Total Playtime
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-zinc-200">
                      {formatPlaytimeSeconds(profile.activity.totalPlaytimeSeconds)}
                    </dd>
                  </div>
                  <div className="border border-white/10 bg-[#0D0B12] p-4">
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      AFK Playtime
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-zinc-400">
                      {formatPlaytimeSeconds(profile.activity.afkPlaytimeSeconds)}
                    </dd>
                  </div>
                  <div className="border border-white/10 bg-[#0D0B12] p-4">
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      Longest Session
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-white">
                      {formatPlaytimeSeconds(profile.activity.longestSessionSeconds)}
                    </dd>
                  </div>
                </dl>

                <ActivityHeatmapChart
                  cells={profile.activity.heatmap}
                  trackingStartedIso={profile.trackingStartedAtIso}
                />

                <div className="border border-white/10 bg-[#0B0910] p-5">
                  <h3 className="border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                    Recent Recorded Sessions
                  </h3>
                  {profile.activity.sessions.length === 0 ? (
                    <p className="py-6 text-xs text-zinc-500">
                      No session logs recorded yet.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-white/5 text-xs tabular-nums">
                      {profile.activity.sessions.map((s) => (
                        <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                          <span className="font-mono text-zinc-300">
                            {formatIsoDateTime(s.startedAtIso)} →{' '}
                            {s.endedAtIso ? formatIsoDateTime(s.endedAtIso) : 'Active'}
                          </span>
                          <span className="font-mono text-zinc-400">
                            Active: <strong className="text-white">{formatPlaytimeSeconds(s.activeSeconds)}</strong> ·
                            AFK: {formatPlaytimeSeconds(s.afkSeconds)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'world' && (
              <div className="space-y-6">
                {profile.vanillaHighlights && (
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 tabular-nums">
                    <div className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Blocks Mined
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold text-white">
                        {formatNullableNumber(profile.vanillaHighlights.blocksMinedTotal)}
                      </dd>
                    </div>
                    <div className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Items Crafted
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold text-white">
                        {formatNullableNumber(profile.vanillaHighlights.itemsCraftedTotal)}
                      </dd>
                    </div>
                    <div className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Items Used
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold text-white">
                        {formatNullableNumber(profile.vanillaHighlights.itemsUsedTotal)}
                      </dd>
                    </div>
                    <div className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Items Broken
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold text-white">
                        {formatNullableNumber(profile.vanillaHighlights.itemsBrokenTotal)}
                      </dd>
                    </div>
                    <div className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Mobs Killed
                      </dt>
                      <dd className="mt-1 font-mono text-lg font-bold text-white">
                        {formatNullableNumber(profile.vanillaHighlights.mobsKilledTotal)}
                      </dd>
                    </div>
                    <div className="border border-white/10 bg-[#0D0B12] p-4">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                        Baseline Imported
                      </dt>
                      <dd className="mt-1 font-mono text-xs font-semibold text-zinc-300">
                        {formatIsoDateShort(
                          profile.vanillaHighlights.earliestHistoricalBaselineAt,
                        )}
                      </dd>
                    </div>
                  </dl>
                )}

                <VirtualizedWorldStatsTable stats={profile.worldStats} />
              </div>
            )}

            {activeTab === 'items' && (
              <VirtualizedItemStatsTable items={profile.itemStats} />
            )}

            {activeTab === 'advancements' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="text"
                    value={advQuery}
                    onChange={(e) => setAdvQuery(e.target.value)}
                    placeholder="Filter advancements by title or category..."
                    aria-label="Filter advancements"
                    className="w-full max-w-md border border-white/15 bg-[#0D0B12] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-500"
                  />
                  <div className="font-mono text-xs uppercase tracking-wider text-zinc-400 tabular-nums">
                    <span className="text-white">{advancementCounts.completed}</span> Completed ·{' '}
                    <span>{advancementCounts.inProgress}</span> In Progress
                  </div>
                </div>

                {filteredAdvancements.length === 0 ? (
                  <div className="border border-white/10 bg-[#0B0910] p-8 text-center font-mono text-xs uppercase text-zinc-500">
                    No matching advancements recorded
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {filteredAdvancements.map((adv) => (
                      <div
                        key={adv.id}
                        className="border border-white/10 bg-[#0B0910] p-4"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                          <span className="text-purple-400">{adv.category}</span>
                          {adv.source && (
                            <span className="text-zinc-500">{adv.source}</span>
                          )}
                        </div>
                        <h3 className="mt-1 font-tight text-sm font-bold text-white">
                          {adv.title}
                        </h3>
                        {adv.description && (
                          <p className="mt-1 text-xs text-zinc-400">{adv.description}</p>
                        )}
                        <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2 font-mono text-[10px] text-zinc-500 tabular-nums">
                          <span className={adv.completed ? 'text-emerald-400' : 'text-zinc-500'}>
                            {adv.completedAtIso
                              ? `Completed ${formatIsoDateShort(adv.completedAtIso)}`
                              : adv.completed
                                ? 'Completed'
                                : 'In Progress'}
                          </span>
                          {adv.criteriaTotal !== null && (
                            <span>
                              {adv.criteriaCompleted ?? 0}/{adv.criteriaTotal}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'records' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {profile.records.length === 0 ? (
                  <div className="col-span-full border border-white/10 bg-[#0B0910] p-8 text-center font-mono text-xs uppercase text-zinc-500">
                    No personal records recorded yet
                  </div>
                ) : (
                  profile.records.map((rec) => (
                    <div
                      key={rec.id}
                      className="border border-white/10 bg-[#0B0910] p-5 tabular-nums"
                    >
                      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-purple-400">
                        {rec.category}
                      </div>
                      <h3 className="mt-1 font-tight text-base font-bold text-white">
                        {rec.label}
                      </h3>
                      <div className="mt-2 font-mono text-2xl font-extrabold text-white">
                        {rec.valueFormatted}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-zinc-500">
                        Recorded: {formatIsoDateShort(rec.achievedAtIso)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'rivalries' && (
              <div className="border border-white/10 bg-[#0B0910] p-5">
                <h2 className="border-b border-white/10 pb-3 font-tight text-base font-bold uppercase tracking-wider text-white">
                  Head-to-Head Rivalries ({profile.rivalries.length})
                </h2>
                {profile.rivalries.length === 0 ? (
                  <p className="py-10 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
                    No head-to-head rivalries recorded yet
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-white/5 tabular-nums">
                    {profile.rivalries.map((r) => (
                      <div
                        key={r.opponentId}
                        className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-xs"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              navigateWithTransition(
                                r.opponentKind === 'team'
                                  ? `/teams/${encodeURIComponent(r.opponentId)}`
                                  : `/players/${encodeURIComponent(r.opponentId)}`,
                              )
                            }
                            className="font-semibold text-white hover:text-purple-300"
                          >
                            {r.opponentName}
                          </button>
                          <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                            {r.totalEncounters} encounters · Last{' '}
                            {formatIsoDateShort(r.lastEncounterIso)}
                            {r.damageDealt !== null &&
                              ` · Dmg ${formatNullableNumber(r.damageDealt, 1)} / ${formatNullableNumber(r.damageReceived, 1)}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-4 font-mono">
                          <div>
                            <span className="text-emerald-400">{r.victories}W</span>
                            {' - '}
                            <span className="text-rose-400">{r.defeats}L</span>
                          </div>
                          {r.ratingGained !== null && (
                            <span className="text-zinc-400">
                              +{formatNullableNumber(r.ratingGained)} / -
                              {formatNullableNumber(r.ratingLost)} ELO
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <EncounterDetailModal
        encounter={selectedEncounter}
        onClose={() => setSelectedEncounter(null)}
        onNavigatePlayer={(uuid) => {
          setSelectedEncounter(null);
          navigateWithTransition(`/players/${encodeURIComponent(uuid)}`);
        }}
      />
    </div>
  );
};
