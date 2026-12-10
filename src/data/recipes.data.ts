/**
 * Official Rivalz SMP Custom Crafting Registry — 17 Verified Server Recipes
 * Assets backed by genuine vanilla Minecraft 1.21.11 textures & model definitions.
 * Grid order: top-left (0) to bottom-right (8), row-major [r0c0, r0c1, r0c2, r1c0, ...].
 */

export type VanillaItemId =
  | 'minecraft:ender_pearl'
  | 'minecraft:ender_eye'
  | 'minecraft:ender_chest'
  | 'minecraft:yellow_shulker_box'
  | 'minecraft:iron_ingot'
  | 'minecraft:anvil'
  | 'minecraft:gold_nugget'
  | 'minecraft:stick'
  | 'minecraft:blaze_rod'
  | 'minecraft:bone_meal'
  | 'minecraft:nether_wart'
  | 'minecraft:chorus_fruit'
  | 'minecraft:string'
  | 'minecraft:gold_ingot'
  | 'minecraft:apple'
  | 'minecraft:golden_apple'
  | 'minecraft:cobweb'
  | 'minecraft:charcoal'
  | 'minecraft:copper_ingot'
  | 'minecraft:breeze_rod'
  | 'minecraft:chest'
  | 'minecraft:redstone'
  | 'minecraft:glowstone_dust'
  | 'minecraft:gunpowder'
  | 'minecraft:emerald'
  | 'minecraft:slime_ball'
  | 'minecraft:sunflower'
  | 'minecraft:honey_block'
  | 'minecraft:bread'
  | 'minecraft:white_bed'
  | 'minecraft:villager_spawn_egg'
  | 'minecraft:quartz'
  | 'minecraft:cobblestone'
  | 'minecraft:observer'
  | 'minecraft:magma_block'
  | 'minecraft:magma_cream'
  | 'minecraft:wheat_seeds'
  | 'minecraft:sugar_cane';

export type ModelKind =
  | 'extruded-item'
  | 'block-cube'
  | 'anvil'
  | 'honey-block'
  | 'observer'
  | 'chest'
  | 'ender-chest'
  | 'shulker-box'
  | 'white-bed'
  | 'magma-block';

export interface MinecraftItemSpec {
  id: VanillaItemId;
  name: string;
  texturePath: string;
  modelKind: ModelKind;
  accentHex: string;
  aliases: string[];
  animatedMcmetaPath?: string;
}

export type CraftingMotionPattern =
  | 'shulker-assembly'
  | 'anvil-forge'
  | 'blaze-spiral'
  | 'wart-multiply'
  | 'chorus-warp'
  | 'string-threads'
  | 'golden-apple-infuse'
  | 'cobweb-weave'
  | 'breeze-cyclone'
  | 'ender-chest-implosion'
  | 'gunpowder-spark'
  | 'slime-elastic'
  | 'honey-merge'
  | 'villager-warmth'
  | 'observer-calibrator'
  | 'magma-molten'
  | 'sugar-cane-growth';

export interface RecipeAnimationProfile {
  id: CraftingMotionPattern;
  primaryHex: string;
  secondaryHex: string;
  liftDurationSec: number;
  convergeDurationSec: number;
  materialDurationSec: number;
  particleShape: 'vortex' | 'anvil' | 'spiral' | 'bloom' | 'strand' | 'bounce' | 'column';
  rotationalSpinSpeed: number;
  soundCue:
    | 'PLAYER_LEVELUP'
    | 'BLOCK_ANVIL_LAND'
    | 'ENTITY_BREEZE_DEFLECT'
    | 'NOTE_BLOCK_HAT'
    | 'TOAST_CHALLENGE_COMPLETE';
}

export type CraftingGridSlots = [
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
  VanillaItemId | null,
];

export interface RecipeDefinition {
  id: string;
  order: number;
  name: string;
  outputId: VanillaItemId;
  outputCount: number;
  slots: CraftingGridSlots;
  /** Optional per-slot stack count overrides (defaults to 1 per non-null slot). */
  slotCounts?: Partial<Record<number, number>>;
  animationProfileId: CraftingMotionPattern;
  accentHex: string;
  /** Optional path to developer reference image; null when no external capture exists. */
  screenshotPath: string | null;
}

