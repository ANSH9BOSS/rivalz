import React from 'react';
import {
  getSlotStackCount,
  ITEMS_BY_ID,
  summarizeRecipeIngredients,
  type RecipeDefinition,
} from '../../data/recipes.data';
import { CraftingTransformSymbol } from './CraftingTransformSymbol';
import { MinecraftItemIcon } from './MinecraftItemIcon';

interface RecipeFallbackViewProps {
  recipe: RecipeDefinition;
  heading?: string;
  showMissingScreenshotNotice?: boolean;
}

/**
 * Clean authentic-texture 2D crafting grid used both as the accessible / reduced-motion fallback
 * and inside the secondary Original Recipe reference view.
 */
export const RecipeFallbackView: React.FC<RecipeFallbackViewProps> = ({
  recipe,
  heading,
  showMissingScreenshotNotice = false,
}) => {
  const outputSpec = ITEMS_BY_ID[recipe.outputId];
  const summary = summarizeRecipeIngredients(recipe);

  return (
    <div className="w-full max-w-[540px] border border-white/[0.12] bg-[#07060A] p-5 sm:p-6">
      {heading && (
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
          <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
            {heading}
          </span>
          <span className="font-mono-tech text-[11px] text-[#726E7C]">
            {outputSpec.id}
          </span>
        </div>
      )}

      {recipe.screenshotPath ? (
        <div className="mb-4 overflow-hidden border border-white/[0.1] bg-black">
          <img
            src={recipe.screenshotPath}
            alt={`${recipe.name} crafting schematic`}
            className="pixel-art w-full h-auto object-contain"
          />
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
          {/* 3x3 Crafting Table Matrix */}
          <div
            role="grid"
            aria-label={`${recipe.name} 3 by 3 crafting grid`}
            className="grid grid-cols-3 gap-1.5 border border-[#8429E8]/35 bg-[#0E0C14] p-2.5"
          >
            {recipe.slots.map((slotId, idx) => {
              const row = Math.floor(idx / 3) + 1;
              const col = (idx % 3) + 1;
              const item = slotId ? ITEMS_BY_ID[slotId] : null;
              const stackCount = item ? getSlotStackCount(recipe, idx) : 0;
              return (
                <div
                  key={idx}
                  role="gridcell"
                  title={
                    item
                      ? `Slot ${row}×${col}: ${item.name}${stackCount > 1 ? ` ×${stackCount}` : ''}`
                      : `Slot ${row}×${col}: Empty`
                  }
                  className="relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center border border-white/[0.1] bg-[#050408]"
                >
                  {item && <MinecraftItemIcon itemId={item.id} size={38} />}
                  {stackCount > 1 && (
                    <span className="pointer-events-none absolute bottom-0.5 right-1 font-mono-tech text-[11px] font-bold leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] tabular-nums">
                      {stackCount}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <CraftingTransformSymbol
            phase="READY"
            orientation="fallback"
            className="shrink-0"
          />

          {/* Output Result Slot */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative flex h-20 w-20 items-center justify-center border border-[#8429E8]/55 bg-[#0E0C14]">
              <MinecraftItemIcon itemId={recipe.outputId} size={46} />
              <span className="absolute bottom-1 right-1.5 font-mono-tech text-xs font-bold text-white tabular-nums">
                ×{recipe.outputCount}
              </span>
            </div>
            <span className="font-display text-sm font-semibold text-white">
              {recipe.name}
            </span>
          </div>
        </div>
      )}

      {/* Exact Required Ingredients Table */}
      <div className="mt-5 border-t border-white/[0.08] pt-3.5">
        <div className="mb-2 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
          Required Ingredients
        </div>
        <div className="flex flex-wrap gap-2">
          {summary.map(({ item, count }) => (
            <div
              key={item.id}
              className="inline-flex items-center gap-2 border border-white/[0.08] bg-black/70 px-2.5 py-1.5 text-xs text-[#E8E6F0]"
            >
              <MinecraftItemIcon itemId={item.id} size={18} />
              <span>{item.name}</span>
              <span className="font-mono-tech text-[#A855F7] tabular-nums">
                ×{count}
              </span>
            </div>
          ))}
        </div>
      </div>

      {showMissingScreenshotNotice && !recipe.screenshotPath && (
        <p className="mt-3 text-[11px] leading-relaxed text-[#726E7C]">
          Verified 1.21.11 schematic shown directly from server recipe slots (no external screenshot image file bundled).
        </p>
      )}
    </div>
  );
};
