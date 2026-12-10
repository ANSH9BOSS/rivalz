import React from 'react';
import { useAudio } from '../../../engine/audio/AudioContext';
import { CORRUPTED_CHAMBERS, type CorruptedChamberDef } from '../corruptedTimelineConfig';

interface CorruptedNavRailProps {
  activeChapterIndex: number;
  onSelectChapter: (chamber: CorruptedChamberDef) => void;
  accentHex?: string;
}

export const CorruptedNavRail: React.FC<CorruptedNavRailProps> = ({
  activeChapterIndex,
  onSelectChapter,
  accentHex = '#9D4EDD',
}) => {
  const { playSfx } = useAudio();

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = CORRUPTED_CHAMBERS[(idx + 1) % CORRUPTED_CHAMBERS.length];
      onSelectChapter(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        CORRUPTED_CHAMBERS[
          (idx - 1 + CORRUPTED_CHAMBERS.length) % CORRUPTED_CHAMBERS.length
        ];
      onSelectChapter(prev);
    }
  };

  return (
    <>
      {/* Desktop Minimal Far-Left Chamber Stepper (compact width so Left 24% column has clean room) */}
      <nav
        aria-label="Corrupted SMP chambers"
        className="hidden lg:flex fixed left-3 xl:left-4 top-1/2 -translate-y-1/2 z-40 flex-col items-start gap-2.5 select-none"
      >
        <div
          aria-hidden="true"
          className="absolute left-[6px] top-2 bottom-2 w-[1px] bg-white/[0.12] pointer-events-none"
        />

        {CORRUPTED_CHAMBERS.map((ch, idx) => {
          const isActive = activeChapterIndex === idx;
          const activeColor = ch.id === 'rebirth' ? '#EAB308' : accentHex;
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
              title={`${ch.chapter} · ${ch.label}`}
              className="group relative flex items-center gap-2 py-1 pr-1 text-left transition-all duration-200 rivalz-focus"
            >
              <span className="relative z-10 flex h-3.5 w-3.5 items-center justify-center shrink-0">
                <span
                  aria-hidden="true"
                  className="block transition-all duration-300"
                  style={{
                    width: isActive ? 8 : 4,
                    height: isActive ? 8 : 4,
                    transform: 'rotate(45deg)',
                    backgroundColor: isActive ? activeColor : '#12101A',
                    border: `1px solid ${isActive ? '#F5F2F8' : 'rgba(255,255,255,0.28)'}`,
                    boxShadow: isActive ? `0 0 10px ${activeColor}` : 'none',
                  }}
                />
              </span>

              <span
                className={`font-mono-tech text-[10px] tracking-[0.12em] uppercase whitespace-nowrap transition-all duration-200 ${
                  isActive
                    ? 'text-[#F5F2F8] font-semibold opacity-100'
                    : 'text-[#8E8B98] opacity-55 group-hover:opacity-100 group-hover:text-[#F5F2F8]'
                }`}
              >
                {ch.chapter}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Compact Horizontal Chamber Bar cleanly below TopNav */}
      <nav
        aria-label="Mobile Corrupted SMP chambers"
        className="lg:hidden absolute top-[56px] inset-x-0 z-30 border-b border-white/[0.08] bg-[#050507]/95"
      >
        <div className="flex items-center justify-around px-2 h-[34px]">
          {CORRUPTED_CHAMBERS.map((ch, idx) => {
            const isActive = activeChapterIndex === idx;
            const activeColor = ch.id === 'rebirth' ? '#EAB308' : accentHex;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  playSfx('click');
                  onSelectChapter(ch);
                }}
                aria-current={isActive ? 'step' : undefined}
                className={`font-mono-tech text-[10px] tracking-[0.1em] uppercase py-1 px-1.5 border-b-2 transition-colors whitespace-nowrap ${
                  isActive ? 'text-[#F5F2F8]' : 'text-[#8E8B98] border-transparent'
                }`}
                style={{ borderColor: isActive ? activeColor : 'transparent' }}
              >
                {ch.chapter} {ch.label}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
