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
  /** Optional raw 16x16 pixel matrix for crisp CanvasTexture generation in Three.js */
  pixelGrid?: {
    rows: string[];
    palette: Record<string, string>;
  };
}

type PixelGridSpec = {
  rows: string[];
  palette: Record<string, string>;
};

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
// Authentic 16x16 Minecraft Block & Item Pixel Matrices (Zero Emoji, Zero Blur)
// ---------------------------------------------------------------------------

const PIXEL_GRIDS: Record<string, PixelGridSpec> = {
  'minecraft:obsidian': {
    rows: [
      'ddmmbbddppddbbmd',
      'dmmbddddmbbddmdd',
      'mbddppmmddddbbdd',
      'bddmdddbbmddmmbb',
      'ddmmddddmmbdddmd',
      'mpbbmmbbddddppdd',
      'dbbbddddmmbmdddd',
      'ddmmppddbbbbmmdd',
      'bmddmmmmddddmbbd',
      'ddddmbbddppddddd',
      'ddppddddmbbmmbdd',
      'mbbddmmddddddmbb',
      'ddddmbbddppmmmdd',
      'mmbbddddmbbdddmd',
      'ddmmppmmddddbbmm',
      'bddmddddmbbddddd',
    ],
    palette: {
      d: '#0E0A17',
      b: '#181227',
      m: '#271B3E',
      p: '#3D2763',
    },
  },
  'minecraft:crying_obsidian': {
    rows: [
      'ddmmbbddppddbbmd',
      'dmmbddddmccddmdd',
      'mbddccmmddddbbdd',
      'bddmccdbbmddccbb',
      'ddmmccddmmbdccmd',
      'mpbbccbbddccppdd',
      'dbbbddccmmbmddcc',
      'ddccppddccbbmmdd',
      'bmddccmmccddmbbd',
      'ddccmbcdccbddddd',
      'ddccddddmbbccbdd',
      'mbbddccddccddmbb',
      'ddccmbcdccpmmmdd',
      'mmbbddccmbcdddmd',
      'ddccppmmddccbbmm',
      'bddmddddmbccdddd',
    ],
    palette: {
      d: '#0D0916',
      b: '#1A112B',
      m: '#2B1B48',
      p: '#4E2A85',
      c: '#9F4DFF',
    },
  },
  'minecraft:reinforced_deepslate': {
    rows: [
      'tttttttttttttttt',
      'tsssssssssssssst',
      'tsddccccccccddst',
      'tsdcbbbbbbbbcdst',
      'tsdbddddddddbdst',
      'tsdbddmmmmddbdst',
      'tsdbdmddddmdbdst',
      'tsdbdmddddmdbdst',
      'tsdbdmddddmdbdst',
      'tsdbdmddddmdbdst',
      'tsdbddmmmmddbdst',
      'tsdbddddddddbdst',
      'tsdcbbbbbbbbcdst',
      'tsddccccccccddst',
      'tsssssssssssssst',
      'bbbbbbbbbbbbbbbb',
    ],
    palette: {
      t: '#525963',
      s: '#3E434D',
      c: '#6E8587',
      b: '#20242C',
      d: '#2D313B',
      m: '#4E827F',
    },
  },
  'minecraft:blackstone': {
    rows: [
      'ddddmmmmbbbddddd',
      'ddmmllllmmbbddbd',
      'dmllbbbbddmmddmd',
      'bbddddmmmmbbddbd',
      'ddbbddllllmmbddd',
      'mmmmbbbbddddmmbb',
      'llllllllmmbbddbd',
      'bbbbddmmmmddbbdd',
      'ddmmddbbbbllmmbd',
      'dmllmmddddbbbbdd',
      'bbbbddmmllmmbbdd',
      'ddmmmmbbbbddddmm',
      'mmllbbddmmllmmbd',
      'dbbbddmmmmbbbbdd',
      'ddmmbbbbddllmmdd',
      'bbbbddddmmmmbbdd',
    ],
    palette: {
      d: '#1B1A1F',
      b: '#25242B',
      m: '#312F38',
      l: '#42404B',
    },
  },
  'minecraft:deepslate': {
    rows: [
      'ddmmllbbddmmbbdd',
      'mmbbddmmllllbbdm',
      'bbddllmmbbddddbb',
      'llmmddddbbmmllmm',
      'ddddmmllbbddmmbb',
      'mmbbddddmmmmdddd',
      'bbmmllbbddddllmm',
      'ddbbddmmllbbddbb',
      'llmmbbddddmmllmm',
      'ddddllmmbbddmmbb',
      'mmbbddddllmmdddd',
      'bbmmllmmbbbbllmm',
      'ddbbbbddmmllbbdd',
      'mmllmmbbddddmmbb',
      'bbddddmmllbbdddm',
      'ddmmllbbbbddmmll',
    ],
    palette: {
      d: '#2A2C33',
      b: '#373A42',
      m: '#444852',
      l: '#565B67',
    },
  },
  'minecraft:amethyst_block': {
    rows: [
      'ppppddddmmmmlllp',
      'ppddmmmmllllhhhm',
      'ddmmllllhhhmddpm',
      'mmllhhhmddppmmmm',
      'llhhmdddppmmllhh',
      'hhmdddppmmllllhp',
      'mdddppmmllhhhmpp',
      'ddppmmllhhmdddmm',
      'ppmmllhhmdddppml',
      'mmllhhmdddppmmll',
      'llhhmdddppmmllhh',
      'hhmdddppmmllhhhm',
      'mdddppmmllhhhmdd',
      'ddppmmllhhhmddpp',
      'ppmmllhhhmddppmm',
      'mmllhhhmddppmmll',
    ],
    palette: {
      d: '#4C247D',
      p: '#6B34AC',
      m: '#8F4CE0',
      l: '#B37BF7',
      h: '#E7C9FF',
    },
  },
  'minecraft:netherite_ingot': {
    rows: [
      '................',
      '................',
      '.......oooooooo.',
      '.....oohhhhhmmo.',
      '....ohhhmmmmddo.',
      '...ohhmmddddbbo.',
      '..ohhmddddbbbbo.',
      '.ohhmdddbbbbboo.',
      '.omdddbbbbbooo..',
      '.oddbbbbbooo....',
      '.obbbbbooo......',
      '.ooooo..........',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#1A161D',
      h: '#7B6F79',
      m: '#534952',
      d: '#3E363E',
      b: '#2C262C',
    },
  },
  'minecraft:ominous_trial_key': {
    rows: [
      '................',
      '......oooo......',
      '....ooccccoo....',
      '...ochhccchho...',
      '...ochb..bhco...',
      '...ochhbbchco...',
      '....ooccccoo....',
      '......occo......',
      '......ocbo......',
      '......ocboo.....',
      '......ocbcco....',
      '......ocbo......',
      '......ocbcco....',
      '......obbo......',
      '.......oo.......',
      '................',
    ],
    palette: {
      o: '#121922',
      c: '#2DD4BF',
      h: '#99F6E4',
      b: '#3B5474',
    },
  },
  'minecraft:trial_key': {
    rows: [
      '................',
      '......oooo......',
      '....oowwwwoo....',
      '...owhhwwwhho...',
      '...owhb..bhwo...',
      '...owhhbbwhwo...',
      '....oowwwwoo....',
      '......owwo......',
      '......owbo......',
      '......owboo.....',
      '......owbwwo....',
      '......owbo......',
      '......owbwwo....',
      '......obbo......',
      '.......oo.......',
      '................',
    ],
    palette: {
      o: '#221712',
      w: '#D97736',
      h: '#5EEAD4',
      b: '#7C4128',
    },
  },
  'minecraft:enchanted_golden_apple': {
    rows: [
      '................',
      '........oo......',
      '.......obo......',
      '......obbo......',
      '....ooo.ooo.....',
      '..ooyyyyyyyoo...',
      '.oyyyhhhyyyyyo..',
      '.oyyhhhyyyyyygo.',
      '.oyyyyyyyyyyggo.',
      '.oyyyyyyyyygggo.',
      '.oyyyyyyyyggggo.',
      '..oyyyyygggggo..',
      '...oyyyggggoo...',
      '....ooo..ooo....',
      '................',
      '................',
    ],
    palette: {
      o: '#422B04',
      b: '#6E4A16',
      y: '#FACC15',
      h: '#FEF9C3',
      g: '#CA8A04',
    },
  },
  'minecraft:end_crystal': {
    rows: [
      '................',
      '.......oo.......',
      '......ommo......',
      '.....omhhmo.....',
      '....omhwwhmo....',
      '...omhwpphwmo...',
      '...omhwpphwmo...',
      '....omhwphmo....',
      '.....omhhmo.....',
      '......ommo......',
      '.....oooooo.....',
      '....obbbbbbbo...',
      '...obbddddddbo..',
      '...ooooooooooo..',
      '................',
      '................',
    ],
    palette: {
      o: '#2D0D3E',
      m: '#D946EF',
      h: '#F5D0FE',
      w: '#FFFFFF',
      p: '#A855F7',
      b: '#43384F',
      d: '#1E1B24',
    },
  },
  'minecraft:netherite_block': {
    rows: [
      '................',
      '.oooooooooooooo.',
      '.ohhhhhhhmmmmmo.',
      '.ohmmmmmmmmdddo.',
      '.ohmdddddddddbo.',
      '.ohmdmmddddmdbo.',
      '.ohmdmddddmddbo.',
      '.ohmdmddddmddbo.',
      '.ohmdmmddddmdbo.',
      '.ohmdddddddddbo.',
      '.ohddbbbbbbbbbo.',
      '.omddbbbbbbbbbo.',
      '.odddbbbbbbbbbo.',
      '.obbbbbbbbbbbbo.',
      '.oooooooooooooo.',
      '................',
    ],
    palette: {
      o: '#161218',
      h: '#695F68',
      m: '#4B434B',
      d: '#393239',
      b: '#252026',
    },
  },
  'minecraft:mace': {
    rows: [
      '................',
      '.........oooooo.',
      '........ohhhhmo.',
      '.......ohhmmmdo.',
      '.......ohmmdddo.',
      '.......ommdbbbo.',
      '.......oddbbbo..',
      '......osssooo...',
      '.....osss.......',
      '....owwo........',
      '...owwo.........',
      '..owwo..........',
      '.owwo...........',
      '.ooo............',
      '................',
      '................',
    ],
    palette: {
      o: '#151822',
      h: '#94A3B8',
      m: '#64748B',
      d: '#475569',
      b: '#334155',
      s: '#60A5FA',
      w: '#92400E',
    },
  },
  'minecraft:netherite_sword': {
    rows: [
      '................',
      '.............oo.',
      '............oho.',
      '...........ohmo.',
      '..........ohmo..',
      '.........ohmo...',
      '........ohmo....',
      '.......ohmo.....',
      '....ooohmo......',
      '....omddo.......',
      '...omddo........',
      '..owwoo.........',
      '.owwooo.........',
      '.owwo...........',
      '.ooo............',
      '................',
    ],
    palette: {
      o: '#18141B',
      h: '#7A6E78',
      m: '#4D444C',
      d: '#362F36',
      w: '#5B4031',
    },
  },
  'minecraft:iron_sword': {
    rows: [
      '................',
      '.............oo.',
      '............owo.',
      '...........owmo.',
      '..........owmo..',
      '.........owmo...',
      '........owmo....',
      '.......owmo.....',
      '....ooowmo......',
      '....omddo.......',
      '...omddo........',
      '..obboo.........',
      '.obbooo.........',
      '.obbo...........',
      '.ooo............',
      '................',
    ],
    palette: {
      o: '#1D222B',
      w: '#E2E8F0',
      m: '#94A3B8',
      d: '#64748B',
      b: '#78350F',
    },
  },
  'minecraft:emerald': {
    rows: [
      '................',
      '......oooo......',
      '....oohhhhoo....',
      '...ohhhggggho...',
      '..ohhgggggggdo..',
      '..ohggggdddddo..',
      '..ohggddmmmmmo..',
      '..ohggddmmmmmo..',
      '..ohggggdddddo..',
      '...oggddddmdo...',
      '...oodddddmdo...',
      '....oodddddo....',
      '.....oodddo.....',
      '......oooo......',
      '................',
      '................',
    ],
    palette: {
      o: '#062C17',
      h: '#86EFAC',
      g: '#22C55E',
      m: '#16A34A',
      d: '#15803D',
    },
  },
  'minecraft:enchanted_book': {
    rows: [
      '................',
      '....oooooooo....',
      '...orrrrrrrro...',
      '..orrrgyygrrro..',
      '..orrrgyygrrro..',
      '..orrrrrrrrrro..',
      '..orrrppprrrro..',
      '..orrpwwwprrro..',
      '..orrpwwwprrro..',
      '..orrrppprrrro..',
      '..orrrrrrrrrro..',
      '..oppppppppppo..',
      '...opwwwwwwpo...',
      '....oooooooo....',
      '................',
      '................',
    ],
    palette: {
      o: '#22101A',
      r: '#9F1239',
      g: '#FACC15',
      y: '#FEF08A',
      p: '#7E22CE',
      w: '#E2E8F0',
    },
  },
  'minecraft:potion': {
    rows: [
      '................',
      '......oooo......',
      '......obbo......',
      '.......oo.......',
      '......oggo......',
      '.....ogwwgo.....',
      '....ogppppgo....',
      '...ogppwwppgo...',
      '...ogppppppgo...',
      '...ogppppppgo...',
      '...ogpddddpgo...',
      '....ogddddgo....',
      '.....oooooo.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#1B1A26',
      b: '#92400E',
      g: '#CBD5E1',
      w: '#FFFFFF',
      p: '#A855F7',
      d: '#6B21A8',
    },
  },
  'minecraft:diamond_chestplate': {
    rows: [
      '................',
      '..oooo....oooo..',
      '.ohhhho..ohhhho.',
      '.ohcccoooocccdo.',
      '.ohccccccccccdo.',
      '.ohccchhhccccdo.',
      '..ooccccccddoo..',
      '...occccccddo...',
      '...occccccddo...',
      '...occccccddo...',
      '...occccddddo...',
      '...occccddddo...',
      '...oooooooooo...',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#082F49',
      h: '#A5F3FC',
      c: '#22D3EE',
      d: '#0284C7',
    },
  },
  'minecraft:amethyst_shard': {
    rows: [
      '................',
      '.......ooo......',
      '......ohllo.....',
      '.....ohllppo....',
      '.....ollpppo....',
      '....ollppppo....',
      '....ollppddo....',
      '...ollppdddo....',
      '...olppddddo....',
      '..ooppddddo.....',
      '..oppddddo......',
      '..oopddoo.......',
      '...oooo.........',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#2E1065',
      h: '#F5D0FE',
      l: '#C084FC',
      p: '#9333EA',
      d: '#581C87',
    },
  },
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

  constructor() {
    this.registerCoreAssets();
  }

  private registerCoreAssets(): void {
    // 1. Register procedural 16x16 Minecraft blocks, ores, weapons, armor, potions, books
    const itemMeta: Array<{
      id: string;
      name: string;
      category: MinecraftAssetCategory;
      enchantedGlint?: boolean;
    }> = [
      { id: 'minecraft:obsidian', name: 'Obsidian', category: 'block' },
      { id: 'minecraft:crying_obsidian', name: 'Crying Obsidian', category: 'block' },
      { id: 'minecraft:reinforced_deepslate', name: 'Reinforced Deepslate', category: 'block' },
      { id: 'minecraft:blackstone', name: 'Blackstone', category: 'block' },
      { id: 'minecraft:deepslate', name: 'Deepslate', category: 'block' },
      { id: 'minecraft:amethyst_block', name: 'Block of Amethyst', category: 'block' },
      { id: 'minecraft:amethyst_shard', name: 'Amethyst Shard', category: 'particle' },
      { id: 'minecraft:netherite_ingot', name: 'Netherite Ingot', category: 'ore' },
      { id: 'minecraft:netherite_block', name: 'Block of Netherite', category: 'block' },
      { id: 'minecraft:ominous_trial_key', name: 'Ominous Trial Key', category: 'item' },
      { id: 'minecraft:trial_key', name: 'Trial Key', category: 'item' },
      {
        id: 'minecraft:enchanted_golden_apple',
        name: 'Enchanted Golden Apple',
        category: 'item',
        enchantedGlint: true,
      },
      { id: 'minecraft:end_crystal', name: 'End Crystal', category: 'item' },
      { id: 'minecraft:mace', name: 'Mace', category: 'weapon' },
      { id: 'minecraft:netherite_sword', name: 'Netherite Sword', category: 'weapon' },
      { id: 'minecraft:iron_sword', name: 'Iron Sword', category: 'tool' },
      { id: 'minecraft:emerald', name: 'Emerald', category: 'ore' },
      { id: 'minecraft:enchanted_book', name: 'Enchanted Book', category: 'book', enchantedGlint: true },
      { id: 'minecraft:potion', name: 'Corruption Potion', category: 'potion' },
      { id: 'minecraft:diamond_chestplate', name: 'Diamond Armor', category: 'armor' },
    ];

    for (const entry of itemMeta) {
      const grid = PIXEL_GRIDS[entry.id];
      const dataUrl = grid
        ? compileCrispSvgDataUrl(grid.rows, grid.palette, 16)
        : '';
      this.assets.set(entry.id, {
        id: entry.id,
        namespace: 'minecraft',
        name: entry.name,
        category: entry.category,
        packVersion: this.activeVersion,
        pixelSize: 16,
        dataUrl,
        enchantedGlint: entry.enchantedGlint,
        pixelGrid: grid,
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
    this.packOverrides.set(assetId, overrideUrl);
    // Invalidate previous cached GPU textures/materials for overridden asset
    const prevTex = this.textureCache.get(assetId);
    if (prevTex) {
      prevTex.dispose();
      this.textureCache.delete(assetId);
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
    // Graceful missing-asset fallback: crisp obsidian fallback block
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

  /**
   * Generates or retrieves a crisp NearestFilter Three.js CanvasTexture (zero mipmaps, SRGBColorSpace).
   * Works synchronously for procedural block pixel grids and lazily upgrades for image-URL pack overrides.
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
    let tex: THREE.Texture;

    if (def?.pixelGrid && typeof document !== 'undefined') {
      const size = def.pixelSize || 16;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        for (let y = 0; y < def.pixelGrid.rows.length; y++) {
          const row = def.pixelGrid.rows[y];
          for (let x = 0; x < row.length; x++) {
            const col = def.pixelGrid.palette[row[x]];
            if (col) {
              ctx.fillStyle = col;
              ctx.fillRect(x, y, 1, 1);
            }
          }
        }
      }
      tex = new THREE.CanvasTexture(canvas);
    } else if (def?.dataUrl && typeof document !== 'undefined') {
      const loader = new THREE.TextureLoader();
      tex = loader.load(this.packOverrides.get(normalized) ?? def.dataUrl);
    } else {
      const data = new Uint8Array([14, 10, 23, 255]);
      tex = new THREE.DataTexture(data, 1, 1);
    }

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
      emissive: opts?.emissiveHex ? new THREE.Color(opts.emissiveHex) : new THREE.Color(0x000000),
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
