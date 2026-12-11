import React from 'react';
import { RANKED_CHAPTERS, type RankedChapterDef } from '../../../data/rankedSmpRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';

interface RankedNavRailProps {
  activeChapterIndex: number;
  visible?: boolean;
  accentHex?: string;
  onSelectChapter: (chapter: RankedChapterDef) => void;
}

export const RankedNavRail: React.FC<RankedNavRailProps> = ({
  activeChapterIndex,
  visible = true,
  accentHex = '#F2BC45',
  onSelectChapter,
}) => {
  const { playSfx } = useAudio();

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      onSelectChapter(RANKED_CHAPTERS[(idx + 1) % RANKED_CHAPTERS.length]);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      onSelectChapter(
        RANKED_CHAPTERS[(idx - 1 + RANKED_CHAPTERS.length) % RANKED_CHAPTERS.length],
      );
    }
  };

  return (
    <>
      {/* Desktop Minimal Vertical Chapter Navigator (01..05) matching CorruptedNavRail */}
      <nav
        aria-label="Ranked SMP chapters"
        className={`hidden lg:flex fixed left-4 xl:left-6 top-1/2 -translate-y-1/2 z-40 flex-col items-start gap-2.5 select-none transition-opacity duration-300 ${
          visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute left-[6px] top-2 bottom-2 w-[1px] bg-white/[0.12] pointer-events-none"
        />

        {RANKED_CHAPTERS.map((ch, idx) => {
          const isActive = activeChapterIndex === idx;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                playSfx('click');
                onSelectChapter(ch);
              }}
              onMouseEnter={() => playSfx('hover')}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              aria-current={isActive ? 'step' : undefined}
              aria-label={`Jump to chapter ${ch.chapter}: ${ch.label}`}
              className="group relative flex items-center gap-2 py-1 pr-1.5 text-left transition-all duration-200 rivalz-focus"
            >
              <span className="relative z-10 flex h-3.5 w-3.5 items-center justify-center shrink-0">
                <span
                  aria-hidden="true"
                  className="block transition-all duration-300"
                  style={{
                    width: isActive ? 8 : 4,
                    height: isActive ? 8 : 4,
                    transform: 'rotate(45deg)',
                    backgroundColor: isActive ? accentHex : '#111319',
                    border: `1px solid ${isActive ? '#E2E6EF' : 'rgba(226,230,239,0.28)'}`,
                    boxShadow: isActive ? `0 0 10px ${accentHex}` : 'none',
                  }}
                />
              </span>

              <span
                className={`font-mono-tech text-[10px] tracking-[0.12em] uppercase whitespace-nowrap shrink-0 transition-all duration-200 ${
                  isActive
                    ? 'text-[#E2E6EF] font-semibold opacity-100'
                    : 'text-[#8D95A5] opacity-60 group-hover:opacity-100 group-hover:text-[#E2E6EF]'
                }`}
              >
                {ch.chapter} · {ch.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Compact Horizontal Chapter Strip cleanly below TopNav */}
      <nav
        aria-label="Mobile Ranked SMP chapters"
        className={`lg:hidden absolute top-[56px] inset-x-0 z-30 border-b border-white/[0.08] bg-[#050507]/90 backdrop-blur-sm overflow-x-auto overflow-y-hidden no-scrollbar transition-opacity duration-300 ${
          visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-start sm:justify-around px-3 h-[34px] gap-3 min-w-max">
          {RANKED_CHAPTERS.map((ch, idx) => {
            const isActive = activeChapterIndex === idx;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  playSfx('click');
                  onSelectChapter(ch);
                }}
                aria-current={isActive ? 'step' : undefined}
                className={`font-mono-tech text-[10px] tracking-[0.1em] uppercase py-1 px-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive ? 'text-[#E2E6EF]' : 'text-[#8D95A5] border-transparent'
                }`}
                style={{ borderColor: isActive ? accentHex : 'transparent' }}
              >
                {ch.chapter} {ch.shortLabel}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