export interface IngredientSummary {
  item: MinecraftItemSpec;
  count: number;
}

export const ITEMS_BY_ID: Record<VanillaItemId, MinecraftItemSpec> = {
  'minecraft:ender_pearl': {
    id: 'minecraft:ender_pearl',
    name: 'Ender Pearl',
    texturePath: '/assets/minecraft/textures/item/ender_pearl.png',
    modelKind: 'extruded-item',
    accentHex: '#20B28F',
    aliases: ['pearl', 'enderpearl'],
  },
  'minecraft:ender_eye': {
    id: 'minecraft:ender_eye',
    name: 'Eye of Ender',
    texturePath: '/assets/minecraft/textures/item/ender_eye.png',
    modelKind: 'extruded-item',
    accentHex: '#4CE0B3',
    aliases: ['eye', 'ender eye'],
  },
  'minecraft:ender_chest': {
    id: 'minecraft:ender_chest',
    name: 'Ender Chest',
    texturePath: '/assets/minecraft/textures/entity/chest/ender.png',
    modelKind: 'ender-chest',
    accentHex: '#9D4EDD',
    aliases: ['echest', 'ender chest'],
  },
  'minecraft:yellow_shulker_box': {
    id: 'minecraft:yellow_shulker_box',
    name: 'Yellow Shulker Box',
    texturePath: '/assets/minecraft/textures/entity/shulker/shulker_yellow.png',
    modelKind: 'shulker-box',
    accentHex: '#FACC15',
    aliases: ['shulker', 'shulker box', 'yellow shulker', 'yellow shulker box'],
  },
  'minecraft:iron_ingot': {
    id: 'minecraft:iron_ingot',
    name: 'Iron Ingot',
    texturePath: '/assets/minecraft/textures/item/iron_ingot.png',
    modelKind: 'extruded-item',
    accentHex: '#D4D8E0',
    aliases: ['iron', 'ingot'],
  },
  'minecraft:anvil': {
    id: 'minecraft:anvil',
    name: 'Anvil',
    texturePath: '/assets/minecraft/textures/block/anvil.png',
    modelKind: 'anvil',
    accentHex: '#A1A8B3',
    aliases: ['anvil'],
  },
  'minecraft:gold_nugget': {
    id: 'minecraft:gold_nugget',
    name: 'Gold Nugget',
    texturePath: '/assets/minecraft/textures/item/gold_nugget.png',
    modelKind: 'extruded-item',
    accentHex: '#FBBF24',
    aliases: ['nugget'],
  },
  'minecraft:stick': {
    id: 'minecraft:stick',
    name: 'Stick',
    texturePath: '/assets/minecraft/textures/item/stick.png',
    modelKind: 'extruded-item',
    accentHex: '#A67C52',
    aliases: ['stick'],
  },
  'minecraft:blaze_rod': {
    id: 'minecraft:blaze_rod',
    name: 'Blaze Rod',
    texturePath: '/assets/minecraft/textures/item/blaze_rod.png',
    modelKind: 'extruded-item',
    accentHex: '#FB923C',
    aliases: ['blaze'],
  },
  'minecraft:bone_meal': {
    id: 'minecraft:bone_meal',
    name: 'Bone Meal',
    texturePath: '/assets/minecraft/textures/item/bone_meal.png',
    modelKind: 'extruded-item',
    accentHex: '#EAE6DF',
    aliases: ['bonemeal', 'bone meal'],
  },
  'minecraft:nether_wart': {
    id: 'minecraft:nether_wart',
    name: 'Nether Wart',
    texturePath: '/assets/minecraft/textures/item/nether_wart.png',
    modelKind: 'extruded-item',
    accentHex: '#C22938',
    aliases: ['wart', 'netherwart'],
  },
  'minecraft:chorus_fruit': {
    id: 'minecraft:chorus_fruit',
    name: 'Chorus Fruit',
    texturePath: '/assets/minecraft/textures/item/chorus_fruit.png',
    modelKind: 'extruded-item',
    accentHex: '#A855F7',
    aliases: ['chorus'],
  },
  'minecraft:string': {
    id: 'minecraft:string',
    name: 'String',
    texturePath: '/assets/minecraft/textures/item/string.png',
    modelKind: 'extruded-item',
    accentHex: '#E5E7EB',
    aliases: ['thread', 'string'],
  },
  'minecraft:gold_ingot': {
    id: 'minecraft:gold_ingot',
    name: 'Gold Ingot',
    texturePath: '/assets/minecraft/textures/item/gold_ingot.png',
    modelKind: 'extruded-item',
    accentHex: '#FACC15',
    aliases: ['gold', 'ingot'],
  },
  'minecraft:apple': {
    id: 'minecraft:apple',
    name: 'Apple',
    texturePath: '/assets/minecraft/textures/item/apple.png',
    modelKind: 'extruded-item',
    accentHex: '#EF4444',
    aliases: ['apple'],
  },
  'minecraft:golden_apple': {
    id: 'minecraft:golden_apple',
    name: 'Golden Apple',
    texturePath: '/assets/minecraft/textures/item/golden_apple.png',
    modelKind: 'extruded-item',
    accentHex: '#FDE047',
    aliases: ['gapple', 'golden apple'],
  },
  'minecraft:cobweb': {
    id: 'minecraft:cobweb',
    name: 'Cobweb',
    texturePath: '/assets/minecraft/textures/block/cobweb.png',
    modelKind: 'extruded-item',
    accentHex: '#CBD5E1',
    aliases: ['web', 'cobweb'],
  },
  'minecraft:charcoal': {
    id: 'minecraft:charcoal',
    name: 'Charcoal',
    texturePath: '/assets/minecraft/textures/item/charcoal.png',
    modelKind: 'extruded-item',
    accentHex: '#64748B',
    aliases: ['charcoal', 'coal'],
  },
  'minecraft:copper_ingot': {
    id: 'minecraft:copper_ingot',
    name: 'Copper Ingot',
    texturePath: '/assets/minecraft/textures/item/copper_ingot.png',
    modelKind: 'extruded-item',
    accentHex: '#EA7C4D',
    aliases: ['copper'],
  },
  'minecraft:breeze_rod': {
    id: 'minecraft:breeze_rod',
    name: 'Breeze Rod',
    texturePath: '/assets/minecraft/textures/item/breeze_rod.png',
    modelKind: 'extruded-item',
    accentHex: '#7DD3FC',
    aliases: ['breeze', 'breeze rod'],
  },
  'minecraft:chest': {
    id: 'minecraft:chest',
    name: 'Chest',
    texturePath: '/assets/minecraft/textures/entity/chest/normal.png',
    modelKind: 'chest',
    accentHex: '#B6854B',
    aliases: ['chest'],
  },
  'minecraft:redstone': {
    id: 'minecraft:redstone',
    name: 'Redstone Dust',
    texturePath: '/assets/minecraft/textures/item/redstone.png',
    modelKind: 'extruded-item',
    accentHex: '#DC2626',
    aliases: ['redstone', 'redstone dust'],
  },
  'minecraft:glowstone_dust': {
    id: 'minecraft:glowstone_dust',
    name: 'Glowstone Dust',
    texturePath: '/assets/minecraft/textures/item/glowstone_dust.png',
    modelKind: 'extruded-item',
    accentHex: '#FBBF24',
    aliases: ['glowstone', 'glowstone dust'],
  },
  'minecraft:gunpowder': {
    id: 'minecraft:gunpowder',
    name: 'Gunpowder',
    texturePath: '/assets/minecraft/textures/item/gunpowder.png',
    modelKind: 'extruded-item',
    accentHex: '#9CA3AF',
    aliases: ['gunpowder', 'sulfur'],
  },
  'minecraft:emerald': {
    id: 'minecraft:emerald',
    name: 'Emerald',
    texturePath: '/assets/minecraft/textures/item/emerald.png',
    modelKind: 'extruded-item',
    accentHex: '#22C55E',
    aliases: ['emerald'],
  },
  'minecraft:slime_ball': {
    id: 'minecraft:slime_ball',
    name: 'Slimeball',
    texturePath: '/assets/minecraft/textures/item/slime_ball.png',
    modelKind: 'extruded-item',
    accentHex: '#65D64F',
    aliases: ['slime', 'slimeball', 'slime ball'],
  },
  'minecraft:sunflower': {
    id: 'minecraft:sunflower',
    name: 'Sunflower',
    texturePath: '/assets/minecraft/textures/block/sunflower_front.png',
    modelKind: 'extruded-item',
    accentHex: '#FACC15',
    aliases: ['sunflower', 'flower'],
  },
  'minecraft:honey_block': {
    id: 'minecraft:honey_block',
    name: 'Honey Block',
    texturePath: '/assets/minecraft/textures/block/honey_block_side.png',
    modelKind: 'honey-block',
    accentHex: '#F59E0B',
    aliases: ['honey', 'honey block'],
  },
  'minecraft:bread': {
    id: 'minecraft:bread',
    name: 'Bread',
    texturePath: '/assets/minecraft/textures/item/bread.png',
    modelKind: 'extruded-item',
    accentHex: '#D99B52',
    aliases: ['bread'],
  },
  'minecraft:white_bed': {
    id: 'minecraft:white_bed',
    name: 'White Bed',
    texturePath: '/assets/minecraft/textures/entity/bed/white.png',
    modelKind: 'white-bed',
    accentHex: '#E5E7EB',
    aliases: ['bed', 'white bed'],
  },
  'minecraft:villager_spawn_egg': {
    id: 'minecraft:villager_spawn_egg',
    name: 'Villager Spawn Egg',
    texturePath: '/assets/minecraft/textures/item/villager_spawn_egg.png',
    modelKind: 'extruded-item',
    accentHex: '#9C7A54',
    aliases: ['villager', 'spawn egg', 'villager egg'],
  },
  'minecraft:quartz': {
    id: 'minecraft:quartz',
    name: 'Nether Quartz',
    texturePath: '/assets/minecraft/textures/item/quartz.png',
    modelKind: 'extruded-item',
    accentHex: '#EDEAE4',
    aliases: ['quartz', 'nether quartz'],
  },
  'minecraft:cobblestone': {
    id: 'minecraft:cobblestone',
    name: 'Cobblestone',
    texturePath: '/assets/minecraft/textures/block/cobblestone.png',
    modelKind: 'block-cube',
    accentHex: '#94A3B8',
    aliases: ['cobble', 'cobblestone'],
  },
  'minecraft:observer': {
    id: 'minecraft:observer',
    name: 'Observer',
    texturePath: '/assets/minecraft/textures/block/observer_front.png',
    modelKind: 'observer',
    accentHex: '#8E95A0',
    aliases: ['observer'],
  },
  'minecraft:magma_block': {
    id: 'minecraft:magma_block',
    name: 'Magma Block',
    texturePath: '/assets/minecraft/textures/block/magma.png',
    animatedMcmetaPath: '/assets/minecraft/textures/block/magma.png.mcmeta',
    modelKind: 'magma-block',
    accentHex: '#F97316',
    aliases: ['magma', 'magma block'],
  },
  'minecraft:magma_cream': {
    id: 'minecraft:magma_cream',
    name: 'Magma Cream',
    texturePath: '/assets/minecraft/textures/item/magma_cream.png',
    modelKind: 'extruded-item',
    accentHex: '#FB923C',
    aliases: ['magma cream', 'cream'],
  },
  'minecraft:wheat_seeds': {
    id: 'minecraft:wheat_seeds',
    name: 'Wheat Seeds',
    texturePath: '/assets/minecraft/textures/item/wheat_seeds.png',
    modelKind: 'extruded-item',
    accentHex: '#84CC16',
    aliases: ['seeds', 'wheat seeds'],
  },
  'minecraft:sugar_cane': {
    id: 'minecraft:sugar_cane',
    name: 'Sugar Cane',
    texturePath: '/assets/minecraft/textures/item/sugar_cane.png',
    modelKind: 'extruded-item',
    accentHex: '#4ADE80',
    aliases: ['sugarcane', 'sugar cane', 'reeds'],
  },
};

