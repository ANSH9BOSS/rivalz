import React from 'react';
import {
  ARCHIVE_COUNT,
  type CorruptionArchiveItem,
} from './corruptionArchiveMath';
import { useAudio } from '../../../engine/audio/AudioContext';

interface ArchiveRulerProps {
  corruptions: CorruptionArchiveItem[];
  activeIndex: number;
  disabled?: boolean;
  diamondRef: React.RefObject<HTMLDivElement | null>;
  onSelect: (index: number) => void;
}

/**
 * 9-Position Corruption Archive Navigation Ruler (§14):
 * - Thin horizontal baseline
 * - 9 major markers carrying original 24x24 Minecraft Corruption icons
 * - Intermediate decorative sub-ticks
 * - Continuous 60 FPS diamond indicator synchronized directly with archive position s
 */
export const ArchiveRuler: React.FC<ArchiveRulerProps> = ({
  corruptions,
  activeIndex,
  disabled = false,
  diamondRef,
  onSelect,
}) => {
  const { playSfx } = useAudio();
  const active = corruptions[activeIndex] ?? corruptions[0];

  return (
    <div
      role="tablist"
      aria-label="Corruption Archive Ruler"
      className={`relative mx-auto w-full max-w-[920px] select-none px-2 pt-3 pb-1 transition-opacity duration-300 ${
        disabled ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Continuous horizontal ruler track */}
      <div className="relative h-10 flex items-center">
        {/* Baseline hairline */}
        <div
          aria-hidden="true"
          className="absolute left-[4%] right-[4%] top-1/2 -translate-y-1/2 h-[1px] bg-white/[0.12]"
        />

        {/* Intermediate decorative ticks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[4%] right-[4%] top-1/2 -translate-y-1/2 flex justify-between"
        >
          {Array.from({ length: (ARCHIVE_COUNT - 1) * 4 + 1 }).map((_, tickIdx) => {
            const isMajor = tickIdx % 4 === 0;
            return (
              <span
                key={tickIdx}
                className={
                  isMajor
                    ? 'h-2.5 w-[1px] bg-white/[0.22]'
                    : 'h-1 w-[1px] bg-white/[0.09]'
                }
              />
            );
          })}
        </div>

        {/* Continuous gliding diamond selection indicator */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[4%] right-[4%] top-1/2 -translate-y-1/2 z-20"
        >
          <div
            ref={diamondRef}
            className="absolute top-1/2 -translate-y-1/2 -ml-[7px] w-[14px] h-[14px] will-change-transform"
            style={{ left: `${(activeIndex / (ARCHIVE_COUNT - 1)) * 100}%` }}
          >
            <span
              className="block w-full h-full rotate-45 border-[1.5px] transition-colors duration-300"
              style={{
                borderColor: active.accentHex,
                backgroundColor: '#050507',
                boxShadow: `0 0 12px ${active.accentHex}99`,
              }}
            />
          </div>
        </div>

        {/* 9 Major Markers with Original Pixel Icons */}
        <div className="relative z-10 flex w-full items-center justify-between px-[1%]">
          {corruptions.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`Jump to ${item.name}`}
                onMouseEnter={() => playSfx('hover')}
                onClick={() => {
                  playSfx('click');
                  onSelect(idx);
                }}
                className="group relative flex h-10 w-10 sm:w-12 items-center justify-center focus-visible:outline-none rivalz-focus"
              >
                <span
                  className={`relative flex items-center justify-center transition-transform duration-200 ${
                    isSelected
                      ? '-translate-y-3.5 scale-110'
                      : '-translate-y-3 group-hover:-translate-y-3.5 group-hover:scale-105'
                  }`}
                >
                  <img
                    src={item.texturePath}
                    alt={item.name}
                    width={24}
                    height={24}
                    draggable={false}
                    className="pixel-art h-5 w-5 sm:h-6 sm:w-6 select-none transition-all duration-200"
                    style={{
                      opacity: isSelected ? 1 : 0.62,
                      filter: isSelected
                        ? `drop-shadow(0 0 8px ${item.accentHex})`
                        : 'saturate(0.8)',
                    }}
                  />
                </span>

                {/* Subtle label visible on active or hover */}
                <span
                  className={`pointer-events-none absolute -bottom-3 font-tight text-[9px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap transition-all duration-200 ${
                    isSelected
                      ? 'opacity-100 text-[#F1EEF5]'
                      : 'opacity-0 group-hover:opacity-85 text-[#8D8996]'
                  }`}
                >
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
