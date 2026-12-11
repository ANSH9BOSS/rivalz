import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { GitCompare, ArrowLeft, Search } from 'lucide-react';
import type {
  ApiMeta,
  GlobalSearchResults,
  PlayerComparisonBundle,
  RegisteredPlayerSummary,
  RegisteredTeamSummary,
  TeamComparisonBundle,
} from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { PlayerCharacter3DCanvas } from '../components/minecraft/PlayerCharacter3DCanvas';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import {
  formatIsoDateShort,
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../utils/security';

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
    <div className="border border-white/15 bg-[#0A090F] p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-purple-400">
        {slotLabel}
      </div>
      <div className="mt-1 font-tight text-lg font-bold text-white">
        {selectedLabel || `Select ${mode === 'players' ? 'Player' : 'Team'}`}
      </div>
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${mode === 'players' ? 'player IGN or UUID' : 'team name or tag'}...`}
          className="w-full border border-white/10 bg-[#120F1A] py-2 pr-3 pl-8 text-xs text-white placeholder-zinc-500 outline-none focus:border-purple-500"
        />
      </div>
      {choices.length > 0 && (
        <ul className="mt-2 max-h-40 divide-y divide-white/5 overflow-y-auto border border-white/10 bg-[#06050A]">
          {choices.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  onPickId(c.id);
                  setQ('');
                  setResults(null);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-purple-950/35"
              >
                <span className="font-semibold text-white">{c.name}</span>
                <span className="font-mono text-zinc-400">{c.meta}</span>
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
          setTeamCmp(res.data);
          setPlayerCmp(null);
          setStatus(res.status === 'stale' ? 'stale' : 'ready');
          setErrorMsg(res.errorMessage);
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
    <div className="min-h-screen bg-[#000000] px-4 pt-24 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <button
              type="button"
              onClick={() => navigateWithTransition('/leaderboards')}
              className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dominion
            </button>
            <h1 className="flex items-center gap-3 font-tight text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              <GitCompare className="h-7 w-7 text-purple-400" />
              HEAD-TO-HEAD COMPARISON
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Verified comparative metrics and head-to-head encounter outcomes.
            </p>
          </div>

          <div className="flex border border-white/15 bg-[#0A090F]">
            {(['players', 'teams'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => updateQuery({ mode: m })}
                className={`px-4 py-2 font-mono text-xs uppercase tracking-wider transition ${
                  mode === m
                    ? 'bg-purple-700/40 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m === 'players' ? 'Player vs Player' : 'Team vs Team'}
              </button>
            ))}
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
          <div className="border border-white/10 bg-[#0A090F] p-10 text-center text-sm text-zinc-400">
            Select two {mode === 'players' ? 'registered players' : 'teams'} above to inspect side-by-side telemetry and head-to-head encounter history.
          </div>
        )}

        {mode === 'players' && playerCmp && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {[playerCmp.left, playerCmp.right].map((p) => (
                <div
                  key={p.uuid}
                  className="border border-white/15 bg-[#09080E] p-5"
                >
                  <PlayerCharacter3DCanvas
                    skin={p.skin}
                    pose="combat_pose"
                    accentHex={p.elo.division?.accentHex || '#8429E8'}
                    heightClassName="h-[260px]"
                  />
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      <h2 className="font-tight text-2xl font-bold text-white">
                        {p.username}
                      </h2>
                      <p className="font-mono text-xs text-purple-300">
                        {p.competitiveEngineEnabled === false
                          ? 'Baseline Profile · ELO Inactive'
                          : `${p.elo.division?.name || 'Unranked'} · ${formatNullableNumber(p.elo.current)} ELO`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigateWithTransition(
                          `/players/${encodeURIComponent(p.uuid)}`,
                        )
                      }
                      className="border border-white/15 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-200 hover:border-purple-400"
                    >
                      Profile
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border border-white/15 bg-[#0A090F] p-5">
              <h3 className="font-mono text-xs uppercase tracking-[0.18em] text-purple-400">
                Head-to-Head Encounter Record
              </h3>
              <div className="mt-3 grid grid-cols-3 gap-4 text-center tabular-nums">
                <div>
                  <div className="text-xs text-zinc-400">
                    {playerCmp.left.username} Wins
                  </div>
                  <div className="font-mono text-2xl font-bold text-emerald-400">
                    {playerCmp.headToHead.leftVictories}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Total / Draws</div>
                  <div className="font-mono text-2xl font-bold text-white">
                    {playerCmp.headToHead.totalEncounters} /{' '}
                    {playerCmp.headToHead.draws}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">
                    {playerCmp.right.username} Wins
                  </div>
                  <div className="font-mono text-2xl font-bold text-rose-400">
                    {playerCmp.headToHead.rightVictories}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-white/15 bg-[#09080E]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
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
                <tbody className="divide-y divide-white/5 font-mono">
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
                      'Blocks Mined (World Stats)',
                      formatNullableNumber(
                        playerCmp.left.vanillaHighlights?.blocksMinedTotal,
                      ),
                      formatNullableNumber(
                        playerCmp.right.vanillaHighlights?.blocksMinedTotal,
                      ),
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
                      <td className="px-4 py-3 font-sans text-zinc-300">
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
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {[teamCmp.left, teamCmp.right].map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-4 border border-white/15 bg-[#09080E] p-5"
                >
                  <div className="flex items-center gap-4">
                    <MinecraftBannerView
                      banner={t.banner}
                      alt={`${t.name} banner`}
                      widthPx={36}
                      heightPx={72}
                    />
                    <div>
                      <h2 className="font-tight text-2xl font-bold text-white">
                        {t.tag ? `[${t.tag}] ` : ''}
                        {t.name}
                      </h2>
                      <p className="font-mono text-xs text-purple-300">
                        {formatNullableNumber(t.teamElo)} Team ELO ·{' '}
                        {t.roster.length} members
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500">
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
                    className="border border-white/15 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-200 hover:border-purple-400"
                  >
                    Team Page
                  </button>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto border border-white/15 bg-[#09080E]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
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
                <tbody className="divide-y divide-white/5 font-mono">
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
                      <td className="px-4 py-3 font-sans text-zinc-300">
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
