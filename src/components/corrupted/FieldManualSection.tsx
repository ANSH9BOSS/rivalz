import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  CORRUPTED_COMMANDS,
  CORRUPTED_GUIDE_FAQ,
} from '../../data/corruptionRegistry';
import { useAudio } from '../../engine/audio/AudioContext';

export const FieldManualSection: React.FC = () => {
  const { playSfx } = useAudio();
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const copyCommand = async (cmd: string) => {
    playSfx('click');
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => {
        setCopiedCmd((cur) => (cur === cmd ? null : cur));
      }, 1600);
    } catch {
      setCopiedCmd(null);
    }
  };

  return (
    <section
      id="chapter-manual"
      aria-label="Player Command Guide"
      className="relative border-t border-white/[0.08] bg-[#050507] py-12 md:py-16"
    >
      <div className="mx-auto max-w-[1440px] px-5 md:px-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#873CFF]">
              Player Command Guide
            </p>
            <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
              Commands & Rules
            </h2>
          </div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#8E8B98]">
            Team Limit: 10 Players
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Verified Player Commands */}
          <div className="lg:col-span-7 divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {CORRUPTED_COMMANDS.map((entry) => {
              const isCopied = copiedCmd === entry.command;
              return (
                <div
                  key={entry.command}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <code className="font-mono-tech text-base font-semibold text-[#F0EDF5]">
                        {entry.command}
                      </code>
                      <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#873CFF]">
                        Player
                      </span>
                    </div>
                    <p className="text-sm text-[#A8A3B3]">{entry.summary}</p>
                    <p className="font-mono-tech text-[11px] text-[#726E7C]">
                      {entry.usageNote}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void copyCommand(entry.command)}
                    aria-label={`Copy ${entry.command}`}
                    className="self-start sm:self-center inline-flex items-center gap-2 px-3 py-1.5 border border-white/[0.12] bg-[#0B0A10] text-xs font-mono-tech text-[#F0EDF5] hover:border-[#873CFF] transition-colors shrink-0 rivalz-focus"
                  >
                    {isCopied ? (
                      <>
                        <Check size={12} className="text-[#22C55E]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} className="text-[#9A96A3]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Concise FAQ */}
          <div className="lg:col-span-5 divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {CORRUPTED_GUIDE_FAQ.map((item) => (
              <div key={item.id} className="py-4 space-y-1">
                <h3 className="font-display text-sm font-semibold text-[#F0EDF5]">
                  {item.question}
                </h3>
                <p className="text-xs md:text-sm text-[#9A96A3] leading-relaxed">
                  {item.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
