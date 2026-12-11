import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, GitCompare, Search } from 'lucide-react';
import type {
  ApiMeta,
  GlobalSearchResults,
  PlayerComparisonBundle,
  RegisteredPlayerSummary,
  RegisteredTeamSummary,
  TeamComparisonBundle,
} from '../types/rivalzCore';
import type { CharacterPoseMode } from '../engine/minecraft/MinecraftSkinEngine';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { DualCompareStage3D } from '../components/minecraft/DualCompareStage3D';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import {
  formatIsoDateShort,
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';

interface StatBarMetric {
  label: string;
  leftVal: number | null;
  rightVal: number | null;
  leftFormatted: string;
  rightFormatted: string;
  unit?: string;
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
        const lPct = m.leftVal !== null ? Math.min(100, (Math.abs(lNum) / maxVal) * 100) : 0;
        const rPct = m.rightVal !== null ? Math.min(100, (Math.abs(rNum) / maxVal) * 100) : 0;
        const diff = bothAvailable ? lNum - rNum : null;
        const leaderLabel =
          diff === null
            ? 'Insufficient data'
            : diff === 0
              ? 'Even'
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
                <span className="w-20 shrink-0 text-right font-mono text-xs font-bold text-white">
                  {m.leftFormatted}
                </span>
                <div className="flex h-2.5 flex-1 justify-end bg-[#110F18]">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${lPct}%`,
                      backgroundColor: leftHex,
                      opacity: diff !== null && diff < 0 ? 0.45 : 0.92,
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
                      opacity: diff !== null && diff > 0 ? 0.45 : 0.92,
                    }}
                  />
                </div>
                <span className="w-20 shrink-0 font-mono text-xs font-bold text-white">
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

const EntitySelectorBox: React.FC<{
  mode: 'players' | 'teams';
  slotLabel: string;
  selectedLabel: string;
  defaultPlayers: RegisteredPlayerSummary[];
  defaultTeams: RegisteredTeamSummary[];
  onPickId: (id: string) => void;
}> = ({
  mode,
  slotLabel,
  selectedLabel,
  defaultPlayers,
  defaultTeams,
  onPickId,
}) => {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GlobalSearchResults | null>(null);

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      void rivalzApiClient.searchGlobal(trimmed, ctrl.signal).then((res) => {
        if (!ctrl.signal.aborted && res.ok && res.data) {
          setResults(res.data);
        }
      });
    }, 220);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  const choices = q.trim()
    ? mode === 'players'
      ? (results?.players ?? []).map((p) => ({
          id: p.uuid,
          name: p.username,
          meta:
            p.playerElo !== null
              ? `${p.playerElo} ELO`
              : p.activePlaytimeSeconds !== null
                ? formatPlaytimeSeconds(p.activePlaytimeSeconds)
                : 'Player',
        }))
      : (results?.teams ?? []).map((t) => ({
          id: t.id,
          name: t.tag ? `[${t.tag}] ${t.name}` : t.name,
          meta: t.teamElo !== null ? `${t.teamElo} ELO` : 'Team',
        }))
    : mode === 'players'
      ? defaultPlayers.slice(0, 6).map((p) => ({
          id: p.uuid,
          name: p.username,
          meta:
            p.rating !== null
              ? `${p.rating} ELO`
              : p.activePlaytimeSeconds !== null
                ? formatPlaytimeSeconds(p.activePlaytimeSeconds)
                : 'Registered',
        }))
      : defaultTeams.slice(0, 6).map((t) => ({
          id: t.id,
          name: t.tag ? `[${t.tag}] ${t.name}` : t.name,
          meta: t.teamElo !== null ? `${t.teamElo} ELO` : 'Team',
        }));

  return (
    <div className="border border-white/10 bg-[#050408] p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A855F7]">
        {slotLabel}
      </div>
      <div className="mt-1 font-display text-xl font-bold uppercase tracking-tight text-white">
        {selectedLabel || `Select ${mode === 'players' ? 'Player' : 'Team'}`}
      </div>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#726E7C]" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${mode === 'players' ? 'player IGN or UUID' : 'team name or tag'}...`}
          className="w-full border border-white/10 bg-[#0B0911] py-2 pr-3 pl-8 text-xs text-white placeholder-[#726E7C] outline-none focus:border-[#8429E8]"
        />
      </div>
      {choices.length > 0 && (
        <ul className="mt-2 max-h-40 divide-y divide-white/[0.06] overflow-y-auto border border-white/10 bg-[#030206]">
          {choices.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onPickId(c.id);
                  setQ('');
                  setResults(null);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-[#8429E8]/15"
              >
                <span className="font-semibold text-white">{c.name}</span>
                <span className="font-mono text-[#A4A0AC] tabular-nums">
                  {c.meta}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const ComparePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigateWithTransition } = useRouteTransition();

  const mode: 'players' | 'teams' =
    searchParams.get('mode') === 'teams' ? 'teams' : 'players';
  const leftId = searchParams.get('a') || '';
  const rightId = searchParams.get('b') || '';

  const [pose, setPose] = useState<CharacterPoseMode>('combat_pose');
  const [playerCmp, setPlayerCmp] = useState<PlayerComparisonBundle | null>(
    null,
  );
  const [teamCmp, setTeamCmp] = useState<TeamComparisonBundle | null>(null);
  const [defaultPlayers, setDefaultPlayers] = useState<
    RegisteredPlayerSummary[]
  >([]);
  const [defaultTeams, setDefaultTeams] = useState<RegisteredTeamSummary[]>([]);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'ready' | 'loading' | 'unavailable' | 'stale'
  >('ready');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    void Promise.allSettled([
      rivalzApiClient.getPlayersList('', 20, 0, ctrl.signal),
      rivalzApiClient.getTeamsList('', true, 20, 0, ctrl.signal),
    ]).then(([pRes, tRes]) => {
      if (ctrl.signal.aborted) return;
      if (pRes.status === 'fulfilled' && pRes.value.ok && pRes.value.data) {
        setDefaultPlayers(pRes.value.data.items);
      }
      if (tRes.status === 'fulfilled' && tRes.value.ok && tRes.value.data) {
        setDefaultTeams(tRes.value.data.items);
      }
    });
    return () => ctrl.abort();
  }, []);

  const runComparison = useCallback(
    async (signal?: AbortSignal) => {
      if (!leftId || !rightId) {
        setPlayerCmp(null);
        setTeamCmp(null);
        setStatus('ready');
        return;
      }
      setStatus('loading');
      if (mode === 'players') {
        const res = await rivalzApiClient.comparePlayers(
          leftId,
          rightId,
          signal,
        );
        if (signal?.aborted) return;
        setMeta(res.meta);
        if (res.ok && res.data) {
          setPlayerCmp(res.data);
          setTeamCmp(null);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);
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
    [mode, leftId, rightId],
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
    const nextA = patch.a !== undefined ? patch.a : patch.mode ? '' : leftId;
    const nextB = patch.b !== undefined ? patch.b : patch.mode ? '' : rightId;
    const params: Record<string, string> = { mode: nextMode };
    if (nextA) params.a = nextA;
    if (nextB) params.b = nextB;
    setSearchParams(params);
  };

  return (
    <div className="min-h-screen bg-[#000000] px-4 pt-24 pb-20 text-[#F4F2F7] sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <button
              type="button"
              onClick={() => navigateWithTransition('/leaderboards')}
              className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#8E8B98] transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dominion
            </button>
            <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#A855F7]">
              Rivalz Core · Verified Telemetry Matchup
            </div>
            <h1 className="mt-1 flex items-center gap-3 font-display text-4xl font-bold uppercase tracking-tight text-white sm:text-5xl">
              <GitCompare className="h-7 w-7 text-[#8429E8]" />
              Head-to-Head Compare
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex border border-white/15 bg-[#050408]">
              {(['standing_idle', 'walk', 'combat_pose'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPose(p)}
                  className={`px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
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
            </div>

            <div className="flex border border-white/15 bg-[#050408]">
              {(['players', 'teams'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateQuery({ mode: m })}
                  className={`px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
                    mode === m
                      ? 'bg-[#8429E8]/30 text-white'
                      : 'text-[#8E8B98] hover:text-white'
                  }`}
                >
                  {m === 'players' ? 'Player vs Player' : 'Team vs Team'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <EntitySelectorBox
            mode={mode}
            slotLabel="Contender A"
            selectedLabel={
              mode === 'players'
                ? playerCmp?.left.username ?? leftId
                : teamCmp?.left.name ?? leftId
            }
            defaultPlayers={defaultPlayers}
            defaultTeams={defaultTeams}
            onPickId={(id) => updateQuery({ a: id })}
          />
          <EntitySelectorBox
            mode={mode}
            slotLabel="Contender B"
            selectedLabel={
              mode === 'players'
                ? playerCmp?.right.username ?? rightId
                : teamCmp?.right.name ?? rightId
            }
            defaultPlayers={defaultPlayers}
            defaultTeams={defaultTeams}
            onPickId={(id) => updateQuery({ b: id })}
          />
        </div>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void runComparison()}
          onFixturesToggled={() => void runComparison()}
        />

        {(!leftId || !rightId) && (
          <div className="border border-white/10 bg-[#050408] p-12 text-center text-sm text-[#8E8B98]">
            Select two {mode === 'players' ? 'registered players' : 'teams'} above to inspect side-by-side 3D formations, verified stat deltas, and head-to-head encounter history.
          </div>
        )}

        {mode === 'players' && playerCmp && (
          <div className="space-y-6">
            <DualCompareStage3D
              mode="players"
              pose={pose}
              heightClassName="h-[340px] sm:h-[420px]"
              left={{
                id: playerCmp.left.uuid,
                label: playerCmp.left.username,
                skin: playerCmp.left.skin,
                accentHex: playerCmp.left.elo.division?.accentHex || '#A855F7',
              }}
              right={{
                id: playerCmp.right.uuid,
                label: playerCmp.right.username,
                skin: playerCmp.right.skin,
                accentHex: playerCmp.right.elo.division?.accentHex || '#F2BC45',
              }}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[playerCmp.left, playerCmp.right].map((p, idx) => (
                <div
                  key={p.uuid}
                  className="flex items-center justify-between gap-4 border border-white/10 bg-[#050408] p-5"
                  style={{
                    borderTop: `2px solid ${idx === 0 ? p.elo.division?.accentHex || '#A855F7' : p.elo.division?.accentHex || '#F2BC45'}`,
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <MinecraftHeadAvatar
                      skin={p.skin}
                      sizePx={48}
                      alt={p.username}
                    />
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-2xl font-bold uppercase tracking-tight text-white">
                        {p.username}
                      </h2>
                      <p className="font-mono text-xs text-[#C084FC] tabular-nums">
                        {p.competitiveEngineEnabled === false
                          ? 'Baseline Profile · ELO Inactive'
                          : `${p.elo.division?.name || 'Unranked'} · ${formatNullableNumber(p.elo.current)} ELO`}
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
                    className="inline-flex shrink-0 items-center gap-1.5 border border-white/15 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2E0E8] transition-colors hover:border-[#8429E8] hover:text-white"
                  >
                    Profile
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <ComparativeStatDeltaBars
              leftName={playerCmp.left.username}
              rightName={playerCmp.right.username}
              leftHex={playerCmp.left.elo.division?.accentHex || '#A855F7'}
              rightHex={playerCmp.right.elo.division?.accentHex || '#F2BC45'}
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
                  label: 'Active Playtime',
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
                  label: 'Blocks Mined (World Stats)',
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

            <div className="border border-white/10 bg-[#050408] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                  Head-to-Head Encounter Record
                </h3>
                {playerCmp.headToHead.lastEncounterIso && (
                  <span className="font-mono text-[10px] text-[#726E7C]">
                    Last Clash: {formatIsoDateShort(playerCmp.headToHead.lastEncounterIso)}
                  </span>
                )}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-4 text-center tabular-nums">
                <div>
                  <div className="text-xs text-[#8E8B98]">
                    {playerCmp.left.username} Wins
                  </div>
                  <div className="font-display text-3xl font-bold text-emerald-400">
                    {playerCmp.headToHead.leftVictories}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#8E8B98]">Total / Draws</div>
                  <div className="font-display text-3xl font-bold text-white">
                    {playerCmp.headToHead.totalEncounters} /{' '}
                    {playerCmp.headToHead.draws}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#8E8B98]">
                    {playerCmp.right.username} Wins
                  </div>
                  <div className="font-display text-3xl font-bold text-rose-400">
                    {playerCmp.headToHead.rightVictories}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-white/10 bg-[#050408]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-white/10 bg-[#0B0911] font-mono uppercase tracking-wider text-[#8E8B98]">
                  <tr>
                    <th className="px-4 py-3">Verified Metric</th>
                    <th className="px-4 py-3 text-right">
                      {playerCmp.left.username}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {playerCmp.right.username}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono">
                  {[
                    [
                      'Player ELO',
                      playerCmp.left.competitiveEngineEnabled === false &&
                      !playerCmp.left.accountInitialized
                        ? 'Inactive'
                        : formatNullableNumber(playerCmp.left.elo.current),
                      playerCmp.right.competitiveEngineEnabled === false &&
                      !playerCmp.right.accountInitialized
                        ? 'Inactive'
                        : formatNullableNumber(playerCmp.right.elo.current),
                    ],
                    [
                      'RankedSMPX Position',
                      playerCmp.left.ranked && playerCmp.left.ranked.position > 0
                        ? `#${playerCmp.left.ranked.position}`
                        : 'Unranked',
                      playerCmp.right.ranked &&
                      playerCmp.right.ranked.position > 0
                        ? `#${playerCmp.right.ranked.position}`
                        : 'Unranked',
                    ],
                    [
                      'Items Used',
                      formatNullableNumber(
                        playerCmp.left.vanillaHighlights?.itemsUsedTotal,
                      ),
                      formatNullableNumber(
                        playerCmp.right.vanillaHighlights?.itemsUsedTotal,
                      ),
                    ],
                    [
                      'Advancements Completed',
                      String(
                        playerCmp.left.advancements.filter((a) => a.completed)
                          .length,
                      ),
                      String(
                        playerCmp.right.advancements.filter((a) => a.completed)
                          .length,
                      ),
                    ],
                    [
                      'Active Playtime',
                      formatPlaytimeSeconds(
                        playerCmp.left.activity.activePlaytimeSeconds,
                      ),
                      formatPlaytimeSeconds(
                        playerCmp.right.activity.activePlaytimeSeconds,
                      ),
                    ],
                  ].map(([label, aVal, bVal]) => (
                    <tr key={label}>
                      <td className="px-4 py-3 font-sans text-[#D4D0DE]">
                        {label}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">
                        {aVal}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">
                        {bVal}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {mode === 'teams' && teamCmp && (
          <div className="space-y-6">
            <DualCompareStage3D
              mode="teams"
              pose={pose}
              heightClassName="h-[360px] sm:h-[440px]"
              left={{
                id: teamCmp.left.id,
                name: teamCmp.left.name,
                leaderUuid: teamCmp.left.leader.uuid,
                roster: teamCmp.left.roster,
                accentHex: teamCmp.left.division?.accentHex || '#A855F7',
              }}
              right={{
                id: teamCmp.right.id,
                name: teamCmp.right.name,
                leaderUuid: teamCmp.right.leader.uuid,
                roster: teamCmp.right.roster,
                accentHex: teamCmp.right.division?.accentHex || '#F2BC45',
              }}
              onSelectMember={(uuid) =>
                navigateWithTransition(`/players/${encodeURIComponent(uuid)}`)
              }
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[teamCmp.left, teamCmp.right].map((t, idx) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 border border-white/10 bg-[#050408] p-5"
                  style={{
                    borderTop: `2px solid ${idx === 0 ? t.division?.accentHex || '#A855F7' : t.division?.accentHex || '#F2BC45'}`,
                  }}
                >
                  <div className="flex items-center gap-4">
                    <MinecraftBannerView
                      banner={t.banner}
                      alt={`${t.name} banner`}
                      widthPx={34}
                      heightPx={68}
                    />
                    <div>
                      <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-white">
                        {t.tag ? `[${t.tag}] ` : ''}
                        {t.name}
                      </h2>
                      <p className="font-mono text-xs text-[#C084FC] tabular-nums">
                        {formatNullableNumber(t.teamElo)} Team ELO ·{' '}
                        {t.roster.length} members
                      </p>
                      <p className="font-mono text-[11px] text-[#726E7C]">
                        Created {formatIsoDateShort(t.createdAtIso)}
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
                    className="inline-flex shrink-0 items-center gap-1.5 border border-white/15 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2E0E8] transition-colors hover:border-[#8429E8] hover:text-white"
                  >
                    Team Page
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <ComparativeStatDeltaBars
              leftName={teamCmp.left.name}
              rightName={teamCmp.right.name}
              leftHex={teamCmp.left.division?.accentHex || '#A855F7'}
              rightHex={teamCmp.right.division?.accentHex || '#F2BC45'}
              metrics={[
                {
                  label: 'Team ELO',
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

            <div className="overflow-x-auto border border-white/10 bg-[#050408]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-white/10 bg-[#0B0911] font-mono uppercase tracking-wider text-[#8E8B98]">
                  <tr>
                    <th className="px-4 py-3">Verified Metric</th>
                    <th className="px-4 py-3 text-right">
                      {teamCmp.left.name}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {teamCmp.right.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono">
                  {[
                    [
                      'Team ELO',
                      formatNullableNumber(teamCmp.left.teamElo),
                      formatNullableNumber(teamCmp.right.teamElo),
                    ],
                    [
                      'Peak Team ELO',
                      formatNullableNumber(teamCmp.left.highestTeamElo),
                      formatNullableNumber(teamCmp.right.highestTeamElo),
                    ],
                    [
                      'Roster Count',
                      String(teamCmp.left.roster.length),
                      String(teamCmp.right.roster.length),
                    ],
                    [
                      'Lifetime K / D',
                      formatNullableNumber(teamCmp.left.combat.lifetimeKd, 2),
                      formatNullableNumber(teamCmp.right.combat.lifetimeKd, 2),
                    ],
                    [
                      'Combined Active Time',
                      formatPlaytimeSeconds(
                        teamCmp.left.activity.combinedActiveSeconds,
                      ),
                      formatPlaytimeSeconds(
                        teamCmp.right.activity.combinedActiveSeconds,
                      ),
                    ],
                  ].map(([label, aVal, bVal]) => (
                    <tr key={label}>
                      <td className="px-4 py-3 font-sans text-[#D4D0DE]">
                        {label}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">
                        {aVal}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">
                        {bVal}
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
  );
};
