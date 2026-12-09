import * as THREE from 'three';
import {
  CORRUPTION_ENTRIES,
  REBIRTH_ASSET,
  WATT_STATES,
} from '../../data/corruptionRegistry';
import { UPLOADED_WEAPON_TEXTURE_URLS } from '../../data/weaponArsenalRegistry';

export type MinecraftAssetCategory =
  | 'block'
  | 'item'
  | 'weapon'
  | 'armor'
  | 'tool'
  | 'ore'
  | 'potion'
  | 'book'
  | 'particle'
  | 'corruption'
  | 'watt';

export interface MinecraftAssetDefinition {
  id: string; // e.g. 'minecraft:obsidian' | 'rivalz:corruption/ender'
  namespace: 'minecraft' | 'rivalz';
  name: string;
  category: MinecraftAssetCategory;
  packVersion: string;
  pixelSize: number;
  resourcePackOverrideUrl?: string;
  dataUrl: string;
  enchantedGlint?: boolean;
}

export function compileCrispSvgDataUrl(
  rows: string[],
  palette: Record<string, string>,
  size = 16,
): string {
  const rects: string[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) {
        x += 1;
        continue;
      }
      let span = 1;
      while (x + span < row.length && row[x + span] === ch) {
        span += 1;
      }
      rects.push(
        `<rect x="${x}" y="${y}" width="${span}" height="1" fill="${palette[ch]}"/>`,
      );
      x += span;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// ---------------------------------------------------------------------------
// Authentic Minecraft 1.21.4 Texture Asset Mapping (/public/assets/minecraft)
// ---------------------------------------------------------------------------

const VANILLA_TEXTURE_PATHS: Record<string, string> = {
  'minecraft:obsidian': '/assets/minecraft/textures/block/obsidian.png',
  'minecraft:crying_obsidian':
    '/assets/minecraft/textures/block/crying_obsidian.png',
  'minecraft:reinforced_deepslate':
    '/assets/minecraft/textures/block/reinforced_deepslate_side.png',
  'minecraft:blackstone': '/assets/minecraft/textures/block/blackstone.png',
  'minecraft:deepslate': '/assets/minecraft/textures/block/deepslate.png',
  'minecraft:amethyst_block':
    '/assets/minecraft/textures/block/amethyst_block.png',
  'minecraft:amethyst_shard':
    '/assets/minecraft/textures/item/amethyst_shard.png',
  'minecraft:netherite_ingot':
    '/assets/minecraft/textures/item/netherite_ingot.png',
  'minecraft:netherite_block':
    '/assets/minecraft/textures/block/netherite_block.png',
  'minecraft:ominous_trial_key':
    '/assets/minecraft/textures/item/ominous_trial_key.png',
  'minecraft:trial_key': '/assets/minecraft/textures/item/trial_key.png',
  'minecraft:enchanted_golden_apple':
    '/assets/minecraft/textures/item/golden_apple.png',
  'minecraft:end_crystal': '/assets/minecraft/textures/item/end_crystal.png',
  'minecraft:mace': '/assets/minecraft/textures/item/mace.png',
  'minecraft:netherite_sword':
    '/assets/minecraft/textures/item/netherite_sword.png',
  'minecraft:iron_sword': '/assets/minecraft/textures/item/iron_sword.png',
  'minecraft:emerald': '/assets/minecraft/textures/item/emerald.png',
  'minecraft:enchanted_book':
    '/assets/minecraft/textures/item/enchanted_book.png',
  'minecraft:potion': '/assets/minecraft/textures/item/corruption_potion.png',
  'minecraft:diamond_chestplate':
    '/assets/minecraft/textures/item/diamond_chestplate.png',
};

/**
 * Global Minecraft Asset Engine & Pack Registry.
 * Single centralized system powering pixel sprites, WebGL 3D textures, PBR materials,
 * version-aware resource-pack lookup, and graceful fallback across every page.
 */
class MinecraftAssetRegistryService {
  private readonly assets = new Map<string, MinecraftAssetDefinition>();
  private readonly textureCache = new Map<string, THREE.Texture>();
  private readonly materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly packOverrides = new Map<string, string>();
  private readonly activeVersion = '1.21.4';
  private readonly textureLoader =
    typeof document !== 'undefined' ? new THREE.TextureLoader() : null;

  constructor() {
    this.registerCoreAssets();
  }

  private registerCoreAssets(): void {
    // 1. Register genuine 16x16 Minecraft 1.21.4 blocks, ores, weapons, armor, potions, books
    const itemMeta: Array<{
      id: string;
      name: string;
      category: MinecraftAssetCategory;
      enchantedGlint?: boolean;
    }> = [
      { id: 'minecraft:obsidian', name: 'Obsidian', category: 'block' },
      {
        id: 'minecraft:crying_obsidian',
        name: 'Crying Obsidian',
        category: 'block',
      },
      {
        id: 'minecraft:reinforced_deepslate',
        name: 'Reinforced Deepslate',
        category: 'block',
      },
      { id: 'minecraft:blackstone', name: 'Blackstone', category: 'block' },
      { id: 'minecraft:deepslate', name: 'Deepslate', category: 'block' },
      {
        id: 'minecraft:amethyst_block',
        name: 'Block of Amethyst',
        category: 'block',
      },
      {
        id: 'minecraft:amethyst_shard',
        name: 'Amethyst Shard',
        category: 'particle',
      },
      {
        id: 'minecraft:netherite_ingot',
        name: 'Netherite Ingot',
        category: 'ore',
      },
      {
        id: 'minecraft:netherite_block',
        name: 'Block of Netherite',
        category: 'block',
      },
      {
        id: 'minecraft:ominous_trial_key',
        name: 'Ominous Trial Key',
        category: 'item',
      },
      { id: 'minecraft:trial_key', name: 'Trial Key', category: 'item' },
      {
        id: 'minecraft:enchanted_golden_apple',
        name: 'Enchanted Golden Apple',
        category: 'item',
        enchantedGlint: true,
      },
      { id: 'minecraft:end_crystal', name: 'End Crystal', category: 'item' },
      { id: 'minecraft:mace', name: 'Mace', category: 'weapon' },
      {
        id: 'minecraft:netherite_sword',
        name: 'Netherite Sword',
        category: 'weapon',
      },
      { id: 'minecraft:iron_sword', name: 'Iron Sword', category: 'tool' },
      { id: 'minecraft:emerald', name: 'Emerald', category: 'ore' },
      {
        id: 'minecraft:enchanted_book',
        name: 'Enchanted Book',
        category: 'book',
        enchantedGlint: true,
      },
      { id: 'minecraft:potion', name: 'Corruption Potion', category: 'potion' },
      {
        id: 'minecraft:diamond_chestplate',
        name: 'Diamond Armor',
        category: 'armor',
      },
    ];

    for (const entry of itemMeta) {
      const textureUrl = VANILLA_TEXTURE_PATHS[entry.id] ?? '';
      this.assets.set(entry.id, {
        id: entry.id,
        namespace: 'minecraft',
        name: entry.name,
        category: entry.category,
        packVersion: this.activeVersion,
        pixelSize: 16,
        dataUrl: textureUrl,
        enchantedGlint: entry.enchantedGlint,
      });
    }

    // 2. Register official Corrupted SMP pack Corruption 24x24 assets
    for (const corruption of CORRUPTION_ENTRIES) {
      this.assets.set(`rivalz:corruption/${corruption.id}`, {
        id: `rivalz:corruption/${corruption.id}`,
        namespace: 'rivalz',
        name: corruption.name,
        category: 'corruption',
        packVersion: this.activeVersion,
        pixelSize: 24,
        dataUrl: corruption.iconPath,
      });
    }

    // 3. Register official 16x16 Watt progression assets (-3..+5)
    for (const watt of WATT_STATES) {
      this.assets.set(`rivalz:watt/${watt.level}`, {
        id: `rivalz:watt/${watt.level}`,
        namespace: 'rivalz',
        name: watt.label,
        category: 'watt',
        packVersion: this.activeVersion,
        pixelSize: 16,
        dataUrl: watt.iconPath,
      });
    }

    // 4. Register official 32x32 Rebirth artifact
    this.assets.set('rivalz:item/rebirth', {
      id: 'rivalz:item/rebirth',
      namespace: 'rivalz',
      name: REBIRTH_ASSET.name,
      category: 'item',
      packVersion: this.activeVersion,
      pixelSize: 32,
      dataUrl: REBIRTH_ASSET.iconPath,
    });

    // 5. Register official Mythical Weapon UV sheets
    for (const [filename, url] of Object.entries(UPLOADED_WEAPON_TEXTURE_URLS)) {
      const bare = filename.replace(/\.png$/, '');
      this.assets.set(`rivalz:weapon/${bare}`, {
        id: `rivalz:weapon/${bare}`,
        namespace: 'rivalz',
        name: filename,
        category: 'weapon',
        packVersion: this.activeVersion,
        pixelSize: 8,
        dataUrl: url,
      });
    }
  }

  public getVersion(): string {
    return this.activeVersion;
  }

  public registerResourcePackOverride(assetId: string, overrideUrl: string): void {
    const normalized = assetId.includes(':') ? assetId : `minecraft:${assetId}`;
    this.packOverrides.set(normalized, overrideUrl);
    for (const key of Array.from(this.textureCache.keys())) {
      if (key === normalized || key.startsWith(`${normalized}|`)) {
        this.textureCache.get(key)?.dispose();
        this.textureCache.delete(key);
      }
    }
  }

  public getAsset(assetId: string): MinecraftAssetDefinition | null {
    const normalized = assetId.includes(':') ? assetId : `minecraft:${assetId}`;
    return this.assets.get(normalized) ?? null;
  }

  public getSpriteUrl(assetId: string): string {
    const normalized = assetId.includes(':') ? assetId : `minecraft:${assetId}`;
    const override = this.packOverrides.get(normalized);
    if (override) return override;
    const found = this.assets.get(normalized);
    if (found) return found.dataUrl;
    return this.assets.get('minecraft:obsidian')?.dataUrl ?? '';
  }

  public getAllIds(): string[] {
    return Array.from(this.assets.keys());
  }

  public validateRegistry(): {
    valid: boolean;
    totalAssets: number;
    missingIds: string[];
  } {
    const missingIds: string[] = [];
    for (const [id, def] of this.assets.entries()) {
      if (!def.dataUrl) missingIds.push(id);
    }
    return {
      valid: missingIds.length === 0,
      totalAssets: this.assets.size,
      missingIds,
    };
  }

  private configurePixelTexture(
    tex: THREE.Texture,
    repeatX: number,
    repeatY: number,
  ): void {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
  }

  /**
   * Generates or retrieves a crisp NearestFilter Three.js Texture (zero mipmaps, SRGBColorSpace)
   * backed by the genuine local Minecraft 1.21.4 PNG textures.
   */
  public getThreeTexture(
    assetId: string,
    repeatX = 1,
    repeatY = 1,
  ): THREE.Texture {
    const normalized = assetId.includes(':') ? assetId : `minecraft:${assetId}`;
    const cacheKey = `${normalized}|${repeatX}x${repeatY}`;
    const cached = this.textureCache.get(cacheKey);
    if (cached) return cached;

    const def = this.assets.get(normalized) ?? this.assets.get('minecraft:obsidian');
    const url = this.packOverrides.get(normalized) ?? def?.dataUrl;

    let tex: THREE.Texture;
    if (url && this.textureLoader) {
      tex = this.textureLoader.load(url, (loaded) => {
        this.configurePixelTexture(loaded, repeatX, repeatY);
      });
    } else {
      const data = new Uint8Array([14, 10, 23, 255]);
      tex = new THREE.DataTexture(data, 1, 1);
    }

    this.configurePixelTexture(tex, repeatX, repeatY);
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  public getBlockMaterial(
    assetId: string,
    opts?: {
      repeat?: [number, number];
      roughness?: number;
      metalness?: number;
      emissiveHex?: string;
      emissiveIntensity?: number;
      tintHex?: string;
    },
  ): THREE.MeshStandardMaterial {
    const repX = opts?.repeat?.[0] ?? 1;
    const repY = opts?.repeat?.[1] ?? 1;
    const key = [
      assetId,
      repX,
      repY,
      opts?.roughness ?? 0.42,
      opts?.metalness ?? 0.55,
      opts?.emissiveHex ?? 'none',
      opts?.emissiveIntensity ?? 0,
      opts?.tintHex ?? '#ffffff',
    ].join('|');

    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const map = this.getThreeTexture(assetId, repX, repY);
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: opts?.tintHex ?? '#ffffff',
      roughness: opts?.roughness ?? 0.42,
      metalness: opts?.metalness ?? 0.55,
      emissive: opts?.emissiveHex
        ? new THREE.Color(opts.emissiveHex)
        : new THREE.Color(0x000000),
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    });
    this.materialCache.set(key, mat);
    return mat;
  }

  public disposeAllGpuCaches(): void {
    this.textureCache.forEach((t) => t.dispose());
    this.textureCache.clear();
    this.materialCache.forEach((m) => m.dispose());
    this.materialCache.clear();
  }
}

export const minecraftAssetEngine = new MinecraftAssetRegistryService();
