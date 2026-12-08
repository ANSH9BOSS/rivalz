import React, { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import {
  REBIRTH_ASSET,
  VERIFIED_CRAFTING_RECIPES,
  type VerifiedRecipeId,
} from '../../data/corruptionRegistry';
import { useAudio } from '../../engine/audio/AudioContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import {
  MINECRAFT_INGREDIENTS,
  type MinecraftIngredientId,
} from '../../engine/minecraft/ProceduralItemSprites';

/**
 * Combined Compact Crafting & Rebirth Section.
 * Displays the floating golden Rebirth artifact (strictly its verified purpose:
 * changing Corruption) alongside an interactive 3x3 Minecraft crafting table for
 * the verified Watt and Rebirth recipes (zero emoji icons, pixel crisp).
 */
export const CraftingGridSection: React.FC = () => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();

  const [selectedRecipeId, setSelectedRecipeId] =
    useState<VerifiedRecipeId>('watt');
  const [hoveredSlotIndex, setHoveredSlotIndex] = useState<number | null>(null);
  const [craftPulse, setCraftPulse] = useState(false);
  const [rebirthPulse, setRebirthPulse] = useState(false);

  const activeRecipe =
    VERIFIED_CRAFTING_RECIPES.find((r) => r.id === selectedRecipeId) ??
    VERIFIED_CRAFTING_RECIPES[0];

  const hoveredItem =
    hoveredSlotIndex !== null
      ? MINECRAFT_INGREDIENTS[activeRecipe.matrix[hoveredSlotIndex]]
      : null;

  const triggerCraftAnimation = () => {
    playSfx('transition');
    setCraftPulse(true);
    window.setTimeout(() => setCraftPulse(false), 750);
  };

  const triggerRebirthPulse = () => {
    playSfx('transition');
    setRebirthPulse(true);
    window.setTimeout(() => setRebirthPulse(false), 1100);
  };

  return (
    <section
      id="chapter-crafting"
      aria-label="Crafting and Rebirth Artifact"
      className="relative border-t border-white/[0.08] bg-[#050507] py-12 md:py-16"
    >
      <div className="mx-auto max-w-[1440px] px-5 md:px-10 space-y-6">
        {/* Section Header + Recipe Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#EAB308]">
              Crafting & Rebirth
            </p>
            <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
              Verified Survival Recipes
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Select crafting recipe"
            className="flex items-center gap-2"
          >
            {VERIFIED_CRAFTING_RECIPES.map((recipe) => {
              const selected = recipe.id === selectedRecipeId;
              return (
                <button
                  key={recipe.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => {
                    playSfx('click');
                    setSelectedRecipeId(recipe.id);
                    setHoveredSlotIndex(null);
                  }}
                  className={`px-4 py-2 text-xs font-mono-tech uppercase tracking-[0.14em] border transition-colors rivalz-focus ${
                    selected
                      ? 'bg-[#12101A] text-[#F0EDF5]'
                      : 'bg-[#08070D] text-[#9A96A3] border-white/[0.12] hover:text-[#F0EDF5] hover:border-white/[0.25]'
                  }`}
                  style={{
                    borderColor: selected ? recipe.accentHex : undefined,
                  }}
                >
                  {recipe.name} Recipe
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Column Combined Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT: Interactive 3x3 Minecraft Crafting Engine */}
          <div className="lg:col-span-7 border border-white/[0.1] bg-[#0A090F] p-5 md:p-7 flex flex-col justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8">
              {/* 3x3 Grid */}
              <div
                className="grid grid-cols-3 gap-2 p-3 border border-white/[0.12] bg-[#050507]"
                aria-label={`${activeRecipe.name} 3 by 3 crafting grid`}
              >
                {activeRecipe.matrix.map((ingredientId: MinecraftIngredientId, idx) => {
                  const meta = MINECRAFT_INGREDIENTS[ingredientId];
                  const isHovered = hoveredSlotIndex === idx;
                  return (
                    <button
                      key={`${activeRecipe.id}-${idx}`}
                      type="button"
                      onMouseEnter={() => {
                        setHoveredSlotIndex(idx);
                        playSfx('hover');
                      }}
                      onMouseLeave={() => setHoveredSlotIndex(null)}
                      onFocus={() => setHoveredSlotIndex(idx)}
                      onBlur={() => setHoveredSlotIndex(null)}
                      aria-label={`Slot ${idx + 1}: ${meta.name}`}
                      className={`group relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center border transition-colors rivalz-focus ${
                        isHovered
                          ? 'bg-[#191624] border-[#873CFF]'
                          : 'bg-[#0F0E15] border-white/[0.14]'
                      }`}
                    >
                      <img
                        src={meta.spriteDataUrl}
                        alt={meta.name}
                        width={16}
                        height={16}
                        draggable={false}
                        className="pixel-art w-9 h-9 sm:w-10 sm:h-10 select-none"
                        style={
                          meta.enchantedGlint
                            ? {
                                filter:
                                  'drop-shadow(0 0 8px rgba(192, 132, 252, 0.7))',
                              }
                            : undefined
                        }
                      />

                      {isHovered && (
                        <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap border border-[#873CFF]/70 bg-[#050507] px-2.5 py-1 font-mono-tech text-[10px] text-[#F0EDF5] shadow-lg">
                          {meta.name}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <ArrowRight
                size={20}
                className="text-[#8E8B98] rotate-90 sm:rotate-0 shrink-0"
                aria-hidden="true"
              />

              {/* Output Slot */}
              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={triggerCraftAnimation}
                  aria-label={`Craft ${activeRecipe.name} preview`}
                  className="group relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center border bg-[#050507] transition-transform active:scale-95 rivalz-focus"
                  style={{
                    borderColor: activeRecipe.accentHex,
                    boxShadow: craftPulse
                      ? `0 0 28px ${activeRecipe.accentHex}99`
                      : `0 0 12px ${activeRecipe.accentHex}26`,
                  }}
                >
                  <img
                    src={activeRecipe.outputIconPath}
                    alt={activeRecipe.outputAlt}
                    width={32}
                    height={32}
                    className={`pixel-art w-12 h-12 sm:w-14 sm:h-14 select-none transition-transform duration-300 ${
                      craftPulse && !capabilities.reducedMotion
                        ? 'scale-115'
                        : 'group-hover:scale-105'
                    }`}
                  />
                </button>
                <span className="font-mono-tech text-xs uppercase tracking-[0.14em] text-[#F0EDF5]">
                  {activeRecipe.name}
                </span>
              </div>
            </div>

            {/* Ingredient Quantity Breakdown + Hovered Item Detail */}
            <div className="border-t border-white/[0.08] pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {activeRecipe.ingredientsSummary.map((entry) => {
                  const meta = MINECRAFT_INGREDIENTS[entry.id];
                  return (
                    <div
                      key={entry.id}
                      className="inline-flex items-center gap-2 border border-white/[0.1] bg-[#050507] px-2.5 py-1.5"
                    >
                      <img
                        src={meta.spriteDataUrl}
                        alt={meta.name}
                        width={16}
                        height={16}
                        className="pixel-art w-4 h-4 select-none"
                      />
                      <span className="font-mono-tech text-[11px] text-[#E2DFEB] tabular-nums">
                        {entry.quantity}× {meta.name}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="font-mono-tech text-[11px] text-[#8E8B98]">
                {hoveredItem ? hoveredItem.itemId : activeRecipe.note}
              </p>
            </div>
          </div>

          {/* RIGHT: Compact Rebirth Artifact Chamber */}
          <div
            id="chapter-rebirth"
            className="lg:col-span-5 border border-[#EAB308]/30 bg-[#0A090F] p-5 md:p-7 flex flex-col justify-between gap-5"
          >
            <div className="flex items-center gap-5">
              <div
                onClick={triggerRebirthPulse}
                className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 border border-[#EAB308]/45 bg-[#050507] flex items-center justify-center cursor-pointer"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2 rounded-full transition-opacity duration-500"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(234,179,8,0.34) 0%, transparent 72%)',
                    opacity: rebirthPulse ? 1 : 0.45,
                  }}
                />
                <img
                  src={REBIRTH_ASSET.iconPath}
                  alt={REBIRTH_ASSET.name}
                  width={32}
                  height={32}
                  className={`pixel-art relative z-10 w-16 h-16 select-none transition-transform duration-500 ${
                    rebirthPulse && !capabilities.reducedMotion ? 'scale-110' : ''
                  }`}
                  style={{
                    filter: 'drop-shadow(0 0 14px rgba(234, 179, 8, 0.5))',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#EAB308]">
                  Renewal Artifact
                </p>
                <h3 className="font-display text-2xl font-bold text-[#F0EDF5]">
                  {REBIRTH_ASSET.name}
                </h3>
                <p className="text-sm text-[#A8A3B3] leading-relaxed">
                  {REBIRTH_ASSET.verifiedSummary}
                </p>
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-4 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedRecipeId('rebirth');
                  triggerRebirthPulse();
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono-tech uppercase tracking-[0.12em] bg-[#12101A] text-[#F0EDF5] border border-[#EAB308]/50 hover:border-[#EAB308] transition-colors rivalz-focus"
              >
                <Sparkles size={13} className="text-[#EAB308]" />
                <span>Inspect Rebirth Grid</span>
              </button>

              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#7E7A89]">
                32×32 Pixel Texture
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
