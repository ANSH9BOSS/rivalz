import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Sparkles } from 'lucide-react';
import { DiscordIcon } from '../ui/Icons';
import { BRAND_CONFIG } from '../../config/brand';
import {
  CORRUPTED_COMMANDS,
  REBIRTH_ASSET,
  VERIFIED_CRAFTING_RECIPES,
  type VerifiedRecipeId,
} from '../../data/corruptionRegistry';
import { useAudio } from '../../engine/audio/AudioContext';
import { useCinematicDirector } from '../../engine/director/CinematicDirectorContext';
import {
  MINECRAFT_INGREDIENTS,
  type MinecraftIngredientId,
} from '../../engine/minecraft/ProceduralItemSprites';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';
import type { ChamberMorphSignal } from './corruptedTimelineConfig';
import { RebirthAltarStage3D } from './rebirth/RebirthAltarStage3D';

export interface RebirthChamberProps {
  isActive?: boolean;
  isInteractive?: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
  onOpenDiscord?: () => void;
}

/**
 * Chapter 04: Unified Rebirth & Crafting Altar Chamber.
 * Left/backdrop features the 3D Golden Obsidian Crafting Altar & Extruded 32x32 Rebirth Artifact;
 * Right side integrates the interactive 3x3 Watt / Rebirth crafting matrix + verified player commands.
 */
