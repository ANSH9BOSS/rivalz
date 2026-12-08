import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CorruptionReconstructionSpec } from '../../../data/corruptedReconstructionRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';

interface CorruptionDiamondCarouselProps {
  corruptions: CorruptionReconstructionSpec[];
  activeIndex: number;
  onSelect: (index: number) => void;
}

/**
 * Restored Horizontal Diamond Socket Carousel featuring the original 24x24 pixel PNGs
 * upright inside rotated obsidian metallic diamond frames with pointer drag & wheel support.
 */
export const CorruptionDiamondCarousel: React.FC<
  CorruptionDiamondCarouselProps
> = ({ corruptions, activeIndex, onSelect }) => {
  const { playSfx } = useAudio();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; moved: boolean } | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const count = corruptions.length;

  const stepIndex = (delta: number) => {
    const next = (((activeIndex + delta) % count) + count) % count;
    onSelect(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = { x: e.clientX, moved: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    if (Math.abs(dx) > 36) {
      dragStartRef.current.moved = true;
      stepIndex(dx < 0 ? 1 : -1);
      dragStartRef.current.x = e.clientX;
    }
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  return (
    <div
      ref={trackRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="tablist"
      aria-label="Nine Corruptions Selector"
      className="relative flex items-center justify-center gap-1.5 sm:gap-2.5 select-none touch-pan-y"
    >
      <button
        type="button"
        onClick={() => {
          playSfx('click');
          stepIndex(-1);
        }}
        aria-label="Previous Corruption"
        className="w-8 h-8 flex items-center justify-center border border-white/[0.14] bg-[#09080F]/90 text-[#A8A3B3] hover:text-[#F0EDF5] hover:border-[#873CFF] transition-colors shrink-0 rivalz-focus"
      >
        <ChevronLeft size={15} />
      </button>

      <div className="flex items-center justify-center gap-2 sm:gap-3.5 px-1 sm:px-2 py-1 overflow-x-auto no-scrollbar">
        {corruptions.map((item, idx) => {
          const isSelected = idx === activeIndex;
          const isHover = hoveredIdx === idx;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-label={`Select ${item.name} Corruption`}
              onMouseEnter={() => {
                setHoveredIdx(idx);
                playSfx('hover');
              }}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => {
                if (!dragStartRef.current?.moved) {
                  playSfx('click');
                  onSelect(idx);
                }
              }}
              className="group relative flex flex-col items-center justify-center p-1.5 shrink-0 rivalz-focus"
            >
              {/* Diamond metallic socket */}
              <div
                className="relative flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 transition-transform duration-300"
                style={{
                  transform: isSelected
                    ? 'scale(1.14)'
                    : isHover
                      ? 'scale(1.06)'
                      : 'scale(0.95)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-1 rotate-45 border transition-all duration-300"
                  style={{
                    backgroundColor: isSelected ? '#141022' : '#08070D',
                    borderColor: isSelected
                      ? item.accentHex
                      : isHover
                        ? `${item.accentHex}88`
                        : 'rgba(255,255,255,0.16)',
                    boxShadow: isSelected
                      ? `0 0 16px ${item.accentHex}80, inset 0 0 10px ${item.accentHex}30`
                      : 'none',
                  }}
                />

                {/* Original 24x24 pixel icon kept completely upright */}
                <img
                  src={item.iconPath}
                  alt={item.name}
                  width={24}
                  height={24}
                  draggable={false}
                  className="pixel-art relative z-10 w-6 h-6 sm:w-7 sm:h-7 select-none"
                  style={{
                    filter: isSelected
                      ? `drop-shadow(0 0 6px ${item.accentHex})`
                      : 'saturate(0.85)',
                  }}
                />
              </div>

              {/* Active dot bar below diamond */}
              <span
                className={`mt-1 font-mono-tech text-[9px] uppercase tracking-[0.12em] whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'text-[#F0EDF5] font-semibold'
                    : 'text-[#726E7C] group-hover:text-[#A8A3B3]'
                }`}
              >
                {item.name}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          playSfx('click');
          stepIndex(1);
        }}
        aria-label="Next Corruption"
        className="w-8 h-8 flex items-center justify-center border border-white/[0.14] bg-[#09080F]/90 text-[#A8A3B3] hover:text-[#F0EDF5] hover:border-[#873CFF] transition-colors shrink-0 rivalz-focus"
      >
        <ChevronRight size={15} />
      </button>
    </div>
  );
};
