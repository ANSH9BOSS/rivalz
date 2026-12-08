import React from 'react';
import { VERIFIED_ORIGIN_RULES } from '../../data/corruptionRegistry';
import { Button } from '../ui/Button';

interface OriginSectionProps {
  onSelectSection: (sectionId: string) => void;
}

export const OriginSection: React.FC<OriginSectionProps> = ({
  onSelectSection,
}) => {
  return (
    <section
      id="chapter-origin"
      aria-label="Corrupted SMP Introduction"
      className="relative bg-[#050507] pt-24 pb-12 md:pt-28 md:pb-14 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(65% 65% at 22% 18%, rgba(135, 60, 255, 0.14) 0%, rgba(16, 16, 20, 0.25) 55%, rgba(5, 5, 7, 1) 100%)',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1440px] px-5 md:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end pb-8 border-b border-white/[0.08]">
          <div className="lg:col-span-7 space-y-4">
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#873CFF]">
              Corrupted SMP · Official Concept
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4.6vw,3.9rem)] font-bold tracking-[-0.03em] leading-[0.98] text-[#F0EDF5] uppercase">
              Nine Corruptions.
              <span className="text-[#873CFF]"> Governed by Charge.</span>
            </h1>
            <p className="max-w-[54ch] text-sm md:text-base text-[#A8A3B3] leading-relaxed">
              Every entrant binds to one of nine Corruptions starting at{' '}
              <span className="font-mono-tech text-[#F0EDF5]">-1 Watt</span>.
              Eliminations restore charge toward{' '}
              <span className="font-mono-tech text-[#22C55E]">+2 Watts</span> to
              unlock active combat execution while suppressing negative penalties.
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-wrap items-center lg:justify-end gap-3">
            <Button
              variant="primary"
              onClick={() => onSelectSection('chapter-arsenal')}
            >
              Mythical Arsenal
            </Button>
            <Button
              variant="outlined"
              onClick={() => onSelectSection('chapter-observatory')}
            >
              Explore Corruptions
            </Button>
          </div>
        </div>

        {/* Compact Three Pillars Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-7">
          {VERIFIED_ORIGIN_RULES.pillars.map((pillar) => (
            <div
              key={pillar.index}
              className="border-t border-white/[0.1] pt-3 space-y-1.5"
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono-tech text-[11px] text-[#873CFF] tabular-nums">
                  {pillar.index}
                </span>
                <h2 className="font-display text-base font-semibold text-[#F0EDF5]">
                  {pillar.title}
                </h2>
              </div>
              <p className="text-xs md:text-sm text-[#9A96A3] leading-relaxed">
                {pillar.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
