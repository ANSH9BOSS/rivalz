import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, GitCompare, MinusCircle } from 'lucide-react';
import type { ApiMeta, HallOfFameBundle, HallOfFameEntry } from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { ConceptMark } from '../components/brand/ConceptMark';
import { MinecraftBannerView } from '../components/minecraft/MinecraftBannerView';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { PlayerCharacter3DCanvas } from '../components/minecraft/PlayerCharacter3DCanvas';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { formatIsoDateShort } from '../utils/security';

export const HallOfFamePage: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const [bundle, setBundle] = useState<HallOfFameBundle>({
    entries: [],
    emptyCategories: [],
  });
  const [selectedIndex, setSelectedIndex] = useState(0);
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
        setSelectedIndex(0);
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

  const handleCompareTarget = (kind: 'players' | 'teams', id: string) => {
    const prev = preservedStateRef.current;
    if (
      prev.compareMode === kind &&
      prev.compareLeftId &&
      prev.compareLeftId.toLowerCase() !== id.toLowerCase()
    ) {
      const left = prev.compareLeftId;
      updatePreservedState({ compareRightId: id });
      navigateWithTransition(
        `/compare?mode=${kind}&a=${encodeURIComponent(left)}&b=${encodeURIComponent(id)}`,
      );
    } else {
      updatePreservedState({ compareMode: kind, compareLeftId: id, compareRightId: '' });
      navigateWithTransition(`/compare?mode=${kind}&a=${encodeURIComponent(id)}`);
    }
  };

  const featured: HallOfFameEntry | null =
    bundle.entries[selectedIndex] ?? bundle.entries[0] ?? null;

  return (
    <div className="min-h-screen bg-[#07060A] px-4 pt-24 pb-20 text-[#F5F3F8] sm:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-col gap-6 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <button
              type="button"
              onClick={() => navigateWithTransition('/leaderboards')}
              className="mb-3 inline-flex min-h-[44px] items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[#8E8B98] transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dominion
            </button>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#F2BC45]">
              Rivalz Core · Verified Historical Archive
            </p>
            <h1 className="mt-1.5 flex items-center gap-3 font-minecraft text-4xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
              <ConceptMark id="ranked" sizeClassName="w-9 h-9 shrink-0" />
              Hall of Fame &amp; Records
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[#8E8B98]">
              Verified Rivalz SMP record holders. Empty categories remain unclaimed until recorded by Rivalz Core.
            </p>
          </div>

          <div
            aria-hidden="true"
            className="relative hidden h-28 w-28 shrink-0 items-center justify-center sm:flex"
          >
            <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(242,188,69,0.22)_0%,transparent_70%)]" />
            <img
              src="/assets/aistudio/image_4d91798e.png"
              alt=""
              width={112}
              height={112}
              className="relative h-24 w-24 object-contain mix-blend-screen select-none"
            />
          </div>
        </header>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadHall(undefined, true)}
          onFixturesToggled={() => void loadHall(undefined, true)}
        />

        {/* Featured 3D / Banner Spotlight for selected verified holder */}
        {featured && (
          <section className="relative overflow-hidden border border-white/10 bg-[#040308] p-6 sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 right-6 h-52 w-52 opacity-25"
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle,rgba(242,188,69,0.28)_0%,transparent_72%)]" />
              <img
                src="/assets/aistudio/image_4d91798e.png"
                alt=""
                className="h-full w-full object-contain mix-blend-screen select-none"
              />
            </div>

            <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                {featured.skin ? (
                  <PlayerCharacter3DCanvas
                    skin={featured.skin}
                    pose="standing_idle"
                    accentHex="#F2BC45"
                    lightingPreset="monarch"
                    heightClassName="h-[300px] sm:h-[340px]"
                  />
                ) : featured.banner ? (
                  <div className="flex h-[280px] flex-col items-center justify-center border border-white/10 bg-[#07060B]">
                    <MinecraftBannerView
                      banner={featured.banner}
                      alt={`${featured.holderName} banner`}
                      widthPx={64}
                      heightPx={128}
                    />
                  </div>
                ) : (
                  <div className="relative flex h-[260px] flex-col items-center justify-center border border-white/10 bg-[#07060B] p-6">
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(242,188,69,0.16)_0%,transparent_65%)]" />
                    <img
                      src="/assets/aistudio/image_4d91798e.png"
                      alt="Rivalz Golden Trophy"
                      className="relative h-28 w-28 object-contain mix-blend-screen select-none"
                    />
                    <span className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-[#726E7C]">
                      Verified Archive Holder
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-4 lg:col-span-7">
                <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#F2BC45]">
                  {featured.seasonLabel || 'Verified Record'} · {featured.metricLabel}
                </div>
                <h2 className="font-display text-3xl font-bold uppercase tracking-tight text-white sm:text-5xl">
                  {featured.title}
                </h2>
                <div className="border-y border-white/10 py-4">
                  <div className="font-mono text-4xl font-extrabold text-[#F2BC45] tabular-nums sm:text-5xl">
                    {featured.metricValueFormatted}
                  </div>
                  <div className="mt-1 font-mono text-xs text-[#A4A0AC]">
                    Held by{' '}
                    <span className="font-semibold text-white">
                      {featured.holderName}
                    </span>{' '}
                    · Recorded {formatIsoDateShort(featured.achievedAtIso)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithTransition(
                        featured.holderKind === 'team'
                          ? `/teams/${encodeURIComponent(featured.holderId)}`
                          : `/players/${encodeURIComponent(featured.holderId)}`,
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 border border-[#F2BC45]/50 bg-[#F2BC45]/10 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#F2BC45]/20"
                  >
                    Open Full Profile
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCompareTarget(
                        featured.holderKind === 'team' ? 'teams' : 'players',
                        featured.holderId,
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#08070B] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
                  >
                    <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
                    Compare
                  </button>
                  {featured.source && (
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                      Source: {featured.source}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {bundle.entries.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {bundle.entries.map((entry, idx) => {
              const targetPath =
                entry.holderKind === 'team'
                  ? `/teams/${encodeURIComponent(entry.holderId)}`
                  : `/players/${encodeURIComponent(entry.holderId)}`;
              const isSelected = idx === selectedIndex;
              return (
                <article
                  key={`${entry.categoryKey}-${entry.holderId}`}
                  onClick={() => setSelectedIndex(idx)}
                  className={`flex cursor-pointer flex-col justify-between gap-4 border p-5 transition-colors ${
                    isSelected
                      ? 'border-[#F2BC45]/55 bg-[#0B0912]'
                      : 'border-white/10 bg-[#050408] hover:border-white/25'
                  }`}
                  style={{
                    borderTop: `2px solid ${isSelected ? '#F2BC45' : 'rgba(242,188,69,0.45)'}`,
                  }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#F2BC45]">
                        {entry.seasonLabel || 'Verified Record'} ·{' '}
                        {entry.metricLabel}
                      </div>
                      <h3 className="mt-1 font-display text-xl font-bold uppercase tracking-tight text-white">
                        {entry.title}
                      </h3>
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

                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-white/10 pt-4">
                    <div>
                      <div className="font-mono text-2xl font-extrabold text-white tabular-nums">
                        {entry.metricValueFormatted}
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-[#8E8B98]">
                        Held by{' '}
                        <span className="text-white">{entry.holderName}</span> ·{' '}
                        {formatIsoDateShort(entry.achievedAtIso)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCompareTarget(
                            entry.holderKind === 'team' ? 'teams' : 'players',
                            entry.holderId,
                          );
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 border border-white/15 bg-[#09080E] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#C8C4D0] transition-colors hover:border-[#8429E8] hover:text-white"
                      >
                        <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
                        Compare
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigateWithTransition(targetPath);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 border border-[#8429E8]/40 bg-[#8429E8]/15 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#8429E8]/30"
                      >
                        Inspect
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {status !== 'loading' &&
          status !== 'unavailable' &&
          bundle.entries.length === 0 &&
          bundle.emptyCategories.length === 0 && (
            <div className="relative flex flex-col items-center justify-center gap-4 border border-white/10 bg-[#050408] p-12 text-center">
              <div className="pointer-events-none relative flex h-28 w-28 items-center justify-center">
                <div className="absolute inset-0 bg-[radial-gradient(circle,rgba(242,188,69,0.22)_0%,transparent_70%)]" />
                <img
                  src="/assets/aistudio/image_4d91798e.png"
                  alt="Rivalz Golden Trophy"
                  className="relative h-24 w-24 object-contain mix-blend-screen select-none"
                />
              </div>
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#8E8B98]">
                0 Hall of Fame records recorded yet on Rivalz Core.
              </p>
            </div>
          )}

        {status !== 'loading' &&
          status !== 'unavailable' &&
          bundle.emptyCategories.length > 0 && (
            <section className="space-y-3 border-t border-white/10 pt-6">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#726E7C]">
                Unclaimed Hall of Fame Categories (0 Recorded Holders)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {bundle.emptyCategories.map((cat) => (
                  <div
                    key={cat.key}
                    className="flex items-center justify-between border border-white/10 bg-[#050408] px-4 py-3 text-xs"
                  >
                    <span className="font-medium text-[#D4D0DE]">
                      {cat.title}
                    </span>
                    <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#726E7C]">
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
