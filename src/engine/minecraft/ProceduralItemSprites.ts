import { minecraftAssetEngine } from './MinecraftAssetRegistry';

/**
 * Authentic 16×16 crisp SVG pixel-art sprites for verified Minecraft crafting ingredients.
 * Powered centrally by MinecraftAssetRegistry (zero emojis, crisp integer texels).
 */
export type MinecraftIngredientId =
  | 'netherite_ingot'
  | 'ominous_trial_key'
  | 'enchanted_golden_apple'
  | 'reinforced_deepslate'
  | 'end_crystal'
  | 'trial_key'
  | 'netherite_block';

export interface MinecraftIngredientMeta {
  id: MinecraftIngredientId;
  name: string;
  itemId: string;
  stackLabel?: string;
  spriteDataUrl: string;
  enchantedGlint?: boolean;
}

const INGREDIENT_IDS: MinecraftIngredientId[] = [
  'netherite_ingot',
  'ominous_trial_key',
  'enchanted_golden_apple',
  'reinforced_deepslate',
  'end_crystal',
  'trial_key',
  'netherite_block',
];

export const MINECRAFT_INGREDIENTS: Record<
  MinecraftIngredientId,
  MinecraftIngredientMeta
> = INGREDIENT_IDS.reduce(
  (acc, id) => {
    const asset = minecraftAssetEngine.getAsset(`minecraft:${id}`);
    acc[id] = {
      id,
      name: asset?.name ?? id,
      itemId: `minecraft:${id}`,
      spriteDataUrl: minecraftAssetEngine.getSpriteUrl(`minecraft:${id}`),
      enchantedGlint: asset?.enchantedGlint,
    };
    return acc;
  },
  {} as Record<MinecraftIngredientId, MinecraftIngredientMeta>,
);
