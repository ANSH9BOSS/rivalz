import React, { useCallback, useEffect, useState } from 'react';
import { Trophy, ArrowLeft, ArrowUpRight, MinusCircle } from 'lucide-react';
import type { ApiMeta, HallOfFameBundle } from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { formatIsoDateShort } from '../utils/security';

export const HallOfFamePage: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const [bundle, setBundle] = useState<HallOfFameBundle>({
    entries: [],
    emptyCategories: [],
  });
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadHall = useCallback(
    async (signal?: AbortSignal, bypassCache = false) => {
      setStatus('loading');
      const res = await rivalzApiClient.getHallOfFameBundle(signal, bypassCache);
      if (signal?.aborted) return;
      setMeta(res.meta);
      if (res.ok && res.data) {
        setBundle(res.data);
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);
      } else {
        setBundle({ entries: [], emptyCategories: [] });
        setStatus('unavailable');
        setErrorMsg(res.errorMessage);
      }
    },
    [],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadHall(ctrl.signal);
    return () => ctrl.abort();
  }, [loadHall]);

  return (
    <div className="min-h-screen bg-[#000000] px-4 pt-24 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="border-b border-white/10 pb-6">
          <button
            type="button"
            onClick={() => navigateWithTransition('/leaderboards')}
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
            Verified Rivalz SMP record holders — zero placeholder champions.
          </p>
        </header>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadHall(undefined, true)}
          onFixturesToggled={() => void loadHall(undefined, true)}
        />

        {bundle.entries.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {bundle.entries.map((entry) => {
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
                        {entry.seasonLabel || 'Verified Record'} ·{' '}
                        {entry.metricLabel}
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
                    ) : entry.skin ? (
                      <MinecraftHeadAvatar
                        skin={entry.skin}
                        sizePx={40}
                        alt={entry.holderName}
                      />
                    ) : null}
                  </div>

                  <div className="flex items-end justify-between border-t border-white/10 pt-4">
                    <div>
                      <div className="font-mono text-2xl font-extrabold text-white tabular-nums">
                        {entry.metricValueFormatted}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-zinc-400">
                        Held by{' '}
                        <span className="text-white">{entry.holderName}</span> ·{' '}
                        {formatIsoDateShort(entry.achievedAtIso)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateWithTransition(targetPath)}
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

        {status !== 'loading' &&
          status !== 'unavailable' &&
          bundle.emptyCategories.length > 0 && (
            <section className="space-y-3 border-t border-white/10 pt-6">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                Unclaimed Hall of Fame Categories (0 Recorded Holders)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {bundle.emptyCategories.map((cat) => (
                  <div
                    key={cat.key}
                    className="flex items-center justify-between border border-white/10 bg-[#08070B] px-4 py-3 text-xs"
                  >
                    <span className="font-tight font-medium text-zinc-300">
                      {cat.title}
                    </span>
                    <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                      <MinusCircle className="h-3.5 w-3.5" />
                      Empty
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
      </div>
    </div>
  );
};
