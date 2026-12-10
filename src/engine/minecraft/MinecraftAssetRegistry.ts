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
  'minecraft:elytra': compileCrispSvgDataUrl(
    [
      '................',
      '..KKKK....KKKK..',
      '.KSSPPK..KPPSSK.',
      '.KSPPPKKKKPPPSK.',
      'KSSPPPMMMPPPSSK.',
      'KSPPPPMMMPPPPSK.',
      'KSPPPMMMMPPPPSK.',
      'KSPPPKMMMKPPPSK.',
      'KSPPK.KKK.KPPSK.',
      'KSSPK.....KPSSK.',
      '.KSPK.....KPSK..',
      '.KSSK.....KSSK..',
      '..KKK.....KKK...',
      '................',
      '................',
      '................',
    ],
    { K: '#1A1826', S: '#7E7B94', P: '#9E9BB8', M: '#57546D' },
  ),
  'minecraft:tnt_minecart': compileCrispSvgDataUrl(
    [
      '................',
      '.....RRRRRR.....',
      '....RWWWWWRR....',
      '....RWKKKWRR....',
      '....RRRRRRRR....',
      '..KKKKKKKKKKKK..',
      '.KSSSSSSSSSSSSK.',
      '.KSIIIIIIIIIIKS.',
      '.KSIIIIIIIIIIKS.',
      '.KSSSSSSSSSSSSK.',
      '..KKKKKKKKKKKK..',
      '...KKK....KKK...',
      '...KSK....KSK...',
      '...KKK....KKK...',
      '................',
      '................',
    ],
    {
      R: '#DC2626',
      W: '#F3F4F6',
      K: '#18181B',
      S: '#52525B',
      I: '#3F3F46',
    },
  ),
  'minecraft:respawn_anchor': compileCrispSvgDataUrl(
    [
      '..KKKKKKKKKKKK..',
      '.KOOOPPPPPPOOK..',
      '.KOPGGGGGGGGPOK.',
      '.KOPGAAAAAAAPOK.',
      '.KOPGAAAAAAAPOK.',
      '.KOOOPPPPPPOOK..',
      '.KOOOOOOOOOOOOK.',
      '.KOOOKKKKKKOOOK.',
      '.KOOKPPPPPPKOOK.',
      '.KOOKPAAAAPKOOK.',
      '.KOOOKKKKKKOOOK.',
      '.KOOOOOOOOOOOOK.',
      '..KKKKKKKKKKKK..',
      '................',
      '................',
      '................',
    ],
    {
      K: '#09070F',
      O: '#1E152E',
      P: '#6D28D9',
      G: '#A855F7',
      A: '#F59E0B',
    },
  ),
  'minecraft:red_bed': compileCrispSvgDataUrl(
    [
      '................',
      '................',
      '..KKKK..........',
      '.KWWWWK.........',
      '.KWWWWKKKKKKKK..',
      '.KWWWWRRRRRRRRK.',
      '.KWWWWRRRRRRRRK.',
      '.KBBBBBBBBBBBBK.',
      '.KBBBBBBBBBBBBK.',
      '.KBBK......KBBK.',
      '.KBBK......KBBK.',
      '..KK........KK..',
      '................',
      '................',
      '................',
      '................',
    ],
    { K: '#181412', W: '#E5E7EB', R: '#DC2626', B: '#7C4A26' },
  ),
  'minecraft:shield': compileCrispSvgDataUrl(
    [
      '...KKKKKKKKKK...',
      '..KIIIIIIIIIIK..',
      '.KISSBBBBBBSSIK.',
      '.KISBWWWWWWBSIK.',
      '.KISBWSSSSWBSIK.',
      '.KISBWWWWWWBSIK.',
      '.KISBWWWWWWBSIK.',
      '.KISBBBBBBBBSIK.',
      '..KISSBBBBSSIK..',
      '..KIIISSSSIIIK..',
      '...KIIIIIIIIK...',
      '....KIIIIIIK....',
      '.....KIIIIK.....',
      '......KKKK......',
      '................',
      '................',
    ],
    { K: '#181412', I: '#9CA3AF', S: '#6B7280', B: '#7C4A26', W: '#5C3419' },
  ),
  'minecraft:clock': compileCrispSvgDataUrl(
    [
      '....KKKKKKKK....',
      '...KGGGGGGGGK...',
      '..KGGYYYYYYGGK..',
      '.KGYBBBBBBBYYGK.',
      '.KGYBBSSSSBBYGK.',
      'KGYBBSSSSSSBBYGK',
      'KGYBBSSCCSSBBYGK',
      'KGYBBSSSSSSBBYGK',
      'KGYBBBBBBBBBBYGK',
      '.KGYBDDDDDDBYGK.',
      '.KGYDDDDDDDDYGK.',
      '..KGGYYYYYYGGK..',
      '...KGGGGGGGGK...',
      '....KKKKKKKK....',
      '................',
      '................',
    ],
    {
      K: '#181412',
      G: '#D97706',
      Y: '#FBBF24',
      B: '#1E293B',
      S: '#38BDF8',
      C: '#FDE047',
      D: '#0F172A',
    },
  ),
  'minecraft:spyglass': compileCrispSvgDataUrl(
    [
      '................',
      '..........KKKK..',
      '.........KAAAPK.',
      '........KAAAAPK.',
      '.......KCCCCPK..',
      '......KCCCCCK...',
      '.....KGGGGGK....',
      '....KGGGGGK.....',
      '...KCCCCCK......',
      '..KCCCCCK.......',
      '.KGGGGGK........',
      '.KGGGGK.........',
      '..KKKK..........',
      '................',
      '................',
      '................',
    ],
    { K: '#181412', A: '#A855F7', P: '#E9D5FF', C: '#B45309', G: '#D97706' },
  ),
  'minecraft:writable_book': compileCrispSvgDataUrl(
    [
      '................',
      '..KKKKKKKKKK....',
      '.KBBBBBBBBBBK...',
      '.KBRRRRRRRRRK...',
      '.KBRWWWRRRRRK.KK',
      '.KBRRRRRRRRRKKWK',
      '.KBRWWWRRRRRKWWK',
      '.KBRRRRRRRRKWWK.',
      '.KBRRRRRRRKWWK..',
      '.KBBBBBBBBKKK...',
      '.KWWWWWWWWK.....',
      '..KKKKKKKK......',
      '................',
      '................',
      '................',
      '................',
    ],
    { K: '#141118', B: '#5C3419', R: '#7C4A26', W: '#F3F4F6' },
  ),
  'minecraft:diamond_helmet': compileCrispSvgDataUrl(
    [
      '................',
      '................',
      '....KKKKKKKK....',
      '...KDDDDDDDDK...',
      '..KDDLLLLLLDDK..',
      '..KDLDDDDDDLDK..',
      '..KDDDDDDDDDDK..',
      '..KDDKKDDKKDDK..',
      '..KDDK.KK.KDDK..',
      '..KDDK....KDDK..',
      '..KKK......KKK..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    { K: '#0D1E24', D: '#22D3EE', L: '#A5F3FC' },
  ),
  'minecraft:diamond_leggings': compileCrispSvgDataUrl(
    [
      '................',
      '...KKKKKKKKKK...',
      '..KDDDDDDDDDDK..',
      '..KDDLLLLLLDDK..',
      '..KDDDDDDDDDDK..',
      '..KDDDDKKDDDDK..',
      '..KDDDK..KDDDK..',
      '..KDDDK..KDDDK..',
      '..KDDDK..KDDDK..',
      '..KDDDK..KDDDK..',
      '..KDDDK..KDDDK..',
      '..KDDDK..KDDDK..',
      '..KDDDK..KDDDK..',
      '..KKKK....KKKK..',
      '................',
      '................',
    ],
    { K: '#0D1E24', D: '#22D3EE', L: '#A5F3FC' },
  ),
  'minecraft:diamond_boots': compileCrispSvgDataUrl(
    [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..KKKK....KKKK..',
      '..KDDK....KDDK..',
      '..KDLK....KLDK..',
      '..KDDK....KDDK..',
      '.KDDDK....KDDDK.',
      '.KDDDK....KDDDK.',
      '.KKKKK....KKKKK.',
      '................',
      '................',
      '................',
    ],
    { K: '#0D1E24', D: '#22D3EE', L: '#A5F3FC' },
  ),
  'minecraft:diamond_sword': compileCrispSvgDataUrl(
    [
      '.............KKK',
      '............KLLK',
      '...........KLDDK',
      '..........KLDDK.',
      '.........KLDDK..',
      '........KLDDK...',
      '.......KLDDK....',
      '..KK..KLDDK.....',
      '..KDK.KDDK......',
      '...KDKDDK.......',
      '....KDDK........',
      '...KBBKDK.......',
      '..KBBK..KK......',
      '.KBBK...........',
      '.KKK............',
      '................',
    ],
    { K: '#0D1E24', D: '#22D3EE', L: '#A5F3FC', B: '#7C4A26' },
  ),
  'minecraft:totem_of_undying': compileCrispSvgDataUrl(
    [
      '.....KKKKKK.....',
      '....KYYYYYYK....',
      '...KYYGGGGYYK...',
      '..KYYGEEEEGYYK..',
      '.KKKKGGGGGGKKKK.',
      'KYYYGGGGGGGGYYYK',
      '.KKKKGGGGGGKKKK.',
      '...KKGGGGGGKK...',
      '....KGGYYGGK....',
      '....KGGYYGGK....',
      '.....KGGGGK.....',
      '.....KGGGGK.....',
      '......KKKK......',
      '................',
      '................',
      '................',
    ],
    { K: '#1A1405', G: '#D97706', Y: '#FACC15', E: '#22C55E' },
  ),
  'minecraft:bow': compileCrispSvgDataUrl(
    [
      '......KKKK......',
      '....KKBBBBK.....',
      '...KBBKKKKWK....',
      '..KBBK....K.K...',
      '.KBBK.....K..K..',
      '.KBK......K.....',
      'KBBK......K.....',
      'KBBK......K.....',
      'KBBK......K.....',
      '.KBK......K.....',
      '.KBBK.....K..K..',
      '..KBBK....K.K...',
      '...KBBKKKKWK....',
      '....KKBBBBK.....',
      '......KKKK......',
      '................',
    ],
    { K: '#1A130D', B: '#92400E', W: '#E5E7EB' },
  ),
  'minecraft:crossbow': compileCrispSvgDataUrl(
    [
      '....KKKKKKKK....',
      '..KKBBBBBBBBKK..',
      '.KBBKKKWWKKKBBK.',
      '.KBK..KIIK..KBK.',
      'KBK..KISSIK..KBK',
      'KK...KISSIK...KK',
      '....KIIIIIIK....',
      '....KBBWWBBK....',
      '.....KBBBBK.....',
      '......KBBK......',
      '......KBBK......',
      '.......KK.......',
      '................',
      '................',
      '................',
      '................',
    ],
    { K: '#141418', B: '#7C4A26', I: '#9CA3AF', S: '#4ADE80', W: '#E5E7EB' },
  ),
  'minecraft:chorus_fruit': compileCrispSvgDataUrl(
    [
      '......KKKK......',
      '....KKPPPPKK....',
      '...KPPLLLLPPK...',
      '..KPPPLLLLPPPK..',
      '..KPPPPPPPPPPK..',
      '.KPPPPPPPPPPPPK.',
      '.KPPDDPPPPDDPPK.',
      '.KPPDDPPPPDDPPK.',
      '..KPPPPPPPPPPK..',
      '..KPPPDDDDPPPK..',
      '...KPPPPPPPPK...',
      '....KKPPPPKK....',
      '......KKKK......',
      '................',
      '................',
      '................',
    ],
    { K: '#1A0B24', P: '#9333EA', L: '#D8B4FE', D: '#581C87' },
  ),
  'minecraft:water_bucket': compileCrispSvgDataUrl(
    [
      '................',
      '....KKKKKKKK....',
      '...KIIIIIIIIK...',
      '..KISSSSSSSSIK..',
      '..KIBBBBBBBBIK..',
      '..KIWBBBBBBWIK..',
      '..KIBBBBBBBBIK..',
      '..KISSSSSSSSIK..',
      '...KISSSSSSIK...',
      '...KISSSSSSIK...',
      '....KISSSSIK....',
      '....KIIIIIIK....',
      '.....KKKKKK.....',
      '................',
      '................',
      '................',
    ],
    { K: '#18181B', I: '#D4D4D8', S: '#71717A', B: '#2563EB', W: '#60A5FA' },
  ),
  'minecraft:lava_bucket': compileCrispSvgDataUrl(
    [
      '................',
      '....KKKKKKKK....',
      '...KIIIIIIIIK...',
      '..KISSSSSSSSIK..',
      '..KIOOOOOOOOIK..',
      '..KIYOOOOOOYIK..',
      '..KIOOOOOOOOIK..',
      '..KISSSSSSSSIK..',
      '...KISSSSSSIK...',
      '...KISSSSSSIK...',
      '....KISSSSIK....',
      '....KIIIIIIK....',
      '.....KKKKKK.....',
      '................',
      '................',
      '................',
    ],
    { K: '#18181B', I: '#D4D4D8', S: '#71717A', O: '#EA580C', Y: '#FACC15' },
  ),
  'minecraft:ender_pearl': compileCrispSvgDataUrl(
    [
      '................',
      '.....KKKKKK.....',
      '...KKTTTTTTKK...',
      '..KTTLLLLLLTTK..',
      '.KTTLLGGGGLLTTK.',
      '.KTTLGGGGGGTTTK.',
      '.KTTGGGGGGGTTTK.',
      '.KTTGGDDDDGTTTK.',
      '.KTTTDDDDDDTTTK.',
      '..KTTTDDDDTTTK..',
      '...KKTTTTTTKK...',
      '.....KKKKKK.....',
      '................',
      '................',
      '................',
      '................',
    ],
    { K: '#041A1A', T: '#0D9488', L: '#5EEAD4', G: '#14B8A6', D: '#115E59' },
  ),
  'minecraft:tipped_arrow': compileCrispSvgDataUrl(
    [
      '...........KKKK.',
      '..........KPPPK.',
      '.........KPPPK..',
      '........KBBPK...',
      '.......KBBBK....',
      '......KBBBK.....',
      '.....KBBBK......',
      '....KBBBK.......',
      '..KKBBBK........',
      '.KWWBBK.........',
      '.KWWWK..........',
      '.KWWK...........',
      '..KK............',
      '................',
      '................',
      '................',
    ],
    { K: '#18181B', P: '#A855F7', B: '#7C4A26', W: '#E5E7EB' },
  ),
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
      { id: 'minecraft:elytra', name: 'Elytra', category: 'item' },
      { id: 'minecraft:tnt_minecart', name: 'TNT Minecart', category: 'item' },
      {
        id: 'minecraft:respawn_anchor',
        name: 'Respawn Anchor',
        category: 'block',
      },
      { id: 'minecraft:red_bed', name: 'Bed', category: 'block' },
      { id: 'minecraft:shield', name: 'Shield', category: 'armor' },
      { id: 'minecraft:clock', name: 'Clock', category: 'tool' },
      { id: 'minecraft:spyglass', name: 'Spyglass', category: 'tool' },
      {
        id: 'minecraft:writable_book',
        name: 'Book and Quill',
        category: 'book',
      },
      {
        id: 'minecraft:diamond_helmet',
        name: 'Diamond Helmet',
        category: 'armor',
      },
      {
        id: 'minecraft:diamond_leggings',
        name: 'Diamond Leggings',
        category: 'armor',
      },
      {
        id: 'minecraft:diamond_boots',
        name: 'Diamond Boots',
        category: 'armor',
      },
      {
        id: 'minecraft:diamond_sword',
        name: 'Diamond Sword',
        category: 'weapon',
      },
      {
        id: 'minecraft:totem_of_undying',
        name: 'Totem of Undying',
        category: 'item',
      },
      { id: 'minecraft:bow', name: 'Bow', category: 'weapon' },
      { id: 'minecraft:crossbow', name: 'Crossbow', category: 'weapon' },
      { id: 'minecraft:chorus_fruit', name: 'Chorus Fruit', category: 'item' },
      { id: 'minecraft:water_bucket', name: 'Water Bucket', category: 'tool' },
      { id: 'minecraft:lava_bucket', name: 'Lava Bucket', category: 'tool' },
      { id: 'minecraft:ender_pearl', name: 'Ender Pearl', category: 'item' },
      { id: 'minecraft:tipped_arrow', name: 'Tipped Arrow', category: 'item' },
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
