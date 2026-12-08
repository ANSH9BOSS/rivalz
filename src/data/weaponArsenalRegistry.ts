export type WeaponAnimationPreset =
  | 'precision-reveal'
  | 'dimensional-blade-reveal'
  | 'heavy-impact-reveal';

export type WeaponLightingPreset =
  | 'directional-violet'
  | 'dramatic-silhouette'
  | 'metallic-directional';

export type WeaponEnvironmentPreset =
  | 'obsidian'
  | 'dimensional-void'
  | 'dark-forge';

export interface EmbeddedWeaponEntry {
  id: 'heavy_dagger' | 'heavy_blade' | 'heavy_mace';
  name: string;
  category: 'Mythical';
  assetType: 'minecraft-3d-model';
  baseMaterial: string;
  customModelData: number;
  modelIdentifier: string;
  glbPath: string;
  modelPath: string;
  textureSize: [number, number] | null;
  textures: Record<string, string>;
  presentation: {
    accent: string;
    animation: WeaponAnimationPreset;
    lighting: WeaponLightingPreset;
    environment: WeaponEnvironmentPreset;
  };
  gameplay: {
    damage: string | null;
    abilities: string | null;
    cooldown: string | null;
    recipe: string | null;
    durability: string | null;
  };
}

export interface EmbeddedWeaponRegistry {
  weapons: EmbeddedWeaponEntry[];
  verification: {
    originalTexturesVerified: boolean;
    originalModelPathsVerified: boolean;
    modelGeometryIncludedInThisRegistry: boolean;
    officialDisplayNamesVerified: boolean;
    individualWeaponAbilitiesVerified: boolean;
    craftingRecipesVerified: boolean;
    allowFabricatedGeometry: boolean;
    allowFabricatedGameplay: boolean;
  };
}

/**
 * Authoritative embedded asset & presentation registry for the Mythical Arsenal.
 * Prefers exported GLB paths when available and falls back to authentic Minecraft
 * item JSON geometry + uploaded UV sheets without fabricating geometry or stats.
 */
export const WEAPON_ARSENAL_REGISTRY: EmbeddedWeaponRegistry = {
  weapons: [
    {
      id: 'heavy_dagger',
      name: 'Heavy Dagger',
      category: 'Mythical',
      assetType: 'minecraft-3d-model',
      baseMaterial: 'minecraft:iron_sword',
      customModelData: 1,
      modelIdentifier: 'minecraft:custom/heavy_dagger',
      glbPath: '/glb-models/heavy_dagger.glb',
      modelPath: 'assets/minecraft/models/custom/heavy_dagger.json',
      textureSize: [8, 8],
      textures: {
        '0': 'heavy_dagger.png',
        '1': 'heavy_dagger2.png',
        '2': 'heavy_dagger3.png',
        particle: 'heavy_dagger.png',
      },
      presentation: {
        accent: '#A855F7',
        animation: 'precision-reveal',
        lighting: 'directional-violet',
        environment: 'obsidian',
      },
      gameplay: {
        damage: null,
        abilities: null,
        cooldown: null,
        recipe: null,
        durability: null,
      },
    },
    {
      id: 'heavy_blade',
      name: 'Heavy Blade',
      category: 'Mythical',
      assetType: 'minecraft-3d-model',
      baseMaterial: 'minecraft:netherite_sword',
      customModelData: 1,
      modelIdentifier: 'minecraft:custom/heavy_blade',
      glbPath: '/glb-models/heavy_blade.glb',
      modelPath: 'assets/minecraft/models/custom/heavy_blade.json',
      textureSize: [8, 8],
      textures: {
        '0': 'heavy_dagger.png',
        '1': 'heavy_dagger2.png',
        '2': 'heavy_dagger3.png',
        particle: 'heavy_dagger.png',
      },
      presentation: {
        accent: '#C084FC',
        animation: 'dimensional-blade-reveal',
        lighting: 'dramatic-silhouette',
        environment: 'dimensional-void',
      },
      gameplay: {
        damage: null,
        abilities: null,
        cooldown: null,
        recipe: null,
        durability: null,
      },
    },
    {
      id: 'heavy_mace',
      name: 'Heavy Mace',
      category: 'Mythical',
      assetType: 'minecraft-3d-model',
      baseMaterial: 'minecraft:mace',
      customModelData: 1,
      modelIdentifier: 'minecraft:custom/heavy_mace',
      glbPath: '/glb-models/heavy_mace.glb',
      modelPath: 'assets/minecraft/models/custom/heavy_mace.json',
      textureSize: null,
      textures: {
        '2': 'mace_handheld.png',
        'item/mace_handheld': 'mace_handheld.png',
        particle: 'mace_handheld.png',
      },
      presentation: {
        accent: '#E0A45B',
        animation: 'heavy-impact-reveal',
        lighting: 'metallic-directional',
        environment: 'dark-forge',
      },
      gameplay: {
        damage: null,
        abilities: null,
        cooldown: null,
        recipe: null,
        durability: null,
      },
    },
  ],
  verification: {
    originalTexturesVerified: true,
    originalModelPathsVerified: true,
    modelGeometryIncludedInThisRegistry: false,
    officialDisplayNamesVerified: true,
    individualWeaponAbilitiesVerified: false,
    craftingRecipesVerified: false,
    allowFabricatedGeometry: false,
    allowFabricatedGameplay: false,
  },
};

export const UPLOADED_WEAPON_TEXTURE_URLS: Record<string, string> = {
  'heavy_dagger.png': '/assets/aistudio/heavy_dagger_af2d65ce.png',
  'heavy_dagger2.png': '/assets/aistudio/heavy_dagger2_43cb095a.png',
  'heavy_dagger3.png': '/assets/aistudio/heavy_dagger3_b5bd90b2.png',
  'mace_handheld.png': '/assets/aistudio/mace_handheld_363d7a7a.png',
};

export function resolveUploadedTextureUrl(reference: string): string | null {
  const cleaned = reference
    .replace(/^minecraft:/, '')
    .replace(/^custom\//, '')
    .replace(/^item\//, '')
    .replace(/^textures\/item\//, '')
    .replace(/^textures\//, '')
    .trim();

  const withExt = cleaned.endsWith('.png') ? cleaned : `${cleaned}.png`;
  return (
    UPLOADED_WEAPON_TEXTURE_URLS[cleaned] ??
    UPLOADED_WEAPON_TEXTURE_URLS[withExt] ??
    null
  );
}

export function getWeaponResolvedTextureMap(
  weapon: EmbeddedWeaponEntry,
): Record<string, string> {
  const resolved: Record<string, string> = {};
  for (const [slot, filename] of Object.entries(weapon.textures)) {
    const url = resolveUploadedTextureUrl(filename);
    if (url) {
      resolved[slot] = url;
    }
  }
  return resolved;
}

export function normalizeModelPublicUrl(modelPathOrIdentifier: string): string {
  const stripped = modelPathOrIdentifier.replace(/^minecraft:/, '');
  if (stripped.startsWith('/')) return stripped;
  if (stripped.startsWith('assets/')) return `/${stripped}`;
  if (stripped.endsWith('.json')) return `/assets/minecraft/models/${stripped}`;
  return `/assets/minecraft/models/${stripped}.json`;
}