export const RECIPE_ANIMATION_PROFILES: Record<
  CraftingMotionPattern,
  RecipeAnimationProfile
> = {
  'shulker-assembly': {
    id: 'shulker-assembly',
    primaryHex: '#20B28F',
    secondaryHex: '#FACC15',
    liftDurationSec: 0.42,
    convergeDurationSec: 0.62,
    materialDurationSec: 0.64,
    particleShape: 'vortex',
    rotationalSpinSpeed: 1.85,
    soundCue: 'TOAST_CHALLENGE_COMPLETE',
  },
  'anvil-forge': {
    id: 'anvil-forge',
    primaryHex: '#D4D8E0',
    secondaryHex: '#94A3B8',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.52,
    materialDurationSec: 0.55,
    particleShape: 'anvil',
    rotationalSpinSpeed: 0.7,
    soundCue: 'BLOCK_ANVIL_LAND',
  },
  'blaze-spiral': {
    id: 'blaze-spiral',
    primaryHex: '#FB923C',
    secondaryHex: '#FACC15',
    liftDurationSec: 0.38,
    convergeDurationSec: 0.62,
    materialDurationSec: 0.52,
    particleShape: 'spiral',
    rotationalSpinSpeed: 2.3,
    soundCue: 'PLAYER_LEVELUP',
  },
  'wart-multiply': {
    id: 'wart-multiply',
    primaryHex: '#C22938',
    secondaryHex: '#EAE6DF',
    liftDurationSec: 0.34,
    convergeDurationSec: 0.5,
    materialDurationSec: 0.48,
    particleShape: 'bloom',
    rotationalSpinSpeed: 1.2,
    soundCue: 'PLAYER_LEVELUP',
  },
  'chorus-warp': {
    id: 'chorus-warp',
    primaryHex: '#A855F7',
    secondaryHex: '#20B28F',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.54,
    materialDurationSec: 0.54,
    particleShape: 'vortex',
    rotationalSpinSpeed: 1.9,
    soundCue: 'PLAYER_LEVELUP',
  },
  'string-threads': {
    id: 'string-threads',
    primaryHex: '#E5E7EB',
    secondaryHex: '#8429E8',
    liftDurationSec: 0.32,
    convergeDurationSec: 0.52,
    materialDurationSec: 0.5,
    particleShape: 'strand',
    rotationalSpinSpeed: 1.4,
    soundCue: 'NOTE_BLOCK_HAT',
  },
  'golden-apple-infuse': {
    id: 'golden-apple-infuse',
    primaryHex: '#FACC15',
    secondaryHex: '#EF4444',
    liftDurationSec: 0.38,
    convergeDurationSec: 0.58,
    materialDurationSec: 0.52,
    particleShape: 'vortex',
    rotationalSpinSpeed: 1.5,
    soundCue: 'TOAST_CHALLENGE_COMPLETE',
  },
  'cobweb-weave': {
    id: 'cobweb-weave',
    primaryHex: '#CBD5E1',
    secondaryHex: '#94A3B8',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.58,
    materialDurationSec: 0.5,
    particleShape: 'strand',
    rotationalSpinSpeed: 1.3,
    soundCue: 'NOTE_BLOCK_HAT',
  },
  'breeze-cyclone': {
    id: 'breeze-cyclone',
    primaryHex: '#7DD3FC',
    secondaryHex: '#EA7C4D',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.56,
    materialDurationSec: 0.54,
    particleShape: 'spiral',
    rotationalSpinSpeed: 2.6,
    soundCue: 'ENTITY_BREEZE_DEFLECT',
  },
  'ender-chest-implosion': {
    id: 'ender-chest-implosion',
    primaryHex: '#9D4EDD',
    secondaryHex: '#20B28F',
    liftDurationSec: 0.42,
    convergeDurationSec: 0.64,
    materialDurationSec: 0.58,
    particleShape: 'vortex',
    rotationalSpinSpeed: 1.6,
    soundCue: 'TOAST_CHALLENGE_COMPLETE',
  },
  'gunpowder-spark': {
    id: 'gunpowder-spark',
    primaryHex: '#DC2626',
    secondaryHex: '#FBBF24',
    liftDurationSec: 0.34,
    convergeDurationSec: 0.52,
    materialDurationSec: 0.48,
    particleShape: 'bloom',
    rotationalSpinSpeed: 1.7,
    soundCue: 'PLAYER_LEVELUP',
  },
  'slime-elastic': {
    id: 'slime-elastic',
    primaryHex: '#65D64F',
    secondaryHex: '#22C55E',
    liftDurationSec: 0.34,
    convergeDurationSec: 0.52,
    materialDurationSec: 0.54,
    particleShape: 'bounce',
    rotationalSpinSpeed: 1.1,
    soundCue: 'PLAYER_LEVELUP',
  },
  'honey-merge': {
    id: 'honey-merge',
    primaryHex: '#F59E0B',
    secondaryHex: '#FDE047',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.54,
    materialDurationSec: 0.52,
    particleShape: 'bloom',
    rotationalSpinSpeed: 0.9,
    soundCue: 'PLAYER_LEVELUP',
  },
  'villager-warmth': {
    id: 'villager-warmth',
    primaryHex: '#D99B52',
    secondaryHex: '#4ADE80',
    liftDurationSec: 0.4,
    convergeDurationSec: 0.58,
    materialDurationSec: 0.54,
    particleShape: 'bloom',
    rotationalSpinSpeed: 1.2,
    soundCue: 'TOAST_CHALLENGE_COMPLETE',
  },
  'observer-calibrator': {
    id: 'observer-calibrator',
    primaryHex: '#EDEAE4',
    secondaryHex: '#DC2626',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.54,
    materialDurationSec: 0.52,
    particleShape: 'anvil',
    rotationalSpinSpeed: 1.0,
    soundCue: 'BLOCK_ANVIL_LAND',
  },
  'magma-molten': {
    id: 'magma-molten',
    primaryHex: '#F97316',
    secondaryHex: '#FACC15',
    liftDurationSec: 0.36,
    convergeDurationSec: 0.56,
    materialDurationSec: 0.54,
    particleShape: 'vortex',
    rotationalSpinSpeed: 1.5,
    soundCue: 'PLAYER_LEVELUP',
  },
  'sugar-cane-growth': {
    id: 'sugar-cane-growth',
    primaryHex: '#4ADE80',
    secondaryHex: '#84CC16',
    liftDurationSec: 0.34,
    convergeDurationSec: 0.52,
    materialDurationSec: 0.56,
    particleShape: 'column',
    rotationalSpinSpeed: 1.1,
    soundCue: 'PLAYER_LEVELUP',
  },
};

