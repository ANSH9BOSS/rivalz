import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  Camera,
  Check,
  GitCompare,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  ApiMeta,
  CombatEncounterSummary,
  LeaderboardTeamEntry,
  TeamMemberProfileRef,
  TeamProfileFull,
} from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { rivalzWsClient } from '../services/rivalzWsClient';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { PlayerCharacter3DCanvas } from '../components/minecraft/PlayerCharacter3DCanvas';
import {
  DominionStage3D,
  type DominionEntry,
  type DominionStageHandle,
  type StageCameraPreset,
  type StageLightingPreset,
} from '../components/leaderboards/DominionStage3D';
import { resolveLeaderMember } from '../engine/minecraft/teamFormationLayout';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import {
  ComparativeBarChart,
  EloProgressionChart,
} from '../components/charts/RivalzCharts';
import { EncounterDetailModal } from '../components/profiles/EncounterDetailModal';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import {
  formatIsoDateShort,
  formatIsoDateTime,
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';
import { setRouteSeo } from '../utils/seo';

export const TeamProfilePage: React.FC = () => {
  const { teamId = '' } = useParams();
  const { navigateWithTransition } = useRouteTransition();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();

  const [team, setTeam] = useState<TeamProfileFull | null>(null);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'not_found' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [stageViewMode, setStageViewMode] = useState<'formation' | 'roster'>(
    () =>
      preservedStateRef.current.teamRosterViewMode === 'roster'
        ? 'roster'
        : 'formation',
  );
  const [focusedMemberUuid, setFocusedMemberUuid] = useState<string | null>(null);
  const [previewMember, setPreviewMember] = useState<TeamMemberProfileRef | null>(null);
  const [selectedEncounter, setSelectedEncounter] =
    useState<CombatEncounterSummary | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<StageCameraPreset>('hero');
  const [lightingPreset, setLightingPreset] = useState<StageLightingPreset>('category');
  const [zoomFactor, setZoomFactor] = useState(1);
  const [outerLayersVisible, setOuterLayersVisible] = useState(true);
  const [resetYawSignal, setResetYawSignal] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);

  const stageRef = useRef<DominionStageHandle>(null);

  const loadTeam = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      if (!teamId) return;
      setStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
      const res = await rivalzApiClient.getTeamProfile(teamId, signal, bypassCache);
      if (signal?.aborted) return;
      setMeta(res.meta);
      if (res.ok && res.data) {
        const baseTeam = res.data;
        setTeam(baseTeam);
        setPreviewMember(
          baseTeam.roster.find((m) => m.uuid === baseTeam.leader.uuid) ??
            baseTeam.roster[0] ??
            null,
        );
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);

        // Enrich all team member skins & capes for full 3D formation fidelity
        const enrichedRoster = await rivalzApiClient.enrichTeamShowcaseMembers(
          baseTeam.roster,
          signal,
        );
        if (signal?.aborted) return;
        const resolvedLeader = resolveLeaderMember(
          enrichedRoster,
          baseTeam.leader.uuid,
        );
        setTeam((curr) =>
          curr && curr.id === baseTeam.id
            ? {
                ...curr,
                leader: resolvedLeader
                  ? {
                      uuid: resolvedLeader.uuid,
                      username: resolvedLeader.username,
                      skin: resolvedLeader.skin,
                    }
                  : curr.leader,
                roster: enrichedRoster,
              }
            : curr,
        );
      } else {
        setTeam(null);
        setStatus(res.status === 'not_found' ? 'not_found' : 'unavailable');
        setErrorMsg(res.errorMessage);
      }
    },
    [teamId],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadTeam(false, ctrl.signal);
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadTeam(true, ctrl.signal);
      }
    }, 30_000);
    return () => {
      ctrl.abort();
      window.clearInterval(id);
    };
  }, [loadTeam]);

  useEffect(() => {
    if (!team) return;
    setRouteSeo({
      title: `${team.tag ? `[${team.tag}] ` : ''}${team.name} — Rivalz SMP Team Profile`,
      description: `Independent Team ELO, full 3D team formation, roster contributions, rivalries, and records for ${team.name}.`,
      canonicalPath: `/teams/${encodeURIComponent(team.id)}`,
    });
  }, [team]);

  useEffect(() => {
    if (!team) return;
    const unsub = rivalzWsClient.subscribeEvents((ev) => {
      if (
        (ev.type === 'team_elo_update' && ev.payload.teamId === team.id) ||
        (ev.type === 'team_membership' && ev.payload.teamId === team.id) ||
        ev.type === 'encounter_recorded' ||
        ev.type === 'revision_gap'
      ) {
        rivalzApiClient.invalidateCache('team-full:');
        rivalzApiClient.invalidateCache('team:members:');
        rivalzApiClient.invalidateCache('lb:');
        void loadTeam(true);
      }
    });
    return () => unsub();
  }, [team, teamId, loadTeam]);

  const accentHex = team?.division?.accentHex || '#8429E8';

  const teamDominionEntry = useMemo<DominionEntry | null>(() => {
    if (!team) return null;
    const entry: LeaderboardTeamEntry = {
      position: 1,
      teamId: team.id,
      name: team.name,
      tag: team.tag,
      colorHex: team.colorHex ?? null,
      banner: team.banner,
      teamElo: team.teamElo ?? 0,
      peakRating: team.highestTeamElo,
      ratedWins: team.combat.ratedVictories,
      ratedLosses: team.combat.ratedDefeats,
      matchesPlayed: team.recentPerformanceSummary?.matchesPlayed ?? null,
      division: team.division,
      leader: team.leader,
      memberCount: team.roster.length,
      onlineCount: team.onlineMemberCount ?? null,
      membersPreview: [],
      kills: team.combat.lifetimeKills,
      deaths: team.combat.lifetimeDeaths,
      kdRatio: team.combat.lifetimeKd,
    };
    return { kind: 'team', key: team.id, rank: 1, entry };
  }, [team]);

  const focusedMember = useMemo(() => {
    if (!team || !focusedMemberUuid) return null;
    return team.roster.find((m) => m.uuid === focusedMemberUuid) ?? null;
  }, [team, focusedMemberUuid]);

  const contributions = useMemo(() => {
    if (!team) return [];
    return [...team.roster]
      .sort((a, b) => (b.contributionKills ?? 0) - (a.contributionKills ?? 0))
      .slice(0, 8)
      .map((m) => ({
        id: m.uuid,
        label: `${m.username} (${m.role})`,
        value: m.contributionKills ?? 0,
        formattedValue: `${formatNullableNumber(m.contributionKills)} kills`,
        subLabel: `Active: ${formatPlaytimeSeconds(m.contributionActiveSeconds)} · ELO Δ: ${
          m.contributionEloDelta !== null
            ? `${m.contributionEloDelta >= 0 ? '+' : ''}${m.contributionEloDelta}`
            : '—'
        }`,
      }));
  }, [team]);

  const dailyActivityMax = useMemo(() => {
    if (!team || team.activity.dailySeconds.length === 0) return 3600;
    return Math.max(3600, ...team.activity.dailySeconds.map((d) => d.activeSeconds));
  }, [team]);

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleSwitchMode = (next: 'formation' | 'roster') => {
    setStageViewMode(next);
    updatePreservedState({
      teamRosterViewMode: next === 'formation' ? '3d' : 'roster',
    });
  };

  const handleCaptureFormation = () => {
    if (!team || !stageRef.current) return;
    const slug = team.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
    if (stageRef.current.captureScreenshot(`rivalz-team-${slug}.png`)) {
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    }
  };

  const handleCompareTeam = () => {
    if (!team) return;
    const prev = preservedStateRef.current;
    if (
      prev.compareMode === 'teams' &&
      prev.compareLeftId &&
      prev.compareLeftId.toLowerCase() !== team.id.toLowerCase()
    ) {
      const left = prev.compareLeftId;
      updatePreservedState({ compareRightId: team.id });
      navigateWithTransition(
        `/compare?mode=teams&a=${encodeURIComponent(left)}&b=${encodeURIComponent(team.id)}`,
      );
    } else {
      updatePreservedState({
        compareMode: 'teams',
        compareLeftId: team.id,
        compareRightId: '',
      });
      navigateWithTransition(
        `/compare?mode=teams&a=${encodeURIComponent(team.id)}`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#07060A] px-4 pt-24 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() =>
                navigateWithTransition('/leaderboards?category=team_elo')
              }
              className="inline-flex min-h-[44px] items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 transition hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dominion
            </button>
            <button
              type="button"
              onClick={() => navigateWithTransition('/teams')}
              className="inline-flex min-h-[44px] items-center font-mono text-xs uppercase tracking-[0.16em] text-zinc-500 transition hover:text-white"
            >
              All Teams
            </button>
          </div>

          {team && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex border border-white/15 bg-[#0A090F]">
                {(
                  [
                    { id: 'formation', label: '3D Formation' },
                    { id: 'roster', label: 'Spotlight View' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleSwitchMode(mode.id)}
                    className={`min-h-[44px] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                      stageViewMode === mode.id
                        ? 'bg-[#8429E8]/25 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCompareTeam}
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#110F18] px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-purple-500/60"
              >
                <GitCompare className="h-3.5 w-3.5 text-purple-400" />
                Compare Team
              </button>
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#110F18] px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-purple-500/60"
              >
                {copiedUrl ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-purple-300" />
                    Share Team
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
          onRetry={() => void loadTeam(true)}
          onFixturesToggled={() => void loadTeam(true)}
        />

        {team && (
          <>
            {/* Interactive 3D Dominion Formation Stage OR Spotlight View + Identity Header */}
            <section
              aria-label="Team Overview"
              className="border-t border-b border-white/[0.08] bg-[#07060A] py-7 space-y-6"
              style={{ borderTop: `1.5px solid ${accentHex}` }}
            >
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                <div className="flex items-start gap-5">
                  <MinecraftBannerView
                    banner={team.banner}
                    alt={`${team.name} banner`}
                    widthPx={52}
                    heightPx={104}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-[0.18em]">
                      <span style={{ color: accentHex }}>
                        {team.division?.name || 'Active Team'}
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1 text-zinc-400">
                        <Users className="h-3.5 w-3.5" />
                        {team.roster.length} Total ·{' '}
                        <span
                          className={
                            (team.onlineMemberCount ?? 0) > 0
                              ? 'text-emerald-400'
                              : 'text-zinc-400'
                          }
                        >
                          {team.onlineMemberCount ?? 0} Online
                        </span>
                      </span>
                      {team.archived && (
                        <span className="flex items-center gap-1 text-amber-300">
                          <Archive className="h-3.5 w-3.5" />
                          Archived Team
                        </span>
                      )}
                    </div>
                    <h1 className="mt-2 font-minecraft text-4xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
                      {team.tag ? `[${team.tag}] ` : ''}
                      {team.name}
                    </h1>
                    <p className="mt-1.5 text-sm text-zinc-400">
                      Owner:{' '}
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/players/${encodeURIComponent(team.leader.uuid)}`,
                          )
                        }
                        className="font-semibold text-white hover:text-purple-300"
                      >
                        {team.leader.username}
                      </button>
                      {' · '}Created {formatIsoDateShort(team.createdAtIso)}
                    </p>
                  </div>
                </div>

                {/* Primary Team Stats */}
                <dl className="grid grid-cols-2 divide-y divide-white/[0.08] border border-white/[0.08] bg-[#060509] sm:grid-cols-4 sm:divide-y-0 sm:divide-x tabular-nums">
                  <div className="px-4 py-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Team ELO
                    </dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-white">
                      {formatNullableNumber(team.teamElo)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[10px] text-zinc-500">
                      Peak {formatNullableNumber(team.highestTeamElo)}
                    </dd>
                  </div>

                  <div className="px-4 py-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Lifetime Combat
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-white">
                      {formatNullableNumber(team.combat.lifetimeKills)} /{' '}
                      {formatNullableNumber(team.combat.lifetimeDeaths)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[10px] text-zinc-400">
                      K/D: {formatNullableNumber(team.combat.lifetimeKd, 2)}
                    </dd>
                  </div>

                  <div className="px-4 py-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Roster Combat
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-zinc-200">
                      {formatNullableNumber(team.combat.currentRosterKills)} /{' '}
                      {formatNullableNumber(team.combat.currentRosterDeaths)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[10px] text-zinc-500">
                      Active Roster
                    </dd>
                  </div>

                  <div className="px-4 py-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Combined Time
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-white">
                      {formatPlaytimeSeconds(team.activity.combinedActiveSeconds)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[10px] text-zinc-400">
                      Rated W/L: {formatNullableNumber(team.combat.ratedVictories)}-
                      {formatNullableNumber(team.combat.ratedDefeats)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 3D Interactive Stage */}
              {stageViewMode === 'formation' && teamDominionEntry ? (
                <div className="relative border border-white/[0.1] bg-[#040308]">
                  <div className="h-[420px] w-full sm:h-[480px]">
                    <DominionStage3D
                      ref={stageRef}
                      category="team_elo"
                      activeEntry={teamDominionEntry}
                      teamRosterMembers={team.roster}
                      direction={1}
                      inspecting={Boolean(focusedMemberUuid)}
                      focusedMemberUuid={focusedMemberUuid}
                      resetYawSignal={resetYawSignal}
                      cameraPreset={cameraPreset}
                      lightingPreset={lightingPreset}
                      zoomFactor={zoomFactor}
                      outerLayersVisible={outerLayersVisible}
                      centeredFraming
                      allowWheelZoom
                      onZoomChange={setZoomFactor}
                      onSelectTeamMember={(uuid) => setFocusedMemberUuid(uuid)}
                      onToggleInspect={() => {
                        if (focusedMemberUuid) setFocusedMemberUuid(null);
                      }}
                      onRotatedChange={() => {}}
                      fallback={
                        <div className="flex h-full items-center justify-center font-mono text-xs text-zinc-500">
                          3D Formation Unavailable — inspect full roster below
                        </div>
                      }
                    />
                  </div>

                  {/* Focused Member Quick Callout Bar */}
                  {focusedMember && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.1] bg-[#07060C] px-4 py-3 text-xs">
                      <div className="flex items-center gap-3">
                        <MinecraftHeadAvatar skin={focusedMember.skin} size={28} />
                        <div>
                          <div className="font-semibold text-white">
                            {focusedMember.username}{' '}
                            <span className="ml-1 font-mono text-[10px] uppercase text-[#A855F7]">
                              {focusedMember.role}
                            </span>
                          </div>
                          <div className="font-mono text-[10px] text-zinc-400 tabular-nums">
                            {formatNullableNumber(focusedMember.playerElo)} ELO ·{' '}
                            {formatNullableNumber(focusedMember.contributionKills)}K /{' '}
                            {formatNullableNumber(focusedMember.contributionDeaths)}D ·{' '}
                            {formatPlaytimeSeconds(focusedMember.contributionActiveSeconds)}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFocusedMemberUuid(null)}
                          className="min-h-[44px] px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400 hover:text-white"
                        >
                          Full Formation
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigateWithTransition(
                              `/players/${encodeURIComponent(focusedMember.uuid)}`,
                            )
                          }
                          className="inline-flex min-h-[44px] items-center gap-1 border border-purple-500/45 bg-purple-950/35 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white hover:bg-purple-800/40"
                        >
                          Open Profile
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Formation Camera / Lighting / Zoom Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#06050A] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98]">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="min-w-0">
                        Formation: Owner Front → Command Behind → {team.roster.length} Total
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {(
                          [
                            ['hero', 'Hero'],
                            ['closeup', 'Close'],
                            ['back', 'Back'],
                            ['overview', 'Wide'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setCameraPreset(id)}
                            className={`min-h-[36px] px-2 py-1 ${
                              cameraPreset === id
                                ? 'bg-white/[0.12] text-white'
                                : 'hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {(
                          [
                            ['category', 'Auto'],
                            ['noir', 'Noir'],
                            ['monarch', 'Gold'],
                            ['cryo', 'Cryo'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setLightingPreset(id)}
                            className={`min-h-[36px] px-2 py-1 ${
                              lightingPreset === id
                                ? 'bg-white/[0.12] text-white'
                                : 'hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomFactor((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))
                        }
                        aria-label="Zoom out"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center hover:text-white"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span>{Math.round(zoomFactor * 100)}%</span>
                      <button
                        type="button"
                        onClick={() =>
                          setZoomFactor((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))
                        }
                        aria-label="Zoom in"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center hover:text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setOuterLayersVisible((v) => !v)}
                        title="Toggle outer skin layer"
                        aria-label="Toggle outer skin layer"
                        className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center ${
                          outerLayersVisible ? 'text-white' : 'text-zinc-600 line-through'
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleCaptureFormation}
                        title="Save formation PNG"
                        aria-label="Save formation PNG"
                        className="inline-flex min-h-[36px] items-center gap-1 px-2 hover:text-white"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {savedNotice && <span className="text-emerald-400">Saved</span>}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetYawSignal((n) => n + 1);
                          setFocusedMemberUuid(null);
                          setCameraPreset('hero');
                          setZoomFactor(1);
                          stageRef.current?.resetCamera();
                        }}
                        title="Reset camera"
                        aria-label="Reset camera"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                previewMember && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="space-y-3 lg:col-span-4">
                      <PlayerCharacter3DCanvas
                        skin={previewMember.skin}
                        pose="standing_idle"
                        accentHex={accentHex}
                      />
                      <div className="flex items-center justify-between border border-white/10 bg-[#100E17] px-3.5 py-2 text-xs">
                        <div>
                          <div className="font-semibold text-white">
                            {previewMember.username}
                          </div>
                          <div className="font-mono text-[10px] uppercase text-zinc-400">
                            {previewMember.role}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigateWithTransition(
                              `/players/${encodeURIComponent(previewMember.uuid)}`,
                            )
                          }
                          className="inline-flex items-center gap-1 border border-purple-500/40 px-2.5 py-1 font-mono text-[10px] uppercase text-purple-200 hover:bg-purple-900/30"
                        >
                          Profile
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="lg:col-span-8">
                      <ComparativeBarChart
                        title="Top Member Combat Contributions"
                        items={contributions}
                        accentHex={accentHex}
                      />
                    </div>
                  </div>
                )
              )}
            </section>

            {/* Full Roster Table (Unlimited size incl. offline) + Contributions Chart */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/10 bg-[#09080E] lg:col-span-7">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                  <span className="font-tight text-sm font-bold uppercase tracking-wider text-white">
                    Complete Team Roster ({team.roster.length} Members)
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                    Click member to inspect in 3D or open profile
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
                      <tr>
                        <th className="px-4 py-3">Member</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3 text-right">Player ELO</th>
                        <th className="px-4 py-3 text-right">K / D</th>
                        <th className="px-4 py-3 text-right">Focus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 tabular-nums">
                      {team.roster.map((m) => {
                        const isSelected =
                          stageViewMode === 'formation'
                            ? focusedMemberUuid === m.uuid
                            : previewMember?.uuid === m.uuid;
                        return (
                          <tr
                            key={m.uuid}
                            className={`transition-colors hover:bg-white/[0.03] ${
                              isSelected ? 'bg-white/[0.04]' : ''
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <MinecraftHeadAvatar skin={m.skin} size={20} />
                                <span
                                  className={`h-1.5 w-1.5 ${
                                    m.online ? 'bg-emerald-400' : 'bg-zinc-600'
                                  }`}
                                  title={m.online ? 'Online' : 'Offline'}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateWithTransition(
                                      `/players/${encodeURIComponent(m.uuid)}`,
                                    )
                                  }
                                  className="font-semibold text-white hover:text-purple-300"
                                >
                                  {m.username}
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono uppercase text-zinc-400">
                              {m.role}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-white">
                              {formatNullableNumber(m.playerElo)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-zinc-300">
                              {formatNullableNumber(m.contributionKills)} /{' '}
                              {formatNullableNumber(m.contributionDeaths)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  if (stageViewMode === 'formation') {
                                    setFocusedMemberUuid((prev) =>
                                      prev === m.uuid ? null : m.uuid,
                                    );
                                  } else {
                                    setPreviewMember(m);
                                  }
                                }}
                                className={`border px-2.5 py-1 font-mono text-[10px] uppercase ${
                                  isSelected
                                    ? 'border-purple-500 bg-purple-950/40 text-white'
                                    : 'border-white/15 text-zinc-400 hover:text-white'
                                }`}
                              >
                                {isSelected ? 'Focused' : 'Stage 3D'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-6 lg:col-span-5">
                <ComparativeBarChart
                  title="Top Member Combat Contributions"
                  items={contributions}
                  accentHex={accentHex}
                />

                {/* Team Daily Active Playtime Chart */}
                <div className="border border-white/10 bg-[#0B0910] p-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <h3 className="font-tight text-sm font-bold uppercase tracking-wider text-white">
                        Daily Combined Active Activity
                      </h3>
                      <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                        Verified active seconds per day (excludes AFK)
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#60A5FA] tabular-nums">
                      {team.activity.dailySeconds.length} Days
                    </span>
                  </div>
                  {team.activity.dailySeconds.length === 0 ? (
                    <p className="py-8 text-center font-mono text-xs uppercase tracking-wider text-zinc-500">
                      No daily activity breakdown recorded
                    </p>
                  ) : (
                    <div className="mt-4 flex h-32 items-end gap-1.5 tabular-nums">
                      {team.activity.dailySeconds.slice(-14).map((d) => {
                        const pct = Math.max(
                          6,
                          Math.round((d.activeSeconds / dailyActivityMax) * 100),
                        );
                        return (
                          <div
                            key={d.dateIso}
                            title={`${formatIsoDateShort(d.dateIso)}: ${formatPlaytimeSeconds(d.activeSeconds)}`}
                            className="group flex flex-1 flex-col items-center gap-1.5"
                          >
                            <div className="flex h-24 w-full items-end bg-white/[0.03]">
                              <div
                                className="w-full transition-opacity group-hover:opacity-100 opacity-80"
                                style={{
                                  height: `${pct}%`,
                                  backgroundColor: '#60A5FA',
                                }}
                              />
                            </div>
                            <span className="font-mono text-[9px] text-zinc-500">
                              {d.dateIso.slice(5)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <EloProgressionChart
              points={team.eloHistory}
              accentHex={accentHex}
              label="Independent Team ELO History"
            />

            {/* Team Rivalries & Team Competitive Records */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="border border-white/10 bg-[#0B0910] p-5">
                <h2 className="flex items-center gap-2 border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                  <Shield className="h-4 w-4 text-[#A855F7]" />
                  Team Rivalries ({team.rivalries.length})
                </h2>
                {team.rivalries.length === 0 ? (
                  <p className="py-6 text-xs text-zinc-500">
                    No verified head-to-head team rivalries recorded yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-white/5 text-xs tabular-nums">
                    {team.rivalries.map((r) => (
                      <div
                        key={r.opponentId}
                        className="flex items-center justify-between py-2.5"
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
                        <div className="font-mono">
                          <span className="text-emerald-400">{r.victories}W</span>
                          {' - '}
                          <span className="text-rose-400">{r.defeats}L</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-white/10 bg-[#0B0910] p-5">
                <h2 className="flex items-center gap-2 border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                  <Trophy className="h-4 w-4 text-[#F2BC45]" />
                  Verified Team Records ({team.records.length})
                </h2>
                {team.records.length === 0 ? (
                  <p className="py-6 text-xs text-zinc-500">
                    No competitive team records archived yet.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 tabular-nums">
                    {team.records.map((rec) => (
                      <div
                        key={rec.id}
                        className="border border-white/10 bg-[#07060B] p-3.5"
                      >
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#F2BC45]">
                          {rec.category}
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-white">
                          {rec.label}
                        </div>
                        <div className="mt-1 font-mono text-lg font-bold text-white">
                          {rec.valueFormatted}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                          {formatIsoDateShort(rec.achievedAtIso)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Membership Audit History */}
              <div className="border border-white/10 bg-[#0B0910] p-5">
                <h2 className="border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                  Membership Timeline
                </h2>
                {team.membershipHistory.length === 0 ? (
                  <p className="py-6 text-xs text-zinc-500">
                    No membership changes recorded.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-white/5 text-xs tabular-nums">
                    {team.membershipHistory.map((ev, i) => (
                      <li key={i} className="flex items-center justify-between py-2.5">
                        <div>
                          <span className="font-semibold text-white">{ev.username}</span>{' '}
                          <span className="font-mono uppercase text-purple-300">
                            {ev.action}
                          </span>
                          {ev.role && (
                            <span className="ml-1.5 text-zinc-400">({ev.role})</span>
                          )}
                        </div>
                        <span className="font-mono text-zinc-500">
                          {formatIsoDateTime(ev.occurredAtIso)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Recent Team Encounters */}
              <div className="border border-white/10 bg-[#0B0910] p-5">
                <h2 className="border-b border-white/10 pb-3 font-tight text-sm font-bold uppercase tracking-wider text-white">
                  Recent Team Encounters
                </h2>
                {team.recentEncounters.length === 0 ? (
                  <p className="py-6 text-xs text-zinc-500">
                    No recent team encounters recorded.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-white/5 text-xs tabular-nums">
                    {team.recentEncounters.map((enc) => (
                      <button
                        key={enc.id}
                        type="button"
                        onClick={() => setSelectedEncounter(enc)}
                        className="flex w-full items-center justify-between py-2.5 text-left hover:bg-white/[0.03]"
                      >
                        <div>
                          <span
                            className={`mr-2 font-mono font-bold uppercase ${
                              enc.outcome === 'victory'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {enc.outcome}
                          </span>
                          <span className="font-semibold text-white">
                            vs {enc.opponentUsername || `${enc.participantCount} Participants`}
                          </span>
                        </div>
                        <span className="font-mono text-zinc-400">
                          {enc.teamEloDelta !== null
                            ? `${enc.teamEloDelta >= 0 ? '+' : ''}${enc.teamEloDelta} Team ELO`
                            : formatIsoDateShort(enc.occurredAtIso)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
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
