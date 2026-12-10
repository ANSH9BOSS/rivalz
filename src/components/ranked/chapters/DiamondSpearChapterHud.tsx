import React from 'react';
import { Eye, Orbit, Zap } from 'lucide-react';
import { DIAMOND_SPEAR_SPEC } from '../../../data/rankedSmpRegistry';

interface DiamondSpearChapterHudProps {
  inspectOrbitActive: boolean;
  onToggleInspectOrbit: () => void;
  inHandPreview: boolean;
  onToggleInHandPreview: () => void;
  onTriggerLungePreview: () => void;
}

export const DiamondSpearChapterHud: React.FC<DiamondSpearChapterHudProps> = ({
  inspectOrbitActive,
  onToggleInspectOrbit,
  inHandPreview,
  onToggleInHandPreview,
  onTriggerLungePreview,
}) => {
  return (
    <>
      <div className="pointer-events-none absolute top-[98px] lg:top-[82px] left-4 sm:left-6 lg:left-40 right-4 z-30">
        <div className="space-y-1.5">
          <span className="block font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#4AEDD9]">
            04 · Lunge III · Unbreakable
          </span>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#E2E6EF] uppercase leading-none">
            {DIAMOND_SPEAR_SPEC.name}
          </h1>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#8D95A5]">
            {DIAMOND_SPEAR_SPEC.traits.join(' · ')}
          </p>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-5 px-4 sm:px-8 lg:pl-44 lg:pr-12 z-30">
        <div className="pointer-events-auto mx-auto w-full max-w-[760px] flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/[0.12] font-mono-tech text-[11px] uppercase tracking-[0.14em]">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onToggleInHandPreview}
              className="flex items-center gap-1.5 text-[#8D95A5] hover:text-[#E2E6EF] transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{inHandPreview ? 'In-Hand' : 'Exhibit'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleInspectOrbit}
              data-cursor="model-rotation"
              data-cursor-accent="#4AEDD9"
              className={`flex items-center gap-1.5 transition-colors rivalz-focus ${
                inspectOrbitActive ? 'text-[#4AEDD9]' : 'text-[#8D95A5] hover:text-[#E2E6EF]'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>{inspectOrbitActive ? 'Orbit On' : 'Orbit'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onTriggerLungePreview}
            className="flex items-center gap-2 border border-[#4AEDD9]/70 px-4 py-1.5 text-[#4AEDD9] hover:bg-[#4AEDD9] hover:text-[#07080B] transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Lunge III (Visual Preview)</span>
          </button>
        </div>
      </div>
    </>
  );
};
