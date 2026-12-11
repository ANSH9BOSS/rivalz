import React, { useMemo } from 'react';
import { ArrowLeft, ArrowUpRight, GitCompare, Users, X } from 'lucide-react';
import type {
  LeaderboardCategory,
  RankedSlotEntry,
  TeamMemberProfileRef,
  TeamProfileFull,
} from '../../types/rivalzCore';
import type { DominionEntry } from './DominionStage3D';
import {
  buildFallbackRosterFromTeamEntry,
  getDominionRankAccent,
} from './DominionStage3D';
import { resolveLeaderMember } from '../../engine/minecraft/teamFormationLayout';
import { getRankSpec, RANKED_PLUGIN_CONFIG } from '../../data/rankedSmpRegistry';
import { MinecraftBannerView } from '../minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../minecraft/MinecraftHeadAvatar';
import {
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../../utils/security';

interface QuickProfileOverlayProps {
  selected: DominionEntry;
  category?: LeaderboardCategory;
  rankedSlot?: RankedSlotEntry | null;
  teamProfile?: TeamProfileFull | null;
  isDirectoryMode?: boolean;
  focusedMemberUuid?: string | null;
  onSelectTeamMember?: (uuid: string) => void;
  onReturnToFormation?: () => void;
  onOpenFullRoster?: () => void;
  onClose: () => void;
  onInspectFullProfile: (path: string, label: string) => void;
  onCompareTarget?: (kind: 'players' | 'teams', id: string) => void;
}

export const QuickProfileOverlay: React.FC<QuickProfileOverlayProps> = ({
  selected,
  category = 'elo',
  rankedSlot = null,
  teamProfile = null,
  isDirectoryMode = false,
  focusedMemberUuid = null,
  onSelectTeamMember,
  onReturnToFormation,
  onOpenFullRoster,
  onClose,
  onInspectFullProfile,
  onCompareTarget,
}) => {
  const rankAccent =
    category === 'playtime'
      ? '#60A5FA'
      : category === 'ranked'
        ? selected.rank <= 5
          ? '#F2BC45'
          : '#DCE4F0'
        : getDominionRankAccent(selected.rank);

  const teamRoster = useMemo<TeamMemberProfileRef[]>(() => {
    if (selected.kind !== 'team') return [];
    if (
      teamProfile &&
      teamProfile.id === selected.entry.teamId &&
      teamProfile.roster.length > 0
    ) {
      return teamProfile.roster;
    }
    return buildFallbackRosterFromTeamEntry(selected.entry);
  }, [selected, teamProfile]);

  const focusedMember = useMemo(() => {
    if (selected.kind !== 'team' || !focusedMemberUuid) return null;
    return teamRoster.find((m) => m.uuid === focusedMemberUuid) ?? null;
  }, [selected.kind, focusedMemberUuid, teamRoster]);

  if (selected.kind === 'player') {
    const p = selected.entry;
    const divisionColor = p.division?.accentHex || rankAccent;
    const progressPct =
      typeof p.divisionProgressPct === 'number' &&
      Number.isFinite(p.divisionProgressPct)
        ? Math.max(0, Math.min(100, p.divisionProgressPct))
        : null;

    const rankPos = p.rankedPosition ?? (category === 'ranked' ? selected.rank : null);
    const rankFallback = rankPos !== null ? getRankSpec(rankPos) : null;
    const resolvedHearts =
      rankedSlot?.perks.hearts ??
      (rankFallback?.perksAvailable ? rankFallback.hearts : null);
    const resolvedXp =
      rankedSlot?.perks.xpMultiplier ??
      (rankFallback?.perksAvailable ? rankFallback.xpMultiplier : null);
    const resolvedPotion =
      rankedSlot?.perks.potionMultiplier ??
      (rankFallback?.perksAvailable ? rankFallback.potionMultiplier : null);
    const resolvedExtraSlots =
      rankedSlot?.perks.extraSlots ??
      (rankFallback?.perksAvailable ? rankFallback.extraInventorySlots : null);

    return (
      <aside
        aria-label={`Profile inspection for ${p.username}`}
        className="w-full max-w-[395px] border border-white/[0.12] bg-[#040406]/95 px-5 py-5 text-[#F4F2F7]"
        style={{ borderTop: `1.5px solid ${rankAccent}` }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <MinecraftHeadAvatar
              skin={p.skin}
              size={36}
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
                <span style={{ color: rankAccent }}>
                  Rank #{String(selected.rank).padStart(2, '0')}
                </span>
                <span>·</span>
                <span className={p.online ? 'text-emerald-400' : 'text-[#8E8B98]'}>
                  {p.online ? 'Online' : 'Offline'}
                </span>
              </div>
              <h2 className="mt-1 truncate font-display text-2xl font-bold tracking-tight text-white">
                {p.username}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A4A0AC]">
                {p.division && (
                  <span
                    className="font-mono text-[11px] uppercase tracking-wider"
                    style={{ color: p.division.colorHex }}
                  >
                    {p.division.name}
                  </span>
                )}
                {rankPos !== null && rankPos > 0 && (
                  <span className="font-mono text-[11px] text-amber-300">
                    RankedSMPX #{rankPos}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection"
            className="p-1.5 text-[#8E8B98] transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {p.team && (
          <button
            type="button"
            onClick={() =>
              onInspectFullProfile(
                `/teams/${encodeURIComponent(p.team!.id)}`,
                p.team!.name,
              )
            }
            className="mt-3 flex w-full items-center justify-between border-b border-white/[0.08] pb-3 text-left text-xs text-[#C8C4D0] transition-colors hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              {p.team.banner && (
                <MinecraftBannerView
                  banner={p.team.banner}
                  alt={`${p.team.name} banner`}
                  widthPx={12}
                  heightPx={24}
                />
              )}
              <span>
                {p.team.tag ? `[${p.team.tag}] ` : ''}
                {p.team.name}
              </span>
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#726E7C]" />
          </button>
        )}

        {/* Hairline Editorial Telemetry Ledger */}
        <dl className="divide-y divide-white/[0.08] text-xs tabular-nums">
          {category === 'ranked' && rankPos !== null && rankPos > 0 ? (
            <>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Hearts / Max HP
                </dt>
                <dd className="font-mono text-sm font-bold text-white">
                  {resolvedHearts !== null
                    ? `${resolvedHearts} ♥ (${resolvedHearts * 2} HP)`
                    : '—'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  XP / Potion Boost
                </dt>
                <dd className="font-mono text-sm font-semibold text-white">
                  {resolvedXp !== null ? `${resolvedXp}x` : '—'} /{' '}
                  {resolvedPotion !== null ? `${resolvedPotion}x` : '—'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Extra Vault Slots
                </dt>
                <dd className="font-mono text-sm font-medium text-[#E4E1EC]">
                  {resolvedExtraSlots !== null ? `+${resolvedExtraSlots}` : '—'}
                </dd>
              </div>
              {rankPos <= 5 && (
                <div className="flex items-baseline justify-between py-2.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                    Rank Privilege
                  </dt>
                  <dd className="font-mono text-xs font-semibold text-[#F2BC45]">
                    {rankPos === 1
                      ? 'Hierarchy Hammer + Diamond Spear'
                      : 'Diamond Spear Eligible'}
                  </dd>
                </div>
              )}
              {rankPos > RANKED_PLUGIN_CONFIG.verifiedDefaultsUpToRank &&
                resolvedHearts === null && (
                  <div className="py-2 font-mono text-[10px] text-[#726E7C]">
                    Slots #21–#30 perks stay unavailable unless published by RankedSMPX config.
                  </div>
                )}
            </>
          ) : category === 'playtime' ? (
            <>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Active Time (Non-AFK)
                </dt>
                <dd className="font-mono text-base font-bold text-[#93C5FD]">
                  {formatPlaytimeSeconds(p.activePlaytimeSeconds)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  AFK Time
                </dt>
                <dd className="font-mono text-sm font-medium text-[#D5D1DF]">
                  {formatPlaytimeSeconds(p.afkPlaytimeSeconds ?? null)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Total Online Time
                </dt>
                <dd className="font-mono text-sm font-medium text-white">
                  {formatPlaytimeSeconds(
                    p.totalOnlineSeconds ?? p.activePlaytimeSeconds,
                  )}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Player ELO
                </dt>
                <dd className="font-mono text-sm font-medium text-[#E4E1EC]">
                  {formatNullableNumber(p.playerElo)}
                </dd>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Player ELO
                </dt>
                <dd className="font-mono text-base font-bold text-white">
                  {formatNullableNumber(p.playerElo)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Ordinary K / D
                </dt>
                <dd className="font-mono text-sm font-semibold text-white">
                  {formatNullableNumber(p.kills)} / {formatNullableNumber(p.deaths)}
                  <span className="ml-2 text-xs font-normal text-[#8E8B98]">
                    ({formatNullableNumber(p.kdRatio, 2)})
                  </span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Active Playtime
                </dt>
                <dd className="font-mono text-sm font-medium text-[#E4E1EC]">
                  {formatPlaytimeSeconds(p.activePlaytimeSeconds)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                  Blocks Mined
                </dt>
                <dd className="font-mono text-sm font-medium text-[#E4E1EC]">
                  {formatNullableNumber(p.blocksMined)}
                </dd>
              </div>
            </>
          )}
        </dl>

        {progressPct !== null && (
          <div className="border-t border-white/[0.08] pt-3">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              <span>Division Progress</span>
              <span className="tabular-nums text-white">{progressPct}%</span>
            </div>
            <div className="mt-1.5 h-[2px] w-full bg-white/10">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: divisionColor }}
              />
            </div>
          </div>
        )}

        {p.recentForm.length > 0 && (
          <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              Recent Form
            </span>
            <div className="flex items-center gap-2 font-mono text-xs font-bold">
              {p.recentForm.slice(0, 6).map((res, idx) => (
                <span
                  key={idx}
                  className={
                    res === 'W'
                      ? 'text-emerald-400'
                      : res === 'L'
                        ? 'text-rose-400'
                        : 'text-[#8E8B98]'
                  }
                >
                  {res}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={() =>
              onInspectFullProfile(`/players/${encodeURIComponent(p.uuid)}`, p.username)
            }
            className="flex min-h-[44px] flex-1 items-center justify-between border border-white/20 bg-white/[0.04] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition hover:border-[#8429E8] hover:bg-[#8429E8]/15"
          >
            <span>Open Player Profile</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (onCompareTarget) {
                onCompareTarget('players', p.uuid);
              } else {
                onInspectFullProfile(
                  `/compare?mode=players&a=${encodeURIComponent(p.uuid)}`,
                  `Compare ${p.username}`,
                );
              }
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#C8C4D0] transition hover:border-[#8429E8] hover:text-white"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
            <span>Compare</span>
          </button>
        </div>
      </aside>
    );
  }

  const t = selected.entry;
  const activeProfile = teamProfile && teamProfile.id === t.teamId ? teamProfile : null;
  const resolvedLeader = resolveLeaderMember(
    teamRoster,
    activeProfile?.leader.uuid ?? t.leader.uuid,
  );
  const leaderName =
    activeProfile?.leader.username || resolvedLeader?.username || t.leader.username;

  // FOCUSED INDIVIDUAL TEAM MEMBER PANEL
  if (focusedMember) {
    const isLeader = focusedMember.uuid === resolvedLeader?.uuid;
    const memberKd =
      focusedMember.contributionKills !== null &&
      focusedMember.contributionDeaths !== null
        ? focusedMember.contributionDeaths > 0
          ? focusedMember.contributionKills / focusedMember.contributionDeaths
          : focusedMember.contributionKills
        : null;

    return (
      <aside
        aria-label={`Member focus for ${focusedMember.username}`}
        className="w-full max-w-[395px] border border-white/[0.12] bg-[#040406]/95 px-5 py-5 text-[#F4F2F7]"
        style={{ borderTop: `1.5px solid ${isLeader ? '#F2BC45' : rankAccent}` }}
      >
        <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
          <button
            type="button"
            onClick={onReturnToFormation}
            className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#C8C4D0] transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#A855F7]" />
            <span>Return to Full Formation</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member focus"
            className="p-1 text-[#8E8B98] transition-colors hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-start gap-3.5 border-b border-white/[0.08] pb-4">
          <MinecraftHeadAvatar
            skin={focusedMember.skin}
            size={38}
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              <span className={isLeader ? 'text-[#F2BC45]' : 'text-[#A855F7]'}>
                {isLeader ? `Owner · ${focusedMember.role}` : focusedMember.role}
              </span>
              <span>·</span>
              <span className={focusedMember.online ? 'text-emerald-400' : 'text-[#8E8B98]'}>
                {focusedMember.online ? 'Online' : 'Offline'}
              </span>
            </div>
            <h2 className="mt-1 truncate font-display text-2xl font-bold tracking-tight text-white">
              {focusedMember.username}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#A4A0AC]">
              {t.tag ? `[${t.tag}] ` : ''}
              {t.name}
              {focusedMember.title ? ` · ${focusedMember.title}` : ''}
            </p>
          </div>
        </div>

        <dl className="divide-y divide-white/[0.08] text-xs tabular-nums">
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              Player ELO
            </dt>
            <dd className="font-mono text-base font-bold text-white">
              {formatNullableNumber(focusedMember.playerElo)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              RankedSMPX
            </dt>
            <dd className="font-mono text-sm font-semibold text-amber-300">
              {focusedMember.rankedPosition !== null &&
              focusedMember.rankedPosition !== undefined &&
              focusedMember.rankedPosition > 0
                ? `#${focusedMember.rankedPosition}`
                : 'Unranked'}
            </dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              Team Kills / Deaths
            </dt>
            <dd className="font-mono text-sm font-semibold text-white">
              {formatNullableNumber(focusedMember.contributionKills)} /{' '}
              {formatNullableNumber(focusedMember.contributionDeaths)}
              {memberKd !== null && (
                <span className="ml-2 text-xs font-normal text-[#8E8B98]">
                  ({formatNullableNumber(memberKd, 2)})
                </span>
              )}
            </dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              Team Encounters
            </dt>
            <dd className="font-mono text-sm font-medium text-[#E4E1EC]">
              {formatNullableNumber(focusedMember.contributionEncounters)}
              {focusedMember.contributionVictories !== null &&
              focusedMember.contributionVictories !== undefined &&
              focusedMember.contributionDefeats !== null &&
              focusedMember.contributionDefeats !== undefined ? (
                <span className="ml-2 text-xs text-[#8E8B98]">
                  ({focusedMember.contributionVictories}W / {focusedMember.contributionDefeats}L)
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex items-baseline justify-between py-2.5">
            <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              Team Playtime
            </dt>
            <dd className="font-mono text-sm font-medium text-[#E4E1EC]">
              {formatPlaytimeSeconds(focusedMember.contributionActiveSeconds)}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={() =>
              onInspectFullProfile(
                `/players/${encodeURIComponent(focusedMember.uuid)}`,
                focusedMember.username,
              )
            }
            className="flex min-h-[44px] flex-1 items-center justify-between border border-white/20 bg-white/[0.04] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition hover:border-[#8429E8] hover:bg-[#8429E8]/15"
          >
            <span>Open Player Profile</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (onCompareTarget) {
                onCompareTarget('players', focusedMember.uuid);
              } else {
                onInspectFullProfile(
                  `/compare?mode=players&a=${encodeURIComponent(focusedMember.uuid)}`,
                  `Compare ${focusedMember.username}`,
                );
              }
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#C8C4D0] transition hover:border-[#8429E8] hover:text-white"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
            <span>Compare</span>
          </button>
        </div>
      </aside>
    );
  }

  // FULL TEAM FORMATION INSPECTION PANEL
  const totalMembers = Math.max(teamRoster.length, t.memberCount);
  const onlineMembers =
    activeProfile?.onlineMemberCount ??
    teamRoster.filter((m) => m.online).length;
  const teamElo = activeProfile?.teamElo ?? t.teamElo;
  const division = activeProfile?.division ?? t.division;
  const kills =
    activeProfile?.combat.lifetimeKills ??
    activeProfile?.combat.currentRosterKills ??
    t.kills;
  const deaths =
    activeProfile?.combat.lifetimeDeaths ??
    activeProfile?.combat.currentRosterDeaths ??
    t.deaths;
  const kdRatio = activeProfile?.combat.lifetimeKd ?? t.kdRatio;
  const ratedWins = activeProfile?.combat.ratedVictories ?? t.ratedWins ?? null;
  const ratedLosses = activeProfile?.combat.ratedDefeats ?? t.ratedLosses ?? null;
  const recentForm = activeProfile?.recentPerformanceSummary?.recentForm ?? [];
  const latestDelta = activeProfile?.recentPerformanceSummary?.latestDelta ?? null;

  return (
    <aside
      aria-label={`Team inspection for ${t.name}`}
      className="w-full max-w-[395px] border border-white/[0.12] bg-[#040406]/95 px-5 py-5 text-[#F4F2F7]"
      style={{ borderTop: `1.5px solid ${rankAccent}` }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <MinecraftBannerView
            banner={activeProfile?.banner ?? t.banner}
            alt={`${t.name} banner`}
            widthPx={22}
            heightPx={44}
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0">
            <div
              className="font-mono text-[10px] uppercase tracking-[0.18em]"
              style={{ color: rankAccent }}
            >
              {isDirectoryMode
                ? `Teams Directory · #${String(selected.rank).padStart(2, '0')}`
                : `Team Rank #${String(selected.rank).padStart(2, '0')}`}
            </div>
            <h2 className="mt-0.5 truncate font-display text-2xl font-bold tracking-tight text-white">
              {t.tag ? `[${t.tag}] ` : ''}
              {t.name}
            </h2>
            <p className="mt-1 text-xs text-[#A4A0AC] tabular-nums">
              Led by <span className="text-white">{leaderName}</span> · {totalMembers} Total ·{' '}
              <span className={onlineMembers > 0 ? 'text-emerald-400' : 'text-[#8E8B98]'}>
                {onlineMembers} Online
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close team inspection"
          className="p-1.5 text-[#8E8B98] transition-colors hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <dl className="divide-y divide-white/[0.08] text-xs tabular-nums">
        <div className="flex items-baseline justify-between py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Team ELO
          </dt>
          <dd className="font-mono text-base font-bold text-white">
            {formatNullableNumber(teamElo)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Division
          </dt>
          <dd
            className="font-mono text-xs font-semibold uppercase tracking-wider"
            style={{ color: division?.colorHex || '#E2E8F0' }}
          >
            {division?.name || 'Unranked'}
          </dd>
        </div>
        <div className="flex items-baseline justify-between py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Kills / Deaths
          </dt>
          <dd className="font-mono text-sm font-semibold text-white">
            {formatNullableNumber(kills)} / {formatNullableNumber(deaths)}
            <span className="ml-2 text-xs font-normal text-[#8E8B98]">
              ({formatNullableNumber(kdRatio, 2)} K/D)
            </span>
          </dd>
        </div>
        <div className="flex items-baseline justify-between py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Rated W / L
          </dt>
          <dd className="font-mono text-sm font-semibold text-white">
            {formatNullableNumber(ratedWins)} / {formatNullableNumber(ratedLosses)}
            {activeProfile?.combat.ratedWinRatePct !== null &&
            activeProfile?.combat.ratedWinRatePct !== undefined ? (
              <span className="ml-2 text-xs font-normal text-[#8E8B98]">
                ({formatNullableNumber(activeProfile.combat.ratedWinRatePct, 1)}%)
              </span>
            ) : null}
          </dd>
        </div>
        <div className="flex items-baseline justify-between py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Recent Performance
          </dt>
          <dd className="flex items-center gap-2 font-mono text-xs">
            {recentForm.length > 0 ? (
              <>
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
                {latestDelta !== null && (
                  <span className={latestDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    ({latestDelta >= 0 ? `+${latestDelta}` : latestDelta})
                  </span>
                )}
              </>
            ) : (
              <span className="text-[#726E7C]">No rated matches yet</span>
            )}
          </dd>
        </div>
      </dl>

      {teamRoster.length > 0 && (
        <div className="mt-3 border-t border-white/[0.08] pt-3">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            <span>Formation Roster ({teamRoster.length})</span>
            <span>Click member to focus</span>
          </div>
          <div
            data-scroll-isolated="true"
            className="max-h-36 divide-y divide-white/[0.06] overflow-y-auto pr-1"
          >
            {teamRoster.map((m) => {
              const isLeader = m.uuid === resolvedLeader?.uuid;
              return (
                <div
                  key={m.uuid}
                  className="flex items-center justify-between py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTeamMember?.(m.uuid)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-[#C8C4D0] transition-colors hover:text-white"
                  >
                    <MinecraftHeadAvatar skin={m.skin} size={18} />
                    <span className="truncate font-medium text-white">{m.username}</span>
                    <span
                      className={`font-mono text-[10px] uppercase ${
                        isLeader ? 'text-[#F2BC45]' : 'text-[#726E7C]'
                      }`}
                    >
                      {isLeader ? 'Owner' : m.role}
                    </span>
                    <span
                      className={`font-mono text-[9px] uppercase ${
                        m.online ? 'text-emerald-400' : 'text-[#5C5866]'
                      }`}
                    >
                      {m.online ? 'On' : 'Off'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onInspectFullProfile(
                        `/players/${encodeURIComponent(m.uuid)}`,
                        m.username,
                      )
                    }
                    aria-label={`Open full profile for ${m.username}`}
                    className="ml-2 p-1 text-[#726E7C] hover:text-white"
                  >
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] pt-4">
        {onOpenFullRoster && (
          <button
            type="button"
            onClick={onOpenFullRoster}
            className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/20 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.15em] text-white transition hover:border-[#8429E8] hover:bg-[#8429E8]/15"
          >
            <Users className="h-3 w-3 text-[#A855F7]" />
            <span>Full Roster ({totalMembers})</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (onCompareTarget) {
              onCompareTarget('teams', t.teamId);
            } else {
              onInspectFullProfile(
                `/compare?mode=teams&a=${encodeURIComponent(t.teamId)}`,
                `Compare ${t.name}`,
              );
            }
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#C8C4D0] transition hover:border-[#8429E8] hover:text-white"
        >
          <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
          <span>Compare</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onInspectFullProfile(`/teams/${encodeURIComponent(t.teamId)}`, t.name)
          }
          className="flex min-h-[44px] flex-1 items-center justify-between border border-white/20 bg-white/[0.04] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.15em] text-white transition hover:border-[#8429E8] hover:bg-[#8429E8]/15"
        >
          <span>Full Team Page</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
};
