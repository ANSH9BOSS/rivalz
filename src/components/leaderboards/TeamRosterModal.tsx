import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Eye, Search, X } from 'lucide-react';
import type { TeamBannerSpec, TeamMemberProfileRef } from '../../types/rivalzCore';
import { resolveLeaderMember } from '../../engine/minecraft/teamFormationLayout';
import { MinecraftBannerView } from '../minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../minecraft/MinecraftHeadAvatar';
import { formatNullableNumber, formatPlaytimeSeconds } from '../../utils/security';

interface TeamRosterModalProps {
  isOpen: boolean;
  teamId: string;
  teamName: string;
  teamTag: string | null;
  banner: TeamBannerSpec | null;
  leaderUuid: string;
  teamElo: number | null;
  divisionName: string | null;
  divisionColorHex?: string;
  members: TeamMemberProfileRef[];
  focusedMemberUuid: string | null;
  onFocusMemberIn3D: (uuid: string) => void;
  onOpenPlayerProfile: (uuid: string) => void;
  onClose: () => void;
}

export const TeamRosterModal: React.FC<TeamRosterModalProps> = ({
  isOpen,
  teamName,
  teamTag,
  banner,
  leaderUuid,
  teamElo,
  divisionName,
  divisionColorHex = '#A4A0AC',
  members,
  focusedMemberUuid,
  onFocusMemberIn3D,
  onOpenPlayerProfile,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);

  const leader = useMemo(
    () => resolveLeaderMember(members, leaderUuid),
    [members, leaderUuid],
  );

  const orderedMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = members.filter((m) => {
      if (onlineOnly && !m.online) return false;
      if (!q) return true;
      return (
        m.username.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        (m.title && m.title.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const aLeader = a.uuid === leader?.uuid ? 1 : 0;
      const bLeader = b.uuid === leader?.uuid ? 1 : 0;
      if (aLeader !== bLeader) return bLeader - aLeader;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.username.localeCompare(b.username);
    });
  }, [members, leader, query, onlineOnly]);

  const onlineCount = useMemo(
    () => members.filter((m) => m.online).length,
    [members],
  );

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Complete roster for ${teamName}`}
      data-scroll-isolated="true"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#000000]/96 px-5 pt-20 pb-16 sm:px-10"
    >
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.12] pb-5">
          <div className="flex items-center gap-4">
            <MinecraftBannerView
              banner={banner}
              alt={`${teamName} banner`}
              widthPx={26}
              heightPx={52}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8E8B98]">
                <span className="text-[#A855F7]">Complete Team Roster</span>
                <span>·</span>
                <span style={{ color: divisionColorHex }}>
                  {divisionName || 'Unranked'}
                </span>
                <span>·</span>
                <span className="tabular-nums text-white">
                  {formatNullableNumber(teamElo)} ELO
                </span>
              </div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {teamTag ? `[${teamTag}] ` : ''}
                {teamName}
              </h2>
              <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#A4A0AC] tabular-nums">
                {members.length} Registered Members ·{' '}
                <span className={onlineCount > 0 ? 'text-emerald-400' : 'text-[#8E8B98]'}>
                  {onlineCount} Online
                </span>
                {leader ? ` · Leader: ${leader.username}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close complete team roster"
            className="inline-flex items-center gap-2 border border-white/20 px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-white transition-colors hover:border-[#8429E8]"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>

        {/* Search & Online Filter Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#726E7C]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter members by username or role..."
              className="w-full border border-white/15 bg-[#08070C] py-2 pr-3 pl-9 font-mono text-xs text-white placeholder:text-[#5C5866] focus:border-[#8429E8] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.16em]">
            <button
              type="button"
              onClick={() => setOnlineOnly((prev) => !prev)}
              className={`border px-3.5 py-2 transition-colors ${
                onlineOnly
                  ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                  : 'border-white/15 text-[#A4A0AC] hover:text-white'
              }`}
            >
              {onlineOnly ? 'Showing Online Only' : 'Show Online Only'}
            </button>
            <span className="text-[#726E7C] tabular-nums">
              {orderedMembers.length} / {members.length} Shown
            </span>
          </div>
        </div>

        {/* Unrestricted Full Roster Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.1] font-mono text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
              <tr>
                <th className="px-3 py-3">Member</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Player ELO</th>
                <th className="px-3 py-3 text-right">RankedSMPX</th>
                <th className="px-3 py-3 text-right">Team K / D</th>
                <th className="px-3 py-3 text-right">Team Playtime</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              {orderedMembers.map((m) => {
                const isLeader = m.uuid === leader?.uuid;
                const isFocused = m.uuid === focusedMemberUuid;
                return (
                  <tr
                    key={m.uuid}
                    className={`transition-colors hover:bg-white/[0.03] ${
                      isFocused ? 'bg-white/[0.05]' : ''
                    }`}
                  >
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <MinecraftHeadAvatar skin={m.skin} size={24} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenPlayerProfile(m.uuid)}
                              className="font-semibold text-white transition-colors hover:text-[#A855F7]"
                            >
                              {m.username}
                            </button>
                            {isLeader && (
                              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-[#F2BC45]">
                                Leader
                              </span>
                            )}
                          </div>
                          {m.title && (
                            <div className="font-mono text-[10px] text-[#8E8B98]">
                              {m.title}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs uppercase tracking-wider text-[#C8C4D0]">
                      {m.role}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] uppercase tracking-wider">
                      <span className={m.online ? 'text-emerald-400' : 'text-[#726E7C]'}>
                        {m.online ? 'Online' : 'Offline'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-white">
                      {formatNullableNumber(m.playerElo)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-amber-300">
                      {m.rankedPosition !== null &&
                      m.rankedPosition !== undefined &&
                      m.rankedPosition > 0
                        ? `#${m.rankedPosition}`
                        : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#C8C4D0]">
                      {formatNullableNumber(m.contributionKills)} /{' '}
                      {formatNullableNumber(m.contributionDeaths)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#C8C4D0]">
                      {formatPlaytimeSeconds(m.contributionActiveSeconds)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            onFocusMemberIn3D(m.uuid);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:text-white"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Focus 3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPlayerProfile(m.uuid)}
                          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white transition-colors hover:text-[#A855F7]"
                        >
                          <span>Profile</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {orderedMembers.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center font-mono text-xs uppercase tracking-[0.16em] text-[#726E7C]"
                  >
                    No registered members match the active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
