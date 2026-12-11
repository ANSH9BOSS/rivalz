import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { CONCEPT_LIST, CONCEPT_THEMES } from '../design-system/themes/concepts';
import { useCinematicDirector } from '../engine/director/CinematicDirectorContext';
import { minecraftAssetEngine } from '../engine/minecraft/MinecraftAssetRegistry';
import { ConceptLogo3DViewport } from '../components/brand/ConceptLogo3DViewport';
import { ConceptMark } from '../components/brand/ConceptMark';
import { EditorialReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import type { ConceptId } from '../types/brand';

const CONCEPT_MINECRAFT_SPRITES: Record<ConceptId, { id: string; label: string }[]> = {
  corrupted: [
    { id: 'minecraft:obsidian', label: 'Obsidian' },
    { id: 'minecraft:crying_obsidian', label: 'Crying Obsidian' },
    { id: 'rivalz:watt/2', label: 'Watt' },
  ],
  ranked: [
    { id: 'minecraft:diamond_chestplate', label: 'Combat Kit' },
    { id: 'minecraft:emerald', label: 'Standing Tier' },
    { id: 'minecraft:netherite_sword', label: 'Duelist Blade' },
  ],
  weapons: [
    { id: 'minecraft:mace', label: 'Mace Class' },
    { id: 'minecraft:netherite_sword', label: 'Blade Class' },
    { id: 'minecraft:netherite_ingot', label: 'Forged Metal' },
  ],
};

export const ConceptDetailPage: React.FC<{ conceptId: ConceptId }> = ({
  conceptId,
}) => {
  const theme = CONCEPT_THEMES[conceptId];
  const sprites = CONCEPT_MINECRAFT_SPRITES[conceptId];
  const { activeSharedLogoHidden } = useCinematicDirector();
  const isFlightActive = activeSharedLogoHidden === conceptId;

  return (
    <div
      data-concept={conceptId}
      className="mx-auto max-w-[1360px] px-5 pt-28 pb-24 md:px-10 md:pt-36 md:pb-32"
    >
      <div className="mb-14 flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <Button variant="textLink" to="/concepts">
          <ArrowLeft size={14} />
          <span>All Concepts</span>
        </Button>

        <div className="flex items-center gap-6">
          {CONCEPT_LIST.map((item) => (
            <Button
              key={item.id}
              variant="textLink"
              to={`/concepts/${item.id}`}
              className={
                item.id === conceptId ? 'text-[#F5F4F7]' : 'text-[#76737D]'
              }
            >
              {item.id}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center gap-5">
            <div
              data-shared-target={conceptId}
              className={`shrink-0 transition-opacity duration-200 ${
                isFlightActive ? 'opacity-20' : 'opacity-100'
              }`}
            >
              <ConceptMark
                id={conceptId}
                sizeClassName="w-16 h-16 md:w-20 md:h-20"
              />
            </div>
            <div>
              <p
                className="text-sm font-medium"
                style={{ color: theme.palette.highlight }}
              >
                Concept {theme.code}
              </p>
              <EditorialReveal personality={theme.motionPersonality}>
                <h1 className="font-display text-[clamp(2.5rem,5.5vw,4.5rem)] font-bold tracking-[-0.025em] leading-[0.98] text-[#F4F2F7]">
                  {theme.name}
                </h1>
              </EditorialReveal>
            </div>
          </div>

          <p className="max-w-[50ch] text-base md:text-lg leading-relaxed text-[#A4A0AC]">
            {theme.visualDirection}
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {sprites.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-2.5 border border-white/[0.1] bg-[#0B0A10] px-3 py-2"
              >
                <img
                  src={minecraftAssetEngine.getSpriteUrl(item.id)}
                  alt={item.label}
                  width={16}
                  height={16}
                  className="pixel-art w-5 h-5 select-none"
                />
                <span className="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#C8C3D4]">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-8">
          <ConceptLogo3DViewport
            conceptId={conceptId}
            className="w-full aspect-[4/3] sm:aspect-square"
          />

          <div className="border-t border-white/[0.08] pt-6 space-y-6 text-sm">
            <div>
              <p className="text-xs text-[#726E7C]">Primary Material</p>
              <p className="mt-1.5 text-[#F4F2F7]">
                {theme.materialProfile.primaryFinish}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#726E7C]">Lighting Mood</p>
              <p className="mt-1.5 text-[#F4F2F7]">
                {theme.materialProfile.lightingMood}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#726E7C]">Palette</p>
              <div className="mt-3 flex items-center gap-2">
                {Object.values(theme.palette).map((hex) => (
                  <span
                    key={hex}
                    className="h-2 flex-1"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            </div>
          </div>

          <p className="border-t border-white/[0.08] pt-6 text-xs text-[#726E7C] leading-relaxed">
            {theme.statusNote}
          </p>
        </div>
      </div>
    </div>
  );
};
