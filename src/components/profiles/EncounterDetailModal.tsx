import React, { useEffect, useState } from 'react';
import { X, Swords, Clock, ShieldAlert } from 'lucide-react';
import type {
  CombatEncounterDetail,
  CombatEncounterSummary,
} from '../../types/rivalzCore';
import { rivalzApiClient } from '../../services/rivalzApiClient';
import {
  formatIsoDateTime,
  formatNullableNumber,
  formatPlaytimeSeconds,
} from '../../utils/security';

interface EncounterDetailModalProps {
  encounter: CombatEncounterSummary | null;
  onClose: () => void;
  onNavigatePlayer: (uuid: string, username: string) => void;
}

export const EncounterDetailModal: React.FC<EncounterDetailModalProps> = ({
  encounter,
  onClose,
  onNavigatePlayer,
}) => {
  const [detail, setDetail] = useState<CombatEncounterDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!encounter) {
      setDetail(null);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    void rivalzApiClient
      .getEncounterDetail(encounter.id, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setLoading(false);
        if (res.ok && res.data) {
          setDetail(res.data);
        } else {
          setDetail(null);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [encounter]);

  if (!encounter) return null;

  const active = detail ?? encounter;
  const participants = detail?.participants ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Combat encounter ${active.id}`}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 px-4 py-8"
      onClick={onClose}
    >
      <div
        className="max-h-[86vh] w-full max-w-3xl overflow-y-auto border border-white/15 bg-[#0A090F] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-purple-400">
              <Swords className="h-3.5 w-3.5" />
              <span>{active.rated ? 'Rated Encounter' : 'Unrated Combat'}</span>
              <span>·</span>
              <span>{active.arenaOrWorld || 'Rivalz World'}</span>
            </div>
            <h2 className="mt-1.5 font-tight text-2xl font-bold text-white">
              Encounter Record #{active.id}
            </h2>
            <p className="mt-1 font-mono text-xs text-zinc-400 tabular-nums">
              {formatIsoDateTime(active.occurredAtIso)} · Duration:{' '}
              {active.durationSeconds !== null
                ? `${active.durationSeconds}s`
                : '—'}{' '}
              ({active.participantCount} participants)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close encounter detail"
            className="border border-white/10 bg-black/50 p-2 text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
          <div className="border border-white/10 bg-[#121018] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Outcome
            </dt>
            <dd
              className={`mt-1 font-mono text-sm font-bold uppercase ${
                active.outcome === 'victory'
                  ? 'text-emerald-400'
                  : active.outcome === 'defeat'
                    ? 'text-rose-400'
                    : 'text-zinc-300'
              }`}
            >
              {active.outcome}
            </dd>
          </div>
          <div className="border border-white/10 bg-[#121018] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Final Weapon
            </dt>
            <dd className="mt-1 text-sm font-semibold text-white">
              {active.finalWeaponName || '—'}
            </dd>
          </div>
          <div className="border border-white/10 bg-[#121018] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Damage Dealt / Taken
            </dt>
            <dd className="mt-1 font-mono text-sm text-zinc-200">
              {formatNullableNumber(active.damageDealt, 1)} /{' '}
              {formatNullableNumber(active.damageReceived, 1)}
            </dd>
          </div>
          <div className="border border-white/10 bg-[#121018] p-3">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              ELO Delta
            </dt>
            <dd className="mt-1 font-mono text-sm font-bold text-white">
              {active.playerEloDelta !== null
                ? `${active.playerEloDelta >= 0 ? '+' : ''}${active.playerEloDelta}`
                : 'Unrated'}
            </dd>
          </div>
        </dl>

        {active.deathCause && (
          <div className="mt-4 flex items-center gap-2 border border-white/10 bg-[#110E16] px-4 py-2.5 text-xs text-zinc-300">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <span>Cause: {active.deathCause}</span>
          </div>
        )}

        <div className="mt-6">
          <h3 className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-400">
            Participants Breakdown
          </h3>
          {loading ? (
            <p className="mt-3 font-mono text-xs text-zinc-500">
              Loading full encounter breakdown...
            </p>
          ) : participants.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">
              Detailed per-participant logs are unavailable for this encounter summary.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#121018] font-mono uppercase tracking-wider text-zinc-400">
                  <tr>
                    <th className="px-3 py-2.5">Player</th>
                    <th className="px-3 py-2.5">Outcome</th>
                    <th className="px-3 py-2.5">Weapon</th>
                    <th className="px-3 py-2.5 text-right">Dmg Dealt</th>
                    <th className="px-3 py-2.5 text-right">Dmg Taken</th>
                    <th className="px-3 py-2.5 text-right">Healing</th>
                    <th className="px-3 py-2.5 text-right">ELO Δ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 tabular-nums">
                  {participants.map((pt) => (
                    <tr key={pt.uuid} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onNavigatePlayer(pt.uuid, pt.username)}
                          className="font-semibold text-white hover:text-purple-300"
                        >
                          {pt.username}
                        </button>
                        {pt.teamName && (
                          <span className="ml-2 text-[10px] text-zinc-500">
                            ({pt.teamName})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono uppercase">
                        <span
                          className={
                            pt.outcome === 'victory'
                              ? 'text-emerald-400'
                              : pt.outcome === 'defeat'
                                ? 'text-rose-400'
                                : 'text-zinc-300'
                          }
                        >
                          {pt.outcome}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-300">
                        {pt.weaponName || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-200">
                        {formatNullableNumber(pt.damageDealt, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-zinc-400">
                        {formatNullableNumber(pt.damageReceived, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-emerald-300">
                        {formatNullableNumber(pt.healingDone, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-white">
                        {pt.eloDelta !== null
                          ? `${pt.eloDelta >= 0 ? '+' : ''}${pt.eloDelta}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {detail && detail.notes.length > 0 && (
          <div className="mt-5 border-t border-white/10 pt-4">
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              Recorded Combat Notes
            </h4>
            <ul className="mt-2 space-y-1 text-xs text-zinc-300">
              {detail.notes.map((n, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-3 w-3 shrink-0 text-purple-400" />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
