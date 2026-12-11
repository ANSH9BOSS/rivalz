import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CORRUPTION_ENTRIES,
  type CorruptionEntry,
} from '../../../data/corruptionRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';

interface CorruptionSelectorProps {
  activeIndex: number;
  onSelectIndex: (nextIndex: number) => void;
  onStep: (delta: -1 | 1) => void;
  accentHex: string;
}

const SLOT_SIZE_PX = 42;
const SLOT_GAP_PX = 6;

export const CorruptionSelector: React.FC<CorruptionSelectorProps> = ({
  activeIndex,
  onSelectIndex,
  onStep,
  accentHex,
}) => {
  const { playSfx } = useAudio();
  const selectedBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const safeIndex =
    ((activeIndex % CORRUPTION_ENTRIES.length) + CORRUPTION_ENTRIES.length) %
    CORRUPTION_ENTRIES.length;

  React.useEffect(() => {
    selectedBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    });
  }, [safeIndex]);

  const indicatorX = safeIndex * (SLOT_SIZE_PX + SLOT_GAP_PX);

  return (
    <div
      role="region"
      aria-label="Corruption selector"
      className="pointer-events-auto flex items-center gap-2 sm:gap-3 px-2 sm:px-3 py-1.5 bg-[#050507]/88 border border-white/[0.12] rounded-md max-w-full"
    >
      <button
        type="button"
        onClick={() => {
          playSfx('click');
          onStep(-1);
        }}
        onMouseEnter={() => playSfx('hover')}
        aria-label="Previous Corruption"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/[0.1] text-[#D2CEDD] hover:text-white hover:border-white/30 transition-colors rivalz-focus"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="relative h-[44px] flex items-center overflow-x-auto overflow-y-hidden no-scrollbar">
        <div
          className="relative flex h-[42px] items-center shrink-0"
          style={{ gap: `${SLOT_GAP_PX}px` }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 h-[42px] w-[42px] rounded border transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              transform: `translateX(${indicatorX}px)`,
              borderColor: accentHex,
              backgroundColor: `${accentHex}22`,
              boxShadow: `0 0 12px ${accentHex}44`,
            }}
          />

          {CORRUPTION_ENTRIES.map((entry: CorruptionEntry, idx: number) => {
            const isSelected = idx === safeIndex;
            return (
              <button
                key={entry.id}
                type="button"
                ref={isSelected ? selectedBtnRef : undefined}
                onClick={() => {
                  playSfx('click');
                  onSelectIndex(idx);
                }}
                onMouseEnter={() => playSfx('hover')}
                aria-label={`Select ${entry.name} Corruption`}
                aria-pressed={isSelected}
                title={entry.name}
                className="relative z-10 flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded transition-transform duration-200 hover:scale-105 rivalz-focus"
              >
                <img
                  src={entry.iconPath}
                  alt={entry.name}
                  width={24}
                  height={24}
                  draggable={false}
                  className={`w-6 h-6 object-contain pixel-art transition-opacity duration-200 ${
                    isSelected ? 'opacity-100 scale-110' : 'opacity-58 hover:opacity-95'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0.5 inset-x-2 h-[2px] rounded-full transition-opacity duration-200"
                  style={{
                    backgroundColor: accentHex,
                    opacity: isSelected ? 1 : 0,
                  }}
                />
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          playSfx('click');
          onStep(1);
        }}
        onMouseEnter={() => playSfx('hover')}
        aria-label="Next Corruption"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/[0.1] text-[#D2CEDD] hover:text-white hover:border-white/30 transition-colors rivalz-focus"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