export const RECIPE_DATA_REGISTRY: readonly RecipeDefinition[] = [
  {
    id: 'yellow_shulker_box',
    order: 1,
    name: 'Yellow Shulker Box',
    outputId: 'minecraft:yellow_shulker_box',
    outputCount: 1,
    slots: [
      'minecraft:ender_pearl',
      'minecraft:ender_pearl',
      'minecraft:ender_pearl',
      'minecraft:ender_eye',
      'minecraft:ender_chest',
      'minecraft:ender_eye',
      'minecraft:ender_pearl',
      'minecraft:ender_pearl',
      'minecraft:ender_pearl',
    ],
    animationProfileId: 'shulker-assembly',
    accentHex: '#FACC15',
    screenshotPath: null,
  },
  {
    id: 'anvil',
    order: 2,
    name: 'Anvil',
    outputId: 'minecraft:anvil',
    outputCount: 1,
    slots: [
      'minecraft:iron_ingot',
      'minecraft:iron_ingot',
      'minecraft:iron_ingot',
      null,
      'minecraft:iron_ingot',
      null,
      'minecraft:iron_ingot',
      'minecraft:iron_ingot',
      'minecraft:iron_ingot',
    ],
    animationProfileId: 'anvil-forge',
    accentHex: '#A1A8B3',
    screenshotPath: null,
  },
  {
    id: 'blaze_rod',
    order: 3,
    name: 'Blaze Rod',
    outputId: 'minecraft:blaze_rod',
    outputCount: 2,
    slots: [
      'minecraft:gold_nugget',
      'minecraft:stick',
      'minecraft:gold_nugget',
      'minecraft:gold_nugget',
      'minecraft:stick',
      'minecraft:gold_nugget',
      'minecraft:gold_nugget',
      'minecraft:stick',
      'minecraft:gold_nugget',
    ],
    animationProfileId: 'blaze-spiral',
    accentHex: '#FB923C',
    screenshotPath: null,
  },
  {
    id: 'nether_wart',
    order: 4,
    name: 'Nether Wart',
    outputId: 'minecraft:nether_wart',
    outputCount: 2,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:bone_meal',
      'minecraft:nether_wart',
      null,
      null,
      null,
    ],
    animationProfileId: 'wart-multiply',
    accentHex: '#C22938',
    screenshotPath: null,
  },
  {
    id: 'chorus_fruit',
    order: 5,
    name: 'Chorus Fruit',
    outputId: 'minecraft:chorus_fruit',
    outputCount: 1,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:ender_pearl',
      null,
      null,
      null,
      null,
    ],
    slotCounts: { 4: 2 },
    animationProfileId: 'chorus-warp',
    accentHex: '#A855F7',
    screenshotPath: null,
  },
  {
    id: 'string',
    order: 6,
    name: 'String',
    outputId: 'minecraft:string',
    outputCount: 64,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:string',
      null,
      null,
      null,
      null,
    ],
    animationProfileId: 'string-threads',
    accentHex: '#E5E7EB',
    screenshotPath: null,
  },
  {
    id: 'golden_apple',
    order: 7,
    name: 'Golden Apple',
    outputId: 'minecraft:golden_apple',
    outputCount: 1,
    slots: [
      null,
      null,
      null,
      'minecraft:gold_ingot',
      'minecraft:apple',
      'minecraft:gold_ingot',
      null,
      null,
      null,
    ],
    animationProfileId: 'golden-apple-infuse',
    accentHex: '#FACC15',
    screenshotPath: null,
  },
  {
    id: 'cobweb',
    order: 8,
    name: 'Cobweb',
    outputId: 'minecraft:cobweb',
    outputCount: 1,
    slots: [
      'minecraft:string',
      null,
      'minecraft:string',
      null,
      'minecraft:string',
      null,
      'minecraft:string',
      null,
      'minecraft:string',
    ],
    animationProfileId: 'cobweb-weave',
    accentHex: '#CBD5E1',
    screenshotPath: null,
  },
  {
    id: 'breeze_rod',
    order: 9,
    name: 'Breeze Rod',
    outputId: 'minecraft:breeze_rod',
    outputCount: 3,
    slots: [
      null,
      'minecraft:charcoal',
      null,
      null,
      'minecraft:copper_ingot',
      null,
      null,
      'minecraft:charcoal',
      null,
    ],
    animationProfileId: 'breeze-cyclone',
    accentHex: '#7DD3FC',
    screenshotPath: null,
  },
  {
    id: 'ender_chest',
    order: 10,
    name: 'Ender Chest',
    outputId: 'minecraft:ender_chest',
    outputCount: 1,
    slots: [
      null,
      'minecraft:chorus_fruit',
      null,
      'minecraft:ender_pearl',
      'minecraft:chest',
      'minecraft:ender_pearl',
      null,
      'minecraft:chorus_fruit',
      null,
    ],
    animationProfileId: 'ender-chest-implosion',
    accentHex: '#9D4EDD',
    screenshotPath: null,
  },
  {
    id: 'gunpowder',
    order: 11,
    name: 'Gunpowder',
    outputId: 'minecraft:gunpowder',
    outputCount: 3,
    slots: [
      null,
      null,
      null,
      'minecraft:redstone',
      'minecraft:glowstone_dust',
      'minecraft:redstone',
      null,
      null,
      null,
    ],
    animationProfileId: 'gunpowder-spark',
    accentHex: '#DC2626',
    screenshotPath: null,
  },
  {
    id: 'slimeball',
    order: 12,
    name: 'Slimeball',
    outputId: 'minecraft:slime_ball',
    outputCount: 1,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:emerald',
      null,
      null,
      null,
      null,
    ],
    slotCounts: { 4: 2 },
    animationProfileId: 'slime-elastic',
    accentHex: '#65D64F',
    screenshotPath: null,
  },
  {
    id: 'honey_block',
    order: 13,
    name: 'Honey Block',
    outputId: 'minecraft:honey_block',
    outputCount: 1,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:sunflower',
      null,
      null,
      null,
      null,
    ],
    animationProfileId: 'honey-merge',
    accentHex: '#F59E0B',
    screenshotPath: null,
  },
  {
    id: 'villager_spawn_egg',
    order: 14,
    name: 'Villager Spawn Egg',
    outputId: 'minecraft:villager_spawn_egg',
    outputCount: 1,
    slots: [
      null,
      'minecraft:bread',
      null,
      'minecraft:bread',
      'minecraft:white_bed',
      'minecraft:bread',
      null,
      'minecraft:bread',
      null,
    ],
    animationProfileId: 'villager-warmth',
    accentHex: '#D99B52',
    screenshotPath: null,
  },
  {
    id: 'observer',
    order: 15,
    name: 'Observer',
    outputId: 'minecraft:observer',
    outputCount: 5,
    slots: [
      null,
      'minecraft:quartz',
      null,
      null,
      'minecraft:cobblestone',
      null,
      null,
      null,
      null,
    ],
    animationProfileId: 'observer-calibrator',
    accentHex: '#EDEAE4',
    screenshotPath: null,
  },
  {
    id: 'magma_cream',
    order: 16,
    name: 'Magma Cream',
    outputId: 'minecraft:magma_cream',
    outputCount: 1,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:magma_block',
      null,
      null,
      null,
      null,
    ],
    slotCounts: { 4: 2 },
    animationProfileId: 'magma-molten',
    accentHex: '#F97316',
    screenshotPath: null,
  },
  {
    id: 'sugar_cane',
    order: 17,
    name: 'Sugar Cane',
    outputId: 'minecraft:sugar_cane',
    outputCount: 4,
    slots: [
      null,
      null,
      null,
      null,
      'minecraft:bone_meal',
      'minecraft:wheat_seeds',
      null,
      null,
      null,
    ],
    animationProfileId: 'sugar-cane-growth',
    accentHex: '#4ADE80',
    screenshotPath: null,
  },
] as const;