export const CraftingGridSection: React.FC<RebirthChamberProps> = ({
  isActive = true,
  isInteractive = true,
  morphRef,
  onOpenDiscord,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();
  const { copied, copyIp } = useCopyServerIp();

  const [selectedRecipeId, setSelectedRecipeId] = useState<VerifiedRecipeId>(
    () => preservedStateRef.current.selectedRecipeId,
  );
  const [hoveredSlotIndex, setHoveredSlotIndex] = useState<number | null>(null);
  const [craftPulse, setCraftPulse] = useState(false);
  const [rebirthPulse, setRebirthPulse] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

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
    window.setTimeout(() => setRebirthPulse(false), 1000);
  };

  const copyCommand = async (cmd: string) => {
    playSfx('click');
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => {
        setCopiedCmd((cur) => (cur === cmd ? null : cur));
      }, 1500);
    } catch {
      setCopiedCmd(null);
    }
  };

  return (
    <div
      id="chamber-rebirth"
      aria-label="Chapter 04: Rebirth and Crafting Altar"
      className="relative h-full w-full overflow-hidden bg-[#050507] text-[#F0EDF5]"
    >
      {/* Full-Viewport 3D Golden Obsidian Rebirth Altar */}
      <div className="pointer-events-none absolute inset-0">
        <RebirthAltarStage3D
          isVisible={isActive}
          isMobile={capabilities.isMobileViewport}
          isSoftwareGl={capabilities.isSoftwareGl}
          reducedMotion={capabilities.reducedMotion}
          craftPulse={craftPulse}
          rebirthPulse={rebirthPulse}
          morphRef={morphRef}
        />
      </div>

      {/* Subtle directional vignette on right corridor for legible UI contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-l from-[#050507]/90 via-[#050507]/45 to-transparent"
      />

      {/* IN-STAGE TOP HUD: Title + Recipe Switcher */}
      <div className="pointer-events-none absolute top-[98px] lg:top-[82px] inset-x-0 z-20 px-4 sm:px-8 lg:px-14">
        <div className="mx-auto max-w-[1380px] flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#EAB308]">
              Chapter 04 · Rebirth & Crafting Altar
            </p>
            <h2 className="font-display text-xl sm:text-3xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
              {REBIRTH_ASSET.name} & Survival Recipes
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Select crafting recipe"
            className={`flex items-center gap-2 ${
              isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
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
                    updatePreservedState({ selectedRecipeId: recipe.id });
                    setHoveredSlotIndex(null);
                    if (recipe.id === 'rebirth') triggerRebirthPulse();
                  }}
                  className={`px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border transition-colors rivalz-focus ${
                    selected
                      ? 'bg-[#12101A]/95 text-[#F0EDF5]'
                      : 'bg-[#08070D]/85 text-[#9A96A3] border-white/[0.14] hover:text-[#F0EDF5]'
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
      </div>

      {/* IN-STAGE RIGHT / BOTTOM INTERACTIVE CRAFTING & REBIRTH WORKSPACE */}
      <div
        className={`absolute inset-x-4 sm:inset-x-8 lg:inset-x-auto lg:right-14 bottom-3 sm:bottom-5 lg:top-1/2 lg:-translate-y-1/2 lg:bottom-auto z-20 lg:w-[510px] ${
          isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="space-y-3 sm:space-y-4">
          {/* Verified Rebirth summary */}
          <div className="flex items-center justify-between gap-3 border-l-2 border-[#EAB308] pl-3.5">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm text-[#E2DFEB] leading-snug">
                {REBIRTH_ASSET.verifiedSummary}
              </p>
              <p className="mt-0.5 font-mono-tech text-[10px] text-[#8E8B98]">
                {hoveredItem ? hoveredItem.itemId : activeRecipe.note}
              </p>
            </div>
            <button
              type="button"
              onClick={triggerRebirthPulse}
              aria-label="Resonate Rebirth altar"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-mono-tech uppercase tracking-[0.14em] border border-[#EAB308]/45 bg-[#0C0A08]/90 text-[#EAB308] hover:border-[#EAB308] transition-colors shrink-0 rivalz-focus"
            >
              <Sparkles size={12} />
              <span>Resonate</span>
            </button>
          </div>

          {/* 3x3 Interactive Minecraft Crafting Matrix -> Output Slot */}
          <div className="flex items-center justify-between gap-3 sm:gap-5 border border-white/[0.12] bg-[#08070D]/90 p-3.5 sm:p-5">
            <div
              className="grid grid-cols-3 gap-1.5 p-2 border border-white/[0.12] bg-[#050507]"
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
                    className={`group relative w-11 h-11 sm:w-14 sm:h-14 flex items-center justify-center border transition-all duration-200 rivalz-focus ${
                      isHovered
                        ? 'bg-[#191624] border-[#873CFF] scale-105'
                        : 'bg-[#0F0E15] border-white/[0.14]'
                    }`}
                  >
                    <img
                      src={meta.spriteDataUrl}
                      alt={meta.name}
                      width={16}
                      height={16}
                      draggable={false}
                      className="pixel-art w-7 h-7 sm:w-9 sm:h-9 select-none"
                      style={
                        meta.enchantedGlint
                          ? { filter: 'drop-shadow(0 0 8px rgba(192, 132, 252, 0.7))' }
                          : undefined
                      }
                    />
                    {isHovered && (
                      <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap border border-[#873CFF]/70 bg-[#050507] px-2 py-0.5 font-mono-tech text-[10px] text-[#F0EDF5]">
                        {meta.name}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <ArrowRight size={18} className="text-[#8E8B98] shrink-0" aria-hidden="true" />

            {/* Output Craft Button */}
            <div className="flex flex-col items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={triggerCraftAnimation}
                aria-label={`Craft ${activeRecipe.name} preview`}
                className="group relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center border bg-[#050507] transition-transform active:scale-95 rivalz-focus"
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
                  className={`pixel-art w-10 h-10 sm:w-12 sm:h-12 select-none transition-transform duration-300 ${
                    craftPulse && !capabilities.reducedMotion
                      ? 'scale-115'
                      : 'group-hover:scale-105'
                  }`}
                />
              </button>
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#F0EDF5]">
                {activeRecipe.name}
              </span>
            </div>
          </div>

          {/* Ingredient Breakdown Pills-Free Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {activeRecipe.ingredientsSummary.map((entry) => {
              const meta = MINECRAFT_INGREDIENTS[entry.id];
              return (
                <div
                  key={entry.id}
                  className="inline-flex items-center gap-1.5 border border-white/[0.1] bg-[#08070D]/90 px-2 py-1"
                >
                  <img
                    src={meta.spriteDataUrl}
                    alt={meta.name}
                    width={16}
                    height={16}
                    className="pixel-art w-3.5 h-3.5 select-none"
                  />
                  <span className="font-mono-tech text-[10px] text-[#E2DFEB] tabular-nums">
                    {entry.quantity}× {meta.name}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Integrated Verified Player Commands + IP / Discord Strip */}
          <div className="border-t border-white/[0.1] pt-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {CORRUPTED_COMMANDS.map((entry) => {
                const isCopied = copiedCmd === entry.command;
                return (
                  <button
                    key={entry.command}
                    type="button"
                    onClick={() => void copyCommand(entry.command)}
                    title={entry.summary}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-white/[0.12] bg-[#08070D]/90 hover:border-[#873CFF] font-mono-tech text-[10px] text-[#E2DFEB] transition-colors rivalz-focus"
                  >
                    <span>{entry.command}</span>
                    {isCopied && <Check size={10} className="text-[#22C55E]" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyIp}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-white/[0.14] bg-[#08070D]/90 hover:border-[#EAB308] font-mono-tech text-[10px] text-[#F0EDF5] transition-colors rivalz-focus"
              >
                <span>{BRAND_CONFIG.serverAddress}</span>
                {copied ? (
                  <Check size={11} className="text-[#22C55E]" />
                ) : (
                  <Copy size={11} className="text-[#9A96A3]" />
                )}
              </button>

              {BRAND_CONFIG.discordInviteUrl ? (
                <a
                  href={BRAND_CONFIG.discordInviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => playSfx('click')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#873CFF] hover:bg-[#9652FF] text-[#F0EDF5] font-mono-tech text-[10px] uppercase tracking-[0.12em] transition-colors rivalz-focus"
                >
                  <DiscordIcon size={12} />
                  <span>Discord</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    onOpenDiscord?.();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#873CFF] hover:bg-[#9652FF] text-[#F0EDF5] font-mono-tech text-[10px] uppercase tracking-[0.12em] transition-colors rivalz-focus"
                >
                  <DiscordIcon size={12} />
                  <span>Discord</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
