import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowLeft, GitCompare, Trophy } from 'lucide-react';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useAudio } from '../engine/audio/AudioContext';
import { sanitizeDisplayText } from '../utils/security';
import { setRouteSeo } from '../utils/seo';

export const NotFoundPage: React.FC = () => {
  const location = useLocation();
  const { navigateWithTransition } = useRouteTransition();
  const { playSfx } = useAudio();

  const safePath = sanitizeDisplayText(location.pathname || '/', '/', 96);

  useEffect(() => {
    setRouteSeo({
      title: '404 — Route Not Indexed — RivalzSmp',
      description:
        'The requested RivalzSmp destination could not be found. Return to Rivalz Dominion or Rivalz Nexus.',
      canonicalPath: '/',
    });
  }, []);

  return (
    <div className="relative flex min-h-[100dvh] w-full items-center justify-center bg-[#000000] px-5 pt-[calc(84px+var(--safe-top))] pb-[max(3rem,var(--safe-bottom))] text-[#F4F2F7]">
      <div className="mx-auto w-full max-w-2xl border border-white/[0.12] bg-[#050408] p-7 sm:p-10">
        <div className="font-mono text-[10px] uppercase tracking-[0.26em] text-[#A855F7]">
          Rivalz Core · Navigation Fault
        </div>

        <div className="mt-4 flex items-baseline gap-4">
          <span className="font-display text-6xl font-extrabold leading-none tracking-[-0.05em] text-white tabular-nums sm:text-7xl">
            404
          </span>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#726E7C]">
            Route Not Indexed
          </span>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#A4A0AC]">
          No public endpoint or showcase matches{' '}
          <span className="font-mono text-white">{safePath}</span>. Choose a verified Rivalz destination below.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              playSfx('click');
              navigateWithTransition('/');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 border border-white/25 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-[#8429E8] hover:bg-[#8429E8]/15"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#A855F7]" />
            <span>Return Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              navigateWithTransition('/leaderboards');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D5D1DF] transition-colors hover:border-[#8429E8] hover:text-white"
          >
            <Trophy className="h-3.5 w-3.5 text-[#F2BC45]" />
            <span>Leaderboards</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              navigateWithTransition('/compare');
            }}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/55 bg-[#8429E8]/12 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-[#A855F7] hover:bg-[#8429E8]/25"
          >
            <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
            <span>Compare Players &amp; Teams</span>
          </button>
        </div>
      </div>
    </div>
  );
};
