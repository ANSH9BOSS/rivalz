import React from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { DominionEntry } from './DominionStage3D';
import { getDominionRankAccent } from './DominionStage3D';
import { MinecraftBannerView } from '../minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../minecraft/MinecraftHeadAvatar';
import {
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../../utils/security';

interface QuickProfileOverlayProps {
  selected: DominionEntry;
  focusedMemberUuid?: string | null;
  onSelectTeamMember?: (uuid: string) => void;
  onClose: () => void;
  onInspectFullProfile: (path: string, label: string) => void;
}

export const QuickProfileOverlay: React.FC<QuickProfileOverlayProps> = ({
  selected,
  focusedMemberUuid,
  onSelectTeamMember,
  onClose,
  onInspectFullProfile,
}) => {
  const rankAccent = getDominionRankAccent(selected.rank);

  if (selected.kind === 'player') {
    const p = selected.entry;
    const divisionColor = p.division?.accentHex || rankAccent;
    const progressPct =
      typeof p.divisionProgressPct === 'number' &&
      Number.isFinite(p.divisionProgressPct)
        ? Math.max(0, Math.min(100, p.divisionProgressPct))
        : null;

    return (
      <aside
        aria-label={`Profile inspection for ${p.username}`}
        className="w-full max-w-[390px] border-l border-white/[0.12] bg-[#040406]/92 pl-6 pr-2 py-5 text-[#F4F2F7]"
        style={{ borderTop: `1.5px solid ${rankAccent}` }}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div className="flex items-start gap-3.5 min-w-0">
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
                {p.rankedPosition !== null && p.rankedPosition > 0 && (
                  <span className="font-mono text-[11px] text-amber-300">
                    RankedSMPX #{p.rankedPosition}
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
        </dl>

        {progressPct !== null && (
          <div className="pt-3 border-t border-white/[0.08]">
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
          <div className="mt-3 flex items-center justify-between pt-3 border-t border-white/[0.08]">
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

        <div className="mt-5 flex items-center gap-3 pt-4 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() =>
              onInspectFullProfile(`/players/${encodeURIComponent(p.uuid)}`, p.username)
            }
            className="flex flex-1 items-center justify-between border border-white/20 bg-white/[0.04] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition hover:border-[#8429E8] hover:bg-[#8429E8]/15"
          >
            <span>View Full Statistics</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onInspectFullProfile(
                `/compare?mode=players&a=${encodeURIComponent(p.uuid)}`,
                `Compare ${p.username}`,
              )
            }
            className="px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8E8B98] transition hover:text-white"
          >
            Compare
          </button>
        </div>
      </aside>
    );
  }

  const t = selected.entry;
  const activeUuid = focusedMemberUuid ?? t.leader.uuid;

  return (
    <aside
      aria-label={`Team inspection for ${t.name}`}
      className="w-full max-w-[390px] border-l border-white/[0.12] bg-[#040406]/92 pl-6 pr-2 py-5 text-[#F4F2F7]"
      style={{ borderTop: `1.5px solid ${rankAccent}` }}
    >
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="flex items-start gap-3.5 min-w-0">
          <MinecraftBannerView
            banner={t.banner}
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
              Team Rank #{String(selected.rank).padStart(2, '0')}
            </div>
            <h2 className="mt-0.5 truncate font-display text-2xl font-bold tracking-tight text-white">
              {t.tag ? `[${t.tag}] ` : ''}
              {t.name}
            </h2>
            <p className="mt-1 text-xs text-[#A4A0AC]">
              Led by <span className="text-white">{t.leader.username}</span> ·{' '}
              {t.memberCount} members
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
        <div className="flex items-baseline justify-between py-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Team ELO
          </dt>
          <dd className="font-mono text-base font-bold text-white">
            {formatNullableNumber(t.teamElo)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between py-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Division
          </dt>
          <dd
            className="font-mono text-xs font-semibold uppercase tracking-wider"
            style={{ color: t.division?.colorHex || '#E2E8F0' }}
          >
            {t.division?.name || '—'}
          </dd>
        </div>
        <div className="flex items-baseline justify-between py-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            Lifetime K / D
          </dt>
          <dd className="font-mono text-sm font-semibold text-white">
            {formatNullableNumber(t.kills)} / {formatNullableNumber(t.deaths)}
            <span className="ml-2 text-xs font-normal text-[#8E8B98]">
              ({formatNullableNumber(t.kdRatio, 2)})
            </span>
          </dd>
        </div>
      </dl>

      {t.membersPreview.length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/[0.08]">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
            <span>Roster Preview</span>
            <span>Click to stage</span>
          </div>
          <div className="max-h-36 overflow-y-auto divide-y divide-white/[0.06] pr-1">
            {t.membersPreview.map((m) => {
              const isFocal = m.uuid === activeUuid;
              return (
                <div
                  key={m.uuid}
                  className="flex items-center justify-between py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectTeamMember?.(m.uuid)}
                    className={`flex min-w-0 flex-1 items-center gap-2.5 text-left transition-colors ${
                      isFocal ? 'text-white' : 'text-[#A4A0AC] hover:text-white'
                    }`}
                  >
                    <MinecraftHeadAvatar skin={m.skin} size={18} />
                    <span className="truncate font-medium">{m.username}</span>
                    <span className="font-mono text-[10px] uppercase text-[#726E7C]">
                      {m.role}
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

      <div className="mt-5 flex items-center gap-3 pt-4 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={() =>
            onInspectFullProfile(`/teams/${encodeURIComponent(t.teamId)}`, t.name)
          }
          className="flex flex-1 items-center justify-between border border-white/20 bg-white/[0.04] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition hover:border-[#8429E8] hover:bg-[#8429E8]/15"
        >
          <span>View Full Team Profile</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            onInspectFullProfile(
              `/compare?mode=teams&a=${encodeURIComponent(t.teamId)}`,
              `Compare ${t.name}`,
            )
          }
          className="px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8E8B98] transition hover:text-white"
        >
          Compare
        </button>
      </div>
    </aside>
  );
};
