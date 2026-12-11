import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, ArrowLeft, ArrowUpRight, User } from 'lucide-react';
import type { ApiMeta, HallOfFameEntry } from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { formatIsoDateShort } from '../utils/security';

export const HallOfFamePage: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const [entries, setEntries] = useState<HallOfFameEntry[]>([]);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'stale' | 'unavailable'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadHall = useCallback(async (signal?: AbortSignal) => {
    setStatus('loading');
    const res = await rivalzApiClient.getHallOfFame(signal);
    if (signal?.aborted) return;
    setMeta(res.meta);
    if (res.ok && res.data) {
      setEntries(res.data);
      setStatus(res.status === 'stale' ? 'stale' : 'ready');
      setErrorMsg(res.errorMessage);
    } else {
      setEntries([]);
      setStatus('unavailable');
      setErrorMsg(res.errorMessage);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    void loadHall(ctrl.signal);
    return () => ctrl.abort();
  }, [loadHall]);

  return (
    <div className="min-h-screen bg-[#06050A] px-4 pt-24 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-white/10 pb-6">
          <button
            type="button"
            onClick={() =>
              navigateWithTransition('/leaderboards')
            }
            className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dominion
          </button>
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-amber-300">
            Rivalz Core · Verified Historical Archive
          </p>
          <h1 className="mt-1.5 flex items-center gap-3 font-tight text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            <Trophy className="h-7 w-7 text-amber-400" />
            HALL OF FAME & RECORDS
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Verified Rivalz SMP record holders, peak seasonal champions, and sovereign milestones.
          </p>
        </header>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadHall()}
          onFixturesToggled={() => void loadHall()}
        />

        {entries.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {entries.map((entry) => {
              const targetPath =
                entry.holderKind === 'team'
                  ? `/teams/${encodeURIComponent(entry.holderId)}`
                  : `/players/${encodeURIComponent(entry.holderId)}`;
              return (
                <article
                  key={`${entry.categoryKey}-${entry.holderId}`}
                  className="flex flex-col justify-between gap-4 border border-white/15 bg-[#0A090F] p-5"
                  style={{ borderTop: '2px solid #F2BC45' }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-300">
                        {entry.seasonLabel || 'Verified Record'} · {entry.metricLabel}
                      </div>
                      <h2 className="mt-1 font-tight text-xl font-bold text-white">
                        {entry.title}
                      </h2>
                    </div>
                    {entry.banner ? (
                      <MinecraftBannerView
                        banner={entry.banner}
                        alt={`${entry.holderName} banner`}
                        widthPx={22}
                        heightPx={44}
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center border border-white/15 bg-[#15121D]">
                        <User className="h-4 w-4 text-amber-300" />
                      </div>
                    )}
                  </div>

                  <div className="flex items-end justify-between border-t border-white/10 pt-4">
                    <div>
                      <div className="font-mono text-2xl font-extrabold text-white tabular-nums">
                        {entry.metricValueFormatted}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-zinc-400">
                        Held by <span className="text-white">{entry.holderName}</span> ·{' '}
                        {formatIsoDateShort(entry.achievedAtIso)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        navigateWithTransition(targetPath)
                      }
                      className="flex items-center gap-1 border border-purple-500/40 bg-purple-950/35 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-white hover:bg-purple-800/40"
                    >
                      Inspect
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
