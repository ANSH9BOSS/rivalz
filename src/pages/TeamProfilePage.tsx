import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  GitCompare,
  Share2,
  Check,
  Archive,
  Users,
} from 'lucide-react';
import type {
  ApiMeta,
  CombatEncounterSummary,
  TeamMemberProfileRef,
  TeamProfileFull,
} from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { rivalzWsClient } from '../services/rivalzWsClient';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { PlayerCharacter3DCanvas } from '../components/minecraft/PlayerCharacter3DCanvas';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import {
  ComparativeBarChart,
  EloProgressionChart,
} from '../components/charts/RivalzCharts';
import { EncounterDetailModal } from '../components/profiles/EncounterDetailModal';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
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

  const [team, setTeam] = useState<TeamProfileFull | null>(null);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'not_found' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewMember, setPreviewMember] = useState<TeamMemberProfileRef | null>(null);
  const [selectedEncounter, setSelectedEncounter] =
    useState<CombatEncounterSummary | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadTeam = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      if (!teamId) return;
      setStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
      const res = await rivalzApiClient.getTeamProfile(teamId, signal, bypassCache);
      if (signal?.aborted) return;
      setMeta(res.meta);
      if (res.ok && res.data) {
        setTeam(res.data);
        setPreviewMember(
          res.data.roster.find((m) => m.uuid === res.data!.leader.uuid) ??
            res.data.roster[0] ??
            null,
        );
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);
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
      description: `Independent Team ELO, full roster contributions, membership history, and combat records for ${team.name}.`,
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
        rivalzApiClient.invalidateCache(`team:${teamId.toLowerCase()}`);
        void loadTeam(true);
      }
    });
    return () => unsub();
  }, [team, teamId, loadTeam]);

  const accentHex = team?.division?.accentHex || '#8429E8';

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

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="min-h-screen bg-[#000000] px-4 pt-24 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              navigateWithTransition('/leaderboards?category=team_elo')
            }
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Team ELO
          </button>

          {team && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  navigateWithTransition(
                    `/compare?mode=teams&a=${encodeURIComponent(team.id)}`,
                  )
                }
                className="flex items-center gap-2 border border-white/15 bg-[#110F18] px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-purple-500/60"
              >
                <GitCompare className="h-3.5 w-3.5 text-purple-400" />
                Compare Team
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
            {/* Header + Adaptive 3D Roster Showcase */}
            <section
              aria-label="Team Overview"
              className="grid grid-cols-1 gap-8 border-t border-b border-white/[0.1] bg-[#000000] py-7 lg:grid-cols-12"
              style={{ borderTop: `1.5px solid ${accentHex}` }}
            >
              <div className="space-y-3 lg:col-span-4">
                {previewMember && (
                  <>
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
                        Inspect
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-col justify-between gap-6 lg:col-span-8">
                <div className="flex items-start gap-5">
                  <MinecraftBannerView
                    banner={team.banner}
                    alt={`${team.name} banner`}
                    widthPx={56}
                    heightPx={112}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-[0.18em]">
                      <span style={{ color: accentHex }}>
                        {team.division?.name || 'Active Team'}
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1 text-zinc-400">
                        <Users className="h-3.5 w-3.5" />
                        {team.roster.length} Members
                      </span>
                      {team.archived && (
                        <span className="flex items-center gap-1 text-amber-300">
                          <Archive className="h-3.5 w-3.5" />
                          Archived Team
                        </span>
                      )}
                    </div>
                    <h1 className="mt-2 font-tight text-4xl font-extrabold tracking-tight text-white">
                      {team.tag ? `[${team.tag}] ` : ''}
                      {team.name}
                    </h1>
                    <p className="mt-1.5 text-sm text-zinc-400">
                      Leader:{' '}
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

                {/* Metrics clearly separating Lifetime Team Totals vs Current Roster Totals */}
                <dl className="grid grid-cols-2 divide-y divide-white/[0.08] border-t border-white/[0.08] sm:grid-cols-4 sm:divide-y-0 sm:divide-x tabular-nums">
                  <div className="py-3.5 sm:pr-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Independent Team ELO
                    </dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-white">
                      {formatNullableNumber(team.teamElo)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[10px] text-zinc-500">
                      Peak {formatNullableNumber(team.highestTeamElo)}
                    </dd>
                  </div>

                  <div className="py-3.5 sm:px-5">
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

                  <div className="py-3.5 sm:px-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Current Roster Combat
                    </dt>
                    <dd className="mt-1 font-mono text-xl font-bold text-zinc-200">
                      {formatNullableNumber(team.combat.currentRosterKills)} /{' '}
                      {formatNullableNumber(team.combat.currentRosterDeaths)}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[10px] text-zinc-500">
                      Active Roster Only
                    </dd>
                  </div>

                  <div className="py-3.5 sm:pl-5">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                      Combined Active Time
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
            </section>

            {/* Full Roster Table (Unlimited size support) + Contributions Chart */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="border border-white/10 bg-[#09080E] lg:col-span-7">
                <div className="border-b border-white/10 px-5 py-3.5 font-tight text-sm font-bold uppercase tracking-wider text-white">
                  Complete Team Roster ({team.roster.length} Members)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#100E17] font-mono uppercase tracking-wider text-zinc-400">
                      <tr>
                        <th className="px-4 py-3">Member</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3 text-right">Player ELO</th>
                        <th className="px-4 py-3 text-right">K / D</th>
                        <th className="px-4 py-3 text-right">3D Preview</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 tabular-nums">
                      {team.roster.map((m) => (
                        <tr key={m.uuid} className="hover:bg-white/[0.03]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <MinecraftHeadAvatar skin={m.skin} size={20} />
                              <span
                                className={`h-1.5 w-1.5 ${
                                  m.online ? 'bg-emerald-400' : 'bg-zinc-600'
                                }`}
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
                              onClick={() => setPreviewMember(m)}
                              className={`border px-2.5 py-1 font-mono text-[10px] uppercase ${
                                previewMember?.uuid === m.uuid
                                  ? 'border-purple-500 bg-purple-950/40 text-white'
                                  : 'border-white/15 text-zinc-400 hover:text-white'
                              }`}
                            >
                              Stage 3D
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5">
                <ComparativeBarChart
                  title="Top Member Combat Contributions"
                  items={contributions}
                  accentHex={accentHex}
                />
              </div>
            </div>

            <EloProgressionChart
              points={team.eloHistory}
              accentHex={accentHex}
              label="Independent Team ELO History"
            />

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

              {/* Recent Team Encounters & Records */}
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
