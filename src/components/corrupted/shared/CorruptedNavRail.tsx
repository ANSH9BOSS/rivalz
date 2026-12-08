import React from 'react';
import { useAudio } from '../../../engine/audio/AudioContext';

export interface CorruptedNavItem {
  id: string;
  label: string;
}

export const CORRUPTED_PRIMARY_NAV: CorruptedNavItem[] = [
  { id: 'chapter-origin', label: 'Overview' },
  { id: 'chapter-observatory', label: 'Corruptions' },
  { id: 'chapter-watt-engine', label: 'Watt Reactor' },
  { id: 'chapter-arsenal', label: 'Mythical Arsenal' },
  { id: 'chapter-crafting', label: 'Crafting & Rebirth' },
  { id: 'chapter-manual', label: 'Command Guide' },
];

interface CorruptedNavRailProps {
  activeSectionId: string;
  onSelectSection: (sectionId: string) => void;
  accentHex?: string;
}

export const CorruptedNavRail: React.FC<CorruptedNavRailProps> = ({
  activeSectionId,
  onSelectSection,
  accentHex = '#873CFF',
}) => {
  const { playSfx } = useAudio();

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next =
        CORRUPTED_PRIMARY_NAV[(idx + 1) % CORRUPTED_PRIMARY_NAV.length];
      onSelectSection(next.id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        CORRUPTED_PRIMARY_NAV[
          (idx - 1 + CORRUPTED_PRIMARY_NAV.length) % CORRUPTED_PRIMARY_NAV.length
        ];
      onSelectSection(prev.id);
    }
  };

  return (
    <>
      <nav
        aria-label="Corrupted SMP sections"
        className="fixed left-4 xl:left-6 top-1/2 -translate-y-1/2 z-40 hidden 2xl:flex flex-col items-start gap-2.5 select-none"
      >
        <div
          aria-hidden="true"
          className="absolute left-[7px] top-2 bottom-2 w-[1px] bg-gradient-to-b from-transparent via-white/[0.14] to-transparent pointer-events-none"
        />

        {CORRUPTED_PRIMARY_NAV.map((item, idx) => {
          const isActive = activeSectionId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playSfx('click');
                onSelectSection(item.id);
              }}
              onMouseEnter={() => playSfx('hover')}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              aria-current={isActive ? 'location' : undefined}
              aria-label={`Jump to ${item.label}`}
              className="group relative flex items-center gap-3 py-1 pr-3 text-left transition-all duration-200 rivalz-focus"
            >
              <span className="relative z-10 flex h-4 w-4 items-center justify-center shrink-0">
                <span
                  aria-hidden="true"
                  className="block transition-all duration-300"
                  style={{
                    width: isActive ? 9 : 5,
                    height: isActive ? 9 : 5,
                    transform: isActive
                      ? 'rotate(45deg) scale(1)'
                      : 'rotate(45deg) scale(0.85)',
                    backgroundColor: isActive ? accentHex : '#14121C',
                    border: `1.25px solid ${isActive ? '#F0EDF5' : 'rgba(255,255,255,0.28)'}`,
                    boxShadow: isActive ? `0 0 12px ${accentHex}` : 'none',
                  }}
                />
              </span>

              <span
                className={`font-mono-tech text-[10px] tracking-[0.16em] uppercase whitespace-nowrap transition-all duration-200 ${
                  isActive
                    ? 'text-[#F0EDF5] font-semibold opacity-100 translate-x-0.5'
                    : 'text-[#8E8B98] opacity-65 group-hover:opacity-100 group-hover:text-[#F0EDF5] group-hover:translate-x-0.5'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Compact Horizontal Selector */}
      <div className="2xl:hidden sticky top-[60px] z-30 border-b border-white/[0.08] bg-[#050507]/95">
        <div className="flex items-center overflow-x-auto no-scrollbar px-4 py-2.5 gap-4">
          {CORRUPTED_PRIMARY_NAV.map((item) => {
            const isActive = activeSectionId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playSfx('click');
                  onSelectSection(item.id);
                }}
                aria-current={isActive ? 'location' : undefined}
                className={`shrink-0 flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.12em] whitespace-nowrap py-0.5 border-b transition-colors ${
                  isActive
                    ? 'text-[#F0EDF5]'
                    : 'text-[#726E7C] border-transparent hover:text-[#9A96A3]'
                }`}
                style={{ borderColor: isActive ? accentHex : 'transparent' }}
              >
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-1.5 rotate-45"
                  style={{
                    backgroundColor: isActive ? accentHex : 'rgba(255,255,255,0.2)',
                  }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