export const RECIPES_BY_ID: Record<string, RecipeDefinition> = Object.fromEntries(
  RECIPE_DATA_REGISTRY.map((r) => [r.id, r]),
);

export function getSlotStackCount(
  recipe: RecipeDefinition,
  slotIndex: number,
): number {
  if (!recipe.slots[slotIndex]) return 0;
  return Math.max(1, recipe.slotCounts?.[slotIndex] ?? 1);
}

export function summarizeRecipeIngredients(
  recipe: RecipeDefinition,
): IngredientSummary[] {
  const counts = new Map<VanillaItemId, number>();
  recipe.slots.forEach((slot, idx) => {
    if (!slot) return;
    counts.set(slot, (counts.get(slot) ?? 0) + getSlotStackCount(recipe, idx));
  });
  return Array.from(counts.entries()).map(([itemId, count]) => ({
    item: ITEMS_BY_ID[itemId],
    count,
  }));
}

export class RecipeSearchEngine {
  public static filter(
    query: string,
    recipes: readonly RecipeDefinition[] = RECIPE_DATA_REGISTRY,
  ): RecipeDefinition[] {
    const q = query.trim().toLowerCase();
    if (!q) return [...recipes];

    return recipes.filter((recipe) => {
      const outputItem = ITEMS_BY_ID[recipe.outputId];
      if (
        recipe.name.toLowerCase().includes(q) ||
        recipe.outputId.toLowerCase().includes(q) ||
        outputItem.aliases.some((a) => a.toLowerCase().includes(q))
      ) {
        return true;
      }

      for (const slotId of recipe.slots) {
        if (!slotId) continue;
        const ing = ITEMS_BY_ID[slotId];
        if (
          ing.name.toLowerCase().includes(q) ||
          ing.id.toLowerCase().includes(q) ||
          ing.aliases.some((a) => a.toLowerCase().includes(q))
        ) {
          return true;
        }
      }
      return false;
    });
  }
}
