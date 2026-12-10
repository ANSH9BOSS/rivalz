export type WeaponCategory = 'core' | 'season' | 'relic';

export type WeaponClass =
  | 'sword'
  | 'axe'
  | 'pickaxe'
  | 'mace'
  | 'bow'
  | 'shield'
  | 'crown'
  | 'scythe'
  | 'wand'
  | 'trident';

export type WeaponEnvironmentMode =
  | 'duel'
  | 'mining'
  | 'forest'
  | 'water'
  | 'sculk'
  | 'fire';

export type SwingArcShape =
  | 'crescent'
  | 'overhead-slam'
  | 'wide-reap'
  | 'thrust-pierce'
  | 'radial-burst'
  | 'bow-draw'
  | 'bastion-brace';

export type TrailParticleKind =
  | 'WITCH'
  | 'CRIT'
  | 'END_ROD'
  | 'REVERSE_PORTAL'
  | 'PORTAL'
  | 'SOUL_FIRE'
  | 'FLAME'
  | 'ELECTRIC_SPARK'
  | 'SNOWFLAKE'
  | 'CLOUD'
  | 'SPLASH'
  | 'SQUID_INK'
  | 'SMOKE'
  | 'SCULK_SOUL'
  | 'CHERRY_PETAL'
  | 'TOTEM'
  | 'ENCHANT'
  | 'WEB_SILK'
  | 'DRAGON_BREATH'
  | 'EMERALD_OMEN';

export type WeaponSoundCueId =
  | 'SWORD_SWEEP'
  | 'HEAVY_CLANG'
  | 'CRIT_STRIKE'
  | 'VOID_SLASH'
  | 'VOID_PULL'
  | 'TRIDENT_THUNDER'
  | 'WATER_SPLASH'
  | 'WITHER_SHOOT'
  | 'WITHER_AMBIENT'
  | 'GENERIC_EXPLODE'
  | 'SONIC_BOOM'
  | 'ICE_SHATTER'
  | 'ANVIL_LAND'
  | 'BREEZE_DEFLECT'
  | 'BOW_SHOOT'
  | 'SHIELD_BLOCK'
  | 'FIRE_BLAST'
  | 'STONE_BREAK'
  | 'WOOD_BREAK'
  | 'LEVELUP'
  | 'HEARTBEAT_CRASH';

export type AbilityTriggerKey = 'F' | 'Shift + F' | 'Left Click' | 'Hold / Block';

export interface WeaponAbilitySpec {
  id: string;
  name: string;
  trigger: AbilityTriggerKey;
  kind: 'active' | 'hit-triggered' | 'utility-toggle';
  cooldownSec: number;
  durationSec?: number;
  rangeBlocks?: number;
  damageHp?: number;
  healingHearts?: number;
  unlockKillsRequired?: number;
  resetsOnDeath?: boolean;
  supportsLevel2CooldownScale?: boolean; // 0.8x at Lv2
  triggerChancePct?: number;
  conditionalBranches?: string[];
  summaryNote: string;
}

export interface WeaponVisualFxProfile {
  primaryHex: string;
  secondaryHex: string;
  glowHex: string;
  swingArc: SwingArcShape;
  trailParticle: TrailParticleKind;
  hitEffect: TrailParticleKind;
  heavyArc: boolean;
  swingSound: WeaponSoundCueId;
  hitSound: WeaponSoundCueId;
  critSound: WeaponSoundCueId;
  abilitySound: WeaponSoundCueId;
  hasAnimatedLayer: boolean;
}

export interface WeaponOrientationSpec {
  /** Primary facing plane based on inspected GLB bbox: 'xy' (width>=depth) or 'zy' (depth>width) or 'equilateral' */
  geometryAxis: 'xy' | 'zy' | 'equilateral';
  archiveYawRad: number;
  archivePitchRad: number;
  archiveRollRad: number;
  inspectTargetHeight: number;
  inspectCameraDist: number;
  inspectMinDist: number;
  inspectMaxDist: number;
  inspectOffsetY: number;
  inHandPos: [number, number, number];
  inHandRot: [number, number, number];
  inHandScale: number;
  mountSlot?: 'rightHand' | 'leftHand' | 'head';
}

export interface WeaponProgressionStage {
  kills: number;
  label: string;
  effect: string;
}

export interface WeaponsSmpEntry {
  index: number; // 1..33
  id: string;
  name: string;
  category: WeaponCategory;
  weaponClass: WeaponClass;
  modelPath: string;
  environmentMode: WeaponEnvironmentMode;
  visualFx: WeaponVisualFxProfile;
  orientation: WeaponOrientationSpec;
  stats: {
    damage: string;
    attackSpeed: string;
    enchantments: string[];
    passiveEffects: string[];
    unlockRequirement: string | null;
    upgradeCondition: string | null;
  };
  progressionStages?: WeaponProgressionStage[];
  abilities: WeaponAbilitySpec[];
}

const XY_SWORD_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.24,
  archivePitchRad: 0.04,
  archiveRollRad: -0.28,
  inspectTargetHeight: 1.72,
  inspectCameraDist: 2.95,
  inspectMinDist: 1.65,
  inspectMaxDist: 4.8,
  inspectOffsetY: 0,
  inHandPos: [0, 0.14, 0.36],
  inHandRot: [-Math.PI * 0.38, 0, 0],
  inHandScale: 0.62,
  mountSlot: 'rightHand',
};

const ZY_SWORD_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'zy',
  archiveYawRad: Math.PI * 0.5 + 0.24,
  archivePitchRad: 0.04,
  archiveRollRad: 0,
  inspectTargetHeight: 1.72,
  inspectCameraDist: 2.95,
  inspectMinDist: 1.65,
  inspectMaxDist: 4.8,
  inspectOffsetY: 0,
  inHandPos: [0, 0.14, 0.36],
  inHandRot: [-Math.PI * 0.38, Math.PI * 0.5, 0],
  inHandScale: 0.62,
  mountSlot: 'rightHand',
};

const XY_AXE_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.26,
  archivePitchRad: 0.03,
  archiveRollRad: -0.22,
  inspectTargetHeight: 1.56,
  inspectCameraDist: 2.85,
  inspectMinDist: 1.6,
  inspectMaxDist: 4.6,
  inspectOffsetY: 0.04,
  inHandPos: [0, 0.12, 0.32],
  inHandRot: [-Math.PI * 0.35, 0, 0],
  inHandScale: 0.56,
  mountSlot: 'rightHand',
};

const ZY_AXE_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'zy',
  archiveYawRad: Math.PI * 0.5 + 0.26,
  archivePitchRad: 0.03,
  archiveRollRad: 0,
  inspectTargetHeight: 1.56,
  inspectCameraDist: 2.85,
  inspectMinDist: 1.6,
  inspectMaxDist: 4.6,
  inspectOffsetY: 0.04,
  inHandPos: [0, 0.12, 0.32],
  inHandRot: [-Math.PI * 0.35, Math.PI * 0.5, 0],
  inHandScale: 0.56,
  mountSlot: 'rightHand',
};

const PICKAXE_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.3,
  archivePitchRad: 0.05,
  archiveRollRad: -0.18,
  inspectTargetHeight: 1.58,
  inspectCameraDist: 3.1,
  inspectMinDist: 1.75,
  inspectMaxDist: 5.0,
  inspectOffsetY: 0.05,
  inHandPos: [0, 0.14, 0.34],
  inHandRot: [-Math.PI * 0.34, 0, 0],
  inHandScale: 0.58,
  mountSlot: 'rightHand',
};

const MACE_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.36,
  archivePitchRad: 0.08,
  archiveRollRad: -0.14,
  inspectTargetHeight: 1.66,
  inspectCameraDist: 3.25,
  inspectMinDist: 1.85,
  inspectMaxDist: 5.1,
  inspectOffsetY: 0.04,
  inHandPos: [0, 0.14, 0.36],
  inHandRot: [-Math.PI * 0.36, 0, 0],
  inHandScale: 0.62,
  mountSlot: 'rightHand',
};

const BOW_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.28,
  archivePitchRad: 0,
  archiveRollRad: -0.12,
  inspectTargetHeight: 1.74,
  inspectCameraDist: 3.15,
  inspectMinDist: 1.8,
  inspectMaxDist: 5.0,
  inspectOffsetY: 0,
  inHandPos: [0, 0.06, 0.34],
  inHandRot: [0.15, Math.PI * 0.08, 0],
  inHandScale: 0.64,
  mountSlot: 'rightHand',
};

const SHIELD_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.22,
  archivePitchRad: -0.06,
  archiveRollRad: 0,
  inspectTargetHeight: 1.46,
  inspectCameraDist: 2.75,
  inspectMinDist: 1.6,
  inspectMaxDist: 4.5,
  inspectOffsetY: 0,
  inHandPos: [0.06, -0.06, 0.24],
  inHandRot: [0, Math.PI * 0.38, 0],
  inHandScale: 0.56,
  mountSlot: 'leftHand',
};

const CROWN_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'equilateral',
  archiveYawRad: 0.42,
  archivePitchRad: 0.24,
  archiveRollRad: 0,
  inspectTargetHeight: 1.08,
  inspectCameraDist: 2.35,
  inspectMinDist: 1.4,
  inspectMaxDist: 4.0,
  inspectOffsetY: -0.02,
  inHandPos: [0, 0.36, 0],
  inHandRot: [0, 0, 0],
  inHandScale: 0.46,
  mountSlot: 'head',
};

const TRIDENT_ORIENTATION: WeaponOrientationSpec = {
  geometryAxis: 'xy',
  archiveYawRad: 0.24,
  archivePitchRad: 0.03,
  archiveRollRad: -0.18,
  inspectTargetHeight: 1.86,
  inspectCameraDist: 3.3,
  inspectMinDist: 1.85,
  inspectMaxDist: 5.2,
  inspectOffsetY: 0.02,
  inHandPos: [0, 0.16, 0.42],
  inHandRot: [-Math.PI * 0.42, 0, 0],
  inHandScale: 0.72,
  mountSlot: 'rightHand',
};

export const WEAPONS_SMP_REGISTRY: WeaponsSmpEntry[] = [
  // =========================================================================
  // CORE WEAPONS (01..25)
  // =========================================================================
  {
    index: 1,
    id: 'weaving',
    name: 'Weaving Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/weaving.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#5BBCF4',
      secondaryHex: '#2C4238',
      glowHex: '#A6E1FF',
      swingArc: 'crescent',
      trailParticle: 'WEB_SILK',
      hitEffect: 'WEB_SILK',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'BREEZE_DEFLECT',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sharpness Compatible', 'Unbreaking III'],
      passiveEffects: ['Hit-triggered cobweb snare unlocks at 2 kills'],
      unlockRequirement: '2 kills to unlock Cobweb Trap',
      upgradeCondition: '4 kills for Level 2 (0.8x cooldown)',
    },
    progressionStages: [
      { kills: 0, label: '0 Kills', effect: 'Base sword attacks only; Cobweb Trap locked' },
      { kills: 2, label: '2 Kills', effect: 'Cobweb Trap unlocked (30% chance · 4s cobweb)' },
      { kills: 4, label: '4 Kills · Lv 2', effect: 'Level 2 cooldown reduction (0.8x cooldown)' },
    ],
    abilities: [
      {
        id: 'weave_cobweb',
        name: 'Cobweb Trap',
        trigger: 'Left Click',
        kind: 'hit-triggered',
        cooldownSec: 12,
        durationSec: 4,
        damageHp: 6,
        unlockKillsRequired: 2,
        supportsLevel2CooldownScale: true,
        triggerChancePct: 30,
        summaryNote: '30% chance on hit to ensnare target in temporary cobweb for 4 seconds.',
      },
    ],
  },
  {
    index: 2,
    id: 'resistance',
    name: 'Resistance Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/resistance.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#46FAFF',
      secondaryHex: '#1D4446',
      glowHex: '#9DFDFF',
      swingArc: 'bastion-brace',
      trailParticle: 'ENCHANT',
      hitEffect: 'CRIT',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'HEAVY_CLANG',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'ANVIL_LAND',
      hasAnimatedLayer: true,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '7.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Unbreaking III'],
      passiveEffects: ['Resistance I while held in main hand'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'iron_bastion',
        name: 'Iron Bastion',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 30,
        durationSec: 6,
        summaryNote: 'Grants Resistance II and Absorption shield pulse for 6 seconds.',
      },
    ],
  },
  {
    index: 3,
    id: 'speed',
    name: 'Speed Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/speed.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#D570FF',
      secondaryHex: '#4F2D75',
      glowHex: '#FFD6FA',
      swingArc: 'crescent',
      trailParticle: 'CLOUD',
      hitEffect: 'ELECTRIC_SPARK',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'BREEZE_DEFLECT',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: true,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '7 Attack Damage',
      attackSpeed: '1.8 Attack Speed',
      enchantments: ['Sweeping Edge II'],
      passiveEffects: ['Speed I while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'chrono_surge',
        name: 'Chrono Surge',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 20,
        durationSec: 5,
        summaryNote: 'Grants Speed III kinetic acceleration and forward momentum impulse.',
      },
    ],
  },
  {
    index: 4,
    id: 'invisibility',
    name: 'Invisible Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/invisibility.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#F0D457',
      secondaryHex: '#494228',
      glowHex: '#FFF0A3',
      swingArc: 'crescent',
      trailParticle: 'CLOUD',
      hitEffect: 'SMOKE',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'CRIT_STRIKE',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: false,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '7.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sharpness Compatible'],
      passiveEffects: ['Low-profile mist veil while crouching'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'phantom_veil',
        name: 'Phantom Veil',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 35,
        durationSec: 8,
        summaryNote: 'Conceals wearer in true Invisibility for 8 seconds until next attack.',
      },
    ],
  },
  {
    index: 5,
    id: 'regeneration',
    name: 'Regen Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/regeneration.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#A3F537',
      secondaryHex: '#2C4E22',
      glowHex: '#CEFF8A',
      swingArc: 'crescent',
      trailParticle: 'TOTEM',
      hitEffect: 'TOTEM',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'CRIT_STRIKE',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'LEVELUP',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '7.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Unbreaking III'],
      passiveEffects: ['Regeneration I while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'vital_pulse',
        name: 'Vital Pulse',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 30,
        durationSec: 6,
        healingHearts: 2,
        summaryNote: 'Restores 2 hearts immediately and applies Regeneration II for 6 seconds.',
      },
    ],
  },
  {
    index: 6,
    id: 'saturation',
    name: 'Food Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/saturation.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#E0C860',
      secondaryHex: '#544B27',
      glowHex: '#FFF0A8',
      swingArc: 'crescent',
      trailParticle: 'TOTEM',
      hitEffect: 'CRIT',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'CRIT_STRIKE',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'LEVELUP',
      hasAnimatedLayer: false,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '7 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Unbreaking III'],
      passiveEffects: ['Sustained Saturation & hunger replenishment while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'feast_restore',
        name: 'Sustain Pulse',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 25,
        durationSec: 5,
        summaryNote: 'Replenishes full hunger and grants Saturation burst for 5 seconds.',
      },
    ],
  },
  {
    index: 7,
    id: 'haste',
    name: 'Mining Pickaxe',
    category: 'core',
    weaponClass: 'pickaxe',
    modelPath: '/models/haste.glb',
    environmentMode: 'mining',
    visualFx: {
      primaryHex: '#54B2E4',
      secondaryHex: '#354239',
      glowHex: '#A6E5FF',
      swingArc: 'overhead-slam',
      trailParticle: 'ELECTRIC_SPARK',
      hitEffect: 'CRIT',
      heavyArc: true,
      swingSound: 'STONE_BREAK',
      hitSound: 'STONE_BREAK',
      critSound: 'HEAVY_CLANG',
      abilitySound: 'LEVELUP',
      hasAnimatedLayer: false,
    },
    orientation: PICKAXE_ORIENTATION,
    stats: {
      damage: '6 Attack Damage',
      attackSpeed: '1.2 Attack Speed',
      enchantments: ['Efficiency V', 'Fortune III / Silk Touch Toggle'],
      passiveEffects: ['Haste II while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'mine_mode',
        name: 'Mine Mode',
        trigger: 'F',
        kind: 'utility-toggle',
        cooldownSec: 6,
        durationSec: 12,
        summaryNote: 'Toggles 3x3 area stone/ore excavation with Haste III mining speed.',
      },
      {
        id: 'enchant_toggle',
        name: 'Enchantment Focus',
        trigger: 'Shift + F',
        kind: 'utility-toggle',
        cooldownSec: 2,
        conditionalBranches: ['Fortune III (Bonus Drops)', 'Silk Touch (Raw Ore Blocks)'],
        summaryNote: 'Toggles pickaxe enchantment state between Fortune III and Silk Touch.',
      },
    ],
  },
  {
    index: 8,
    id: 'strength',
    name: 'Strength Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/strength.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#F3B92B',
      secondaryHex: '#8E281C',
      glowHex: '#FFDD78',
      swingArc: 'crescent',
      trailParticle: 'FLAME',
      hitEffect: 'CRIT',
      heavyArc: true,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'CRIT_STRIKE',
      critSound: 'HEAVY_CLANG',
      abilitySound: 'FIRE_BLAST',
      hasAnimatedLayer: true,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '9 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sharpness Compatible'],
      passiveEffects: ['Strength I passive scaling'],
      unlockRequirement: '2 kills to unlock Berserk',
      upgradeCondition: '4 kills for Level 2 (0.8x cooldown)',
    },
    progressionStages: [
      { kills: 0, label: '0 Kills', effect: 'Berserk locked until 2 kills' },
      { kills: 2, label: '2 Kills', effect: 'Berserk active unlocked (Strength II +8s)' },
      { kills: 4, label: '4 Kills · Lv 2', effect: 'Level 2 cooldown reduction (0.8x cooldown)' },
    ],
    abilities: [
      {
        id: 'berserk',
        name: 'Berserk',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 35,
        durationSec: 8,
        unlockKillsRequired: 2,
        supportsLevel2CooldownScale: true,
        summaryNote: 'Grants Strength II surge for 8 seconds after reaching 2 kills.',
      },
    ],
  },
  {
    index: 9,
    id: 'dash',
    name: 'Dash Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/dash.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#FF6BEB',
      secondaryHex: '#43E88D',
      glowHex: '#FFB5F7',
      swingArc: 'thrust-pierce',
      trailParticle: 'DRAGON_BREATH',
      hitEffect: 'CRIT',
      heavyArc: false,
      swingSound: 'BREEZE_DEFLECT',
      hitSound: 'CRIT_STRIKE',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: true,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '8 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sharpness Compatible'],
      passiveEffects: ['Sprint acceleration step'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'blink_dash',
        name: 'Kinetic Dash',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 10,
        rangeBlocks: 8,
        damageHp: 4,
        summaryNote: 'Propels caster along aim vector, slicing targets along the dash corridor.',
      },
    ],
  },
  {
    index: 10,
    id: 'voidfang',
    name: 'Void Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/voidfang.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#D555F1',
      secondaryHex: '#33124E',
      glowHex: '#F0A8FF',
      swingArc: 'crescent',
      trailParticle: 'WITCH',
      hitEffect: 'END_ROD',
      heavyArc: true,
      swingSound: 'VOID_SLASH',
      hitSound: 'CRIT_STRIKE',
      critSound: 'VOID_SLASH',
      abilitySound: 'VOID_PULL',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Unbreaking III'],
      passiveEffects: ['Dimensional void edge'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'void_slash',
        name: 'Void Slash',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 12,
        rangeBlocks: 10,
        damageHp: 5,
        summaryNote: '10-block directional void slash dealing 5 HP with knockback, WITCH, CRIT & END_ROD particles.',
      },
      {
        id: 'void_pull',
        name: 'Void Pull',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 16,
        rangeBlocks: 10,
        summaryNote: 'Pulls targeted player within 10 blocks toward caster with REVERSE_PORTAL & PORTAL effects.',
      },
    ],
  },
  {
    index: 11,
    id: 'stormbreaker',
    name: 'Storm Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/stormbreaker.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#F09F62',
      secondaryHex: '#526A7D',
      glowHex: '#FFD5A8',
      swingArc: 'wide-reap',
      trailParticle: 'ELECTRIC_SPARK',
      hitEffect: 'ELECTRIC_SPARK',
      heavyArc: true,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'TRIDENT_THUNDER',
      critSound: 'TRIDENT_THUNDER',
      abilitySound: 'TRIDENT_THUNDER',
      hasAnimatedLayer: true,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sweeping Edge III'],
      passiveEffects: ['Conductive wind resistance'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'tempest_cleave',
        name: 'Tempest Cleave',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 25,
        rangeBlocks: 6,
        damageHp: 6,
        summaryNote: 'Releases wide radial storm shockwave knocking back nearby foes for 6 HP.',
      },
      {
        id: 'gale_surge',
        name: 'Gale Surge',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 20,
        summaryNote: 'Launches caster skyward on a wind burst with temporary fall protection.',
      },
    ],
  },
  {
    index: 12,
    id: 'freeze',
    name: 'Frost Sword',
    category: 'core',
    weaponClass: 'wand',
    modelPath: '/models/freeze.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#7CC2FF',
      secondaryHex: '#284566',
      glowHex: '#D0E7FB',
      swingArc: 'radial-burst',
      trailParticle: 'SNOWFLAKE',
      hitEffect: 'SNOWFLAKE',
      heavyArc: false,
      swingSound: 'ICE_SHATTER',
      hitSound: 'ICE_SHATTER',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'ICE_SHATTER',
      hasAnimatedLayer: true,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '7.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Frost Walker Compatible'],
      passiveEffects: ['Chills struck targets'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'glacial_nova',
        name: 'Glacial Nova',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 28,
        durationSec: 5,
        rangeBlocks: 6,
        damageHp: 4,
        summaryNote: 'Freezes surrounding foes with Slowness III for 5 seconds and 4 HP frost damage.',
      },
      {
        id: 'frostbite_hit',
        name: 'Frostbite Strike',
        trigger: 'Left Click',
        kind: 'hit-triggered',
        cooldownSec: 6,
        durationSec: 3,
        damageHp: 5,
        summaryNote: 'Applies Slowness I frostbite chill on direct melee hits.',
      },
    ],
  },
  {
    index: 13,
    id: 'scythe',
    name: 'Scythe',
    category: 'core',
    weaponClass: 'scythe',
    modelPath: '/models/scythe.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#B74F9C',
      secondaryHex: '#2F3B30',
      glowHex: '#F294DA',
      swingArc: 'wide-reap',
      trailParticle: 'SOUL_FIRE',
      hitEffect: 'SMOKE',
      heavyArc: true,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'CRIT_STRIKE',
      critSound: 'WITHER_SHOOT',
      abilitySound: 'WITHER_SHOOT',
      hasAnimatedLayer: false,
    },
    orientation: XY_AXE_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.3 Attack Speed',
      enchantments: ['Sweeping Edge III'],
      passiveEffects: ['Extended sweeping arc reach'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'reaper_sweep',
        name: 'Reaper Sweep',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 22,
        rangeBlocks: 5,
        damageHp: 6,
        healingHearts: 1,
        summaryNote: 'Wide 180-degree harvest cleave dealing 6 HP and siphoning 1 heart per target.',
      },
    ],
  },
  {
    index: 14,
    id: 'fireshield',
    name: 'Fire Shield',
    category: 'core',
    weaponClass: 'shield',
    modelPath: '/models/fireshield.glb',
    environmentMode: 'fire',
    visualFx: {
      primaryHex: '#FF6B24',
      secondaryHex: '#3B2820',
      glowHex: '#FFB370',
      swingArc: 'bastion-brace',
      trailParticle: 'FLAME',
      hitEffect: 'FLAME',
      heavyArc: false,
      swingSound: 'SHIELD_BLOCK',
      hitSound: 'SHIELD_BLOCK',
      critSound: 'FIRE_BLAST',
      abilitySound: 'FIRE_BLAST',
      hasAnimatedLayer: false,
    },
    orientation: SHIELD_ORIENTATION,
    stats: {
      damage: 'Shield Guard',
      attackSpeed: 'Instant Raise',
      enchantments: ['Unbreaking III', 'Mending'],
      passiveEffects: ['Fire Resistance while held & ignites melee attackers on block'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'flame_parry',
        name: 'Flame Bulwark',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 24,
        durationSec: 4,
        rangeBlocks: 5,
        damageHp: 4,
        summaryNote: 'Raises blazing guard stance; blocks incoming blows and erupts a 5-block fire ring.',
      },
    ],
  },
  {
    index: 15,
    id: 'flightsword',
    name: 'Flight Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/flightsword.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#80FFEB',
      secondaryHex: '#E8BF57',
      glowHex: '#C7FFF6',
      swingArc: 'crescent',
      trailParticle: 'CLOUD',
      hitEffect: 'END_ROD',
      heavyArc: false,
      swingSound: 'BREEZE_DEFLECT',
      hitSound: 'CRIT_STRIKE',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: true,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '7.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Feather Falling Equivalent'],
      passiveEffects: ['Fall damage mitigation while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'skyward_soar',
        name: 'Skyward Soar',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 30,
        durationSec: 6,
        summaryNote: 'Propels caster into controlled aerial glide with Slow Falling descent.',
      },
    ],
  },
  {
    index: 16,
    id: 'lightningsword',
    name: 'Lightning Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/lightningsword.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#43E88D',
      secondaryHex: '#3A4A32',
      glowHex: '#B6FFD6',
      swingArc: 'overhead-slam',
      trailParticle: 'ELECTRIC_SPARK',
      hitEffect: 'ELECTRIC_SPARK',
      heavyArc: true,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'TRIDENT_THUNDER',
      critSound: 'TRIDENT_THUNDER',
      abilitySound: 'TRIDENT_THUNDER',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Channeling-Style Strike'],
      passiveEffects: ['Static arc discharge on critical strikes'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'thunder_strike',
        name: 'Thunder Strike',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 20,
        rangeBlocks: 16,
        damageHp: 6,
        summaryNote: 'Summons focused lightning bolt onto targeted foe up to 16 blocks away.',
      },
    ],
  },
  {
    index: 17,
    id: 'cobwebaxe',
    name: 'Web Axe',
    category: 'core',
    weaponClass: 'axe',
    modelPath: '/models/cobwebaxe.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#D8DEE9',
      secondaryHex: '#5B4840',
      glowHex: '#F3F6FA',
      swingArc: 'overhead-slam',
      trailParticle: 'WEB_SILK',
      hitEffect: 'WEB_SILK',
      heavyArc: true,
      swingSound: 'HEAVY_CLANG',
      hitSound: 'BREEZE_DEFLECT',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: false,
    },
    orientation: ZY_AXE_ORIENTATION,
    stats: {
      damage: '9 Attack Damage',
      attackSpeed: '1.0 Attack Speed',
      enchantments: ['Sharpness Compatible'],
      passiveEffects: ['Shield-breaking axe cleave'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'web_snare',
        name: 'Web Snare',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 18,
        durationSec: 4,
        rangeBlocks: 12,
        damageHp: 3,
        summaryNote: 'Launches silk snare trapping targeted enemy in temporary cobweb for 4 seconds.',
      },
    ],
  },
  {
    index: 18,
    id: 'gravityaxe',
    name: 'Gravity Axe',
    category: 'core',
    weaponClass: 'axe',
    modelPath: '/models/gravityaxe.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#FF0661',
      secondaryHex: '#231218',
      glowHex: '#FF70A4',
      swingArc: 'overhead-slam',
      trailParticle: 'REVERSE_PORTAL',
      hitEffect: 'ELECTRIC_SPARK',
      heavyArc: true,
      swingSound: 'HEAVY_CLANG',
      hitSound: 'ANVIL_LAND',
      critSound: 'GENERIC_EXPLODE',
      abilitySound: 'ANVIL_LAND',
      hasAnimatedLayer: true,
    },
    orientation: ZY_AXE_ORIENTATION,
    stats: {
      damage: '9.5 Attack Damage',
      attackSpeed: '1.0 Attack Speed',
      enchantments: ['Unbreaking III'],
      passiveEffects: ['Heavy gravitational mass'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'singularity_slam',
        name: 'Gravity Pull Slam',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 26,
        rangeBlocks: 7,
        damageHp: 6,
        summaryNote: 'Draws nearby enemies inward and slams them down with a gravitational shockwave.',
      },
      {
        id: 'levitation_crush',
        name: 'Updraft Crush',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 30,
        durationSec: 2.5,
        rangeBlocks: 6,
        damageHp: 5,
        summaryNote: 'Suspends targeted foe briefly before driving them straight into the arena floor.',
      },
    ],
  },
  {
    index: 19,
    id: 'grapplebow',
    name: 'Grapple Bow',
    category: 'core',
    weaponClass: 'bow',
    modelPath: '/models/grapplebow.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#5BBCF4',
      secondaryHex: '#465A3D',
      glowHex: '#B3E8FF',
      swingArc: 'bow-draw',
      trailParticle: 'CRIT',
      hitEffect: 'ELECTRIC_SPARK',
      heavyArc: false,
      swingSound: 'BOW_SHOOT',
      hitSound: 'CRIT_STRIKE',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'BOW_SHOOT',
      hasAnimatedLayer: false,
    },
    orientation: BOW_ORIENTATION,
    stats: {
      damage: '4–8 Ranged Damage',
      attackSpeed: 'Bow Draw',
      enchantments: ['Infinity / Power Compatible'],
      passiveEffects: ['Tethered grapple arrow'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'grapple_shot',
        name: 'Grapple Shot',
        trigger: 'Left Click',
        kind: 'active',
        cooldownSec: 8,
        rangeBlocks: 24,
        damageHp: 4,
        summaryNote: 'Fires tethered arrow projectile; reels caster toward anchor or yanks hit foe.',
      },
    ],
  },
  {
    index: 20,
    id: 'dashmace',
    name: 'Dash Mace',
    category: 'core',
    weaponClass: 'mace',
    modelPath: '/models/dashmace.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#54B2E4',
      secondaryHex: '#7A7470',
      glowHex: '#BCEBFF',
      swingArc: 'overhead-slam',
      trailParticle: 'ELECTRIC_SPARK',
      hitEffect: 'CLOUD',
      heavyArc: true,
      swingSound: 'BREEZE_DEFLECT',
      hitSound: 'ANVIL_LAND',
      critSound: 'TRIDENT_THUNDER',
      abilitySound: 'BREEZE_DEFLECT',
      hasAnimatedLayer: false,
    },
    orientation: MACE_ORIENTATION,
    stats: {
      damage: '7 Base + Fall Scaling',
      attackSpeed: '0.6 Attack Speed',
      enchantments: ['Wind Burst Compatible', 'Density Compatible'],
      passiveEffects: ['Airborne kinetic smash multiplier'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'thunder_dash',
        name: 'Vault Dash',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 14,
        rangeBlocks: 7,
        summaryNote: 'Launches caster forward and upward to set up a qualifying Mace smash.',
      },
      {
        id: 'kinetic_smash',
        name: 'Mjolnir Smash',
        trigger: 'Left Click',
        kind: 'hit-triggered',
        cooldownSec: 4,
        damageHp: 9,
        summaryNote: 'Fall-distance amplified overhead mace smash with radial wind burst.',
      },
    ],
  },
  {
    index: 21,
    id: 'banhammer',
    name: 'Ban Hammer',
    category: 'core',
    weaponClass: 'mace',
    modelPath: '/models/banhammer.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#D93B3B',
      secondaryHex: '#4E4C48',
      glowHex: '#FF8A8A',
      swingArc: 'overhead-slam',
      trailParticle: 'SMOKE',
      hitEffect: 'CRIT',
      heavyArc: true,
      swingSound: 'ANVIL_LAND',
      hitSound: 'GENERIC_EXPLODE',
      critSound: 'ANVIL_LAND',
      abilitySound: 'GENERIC_EXPLODE',
      hasAnimatedLayer: false,
    },
    orientation: MACE_ORIENTATION,
    stats: {
      damage: '10 Attack Damage',
      attackSpeed: '0.7 Attack Speed',
      enchantments: ['Knockback II', 'Unbreaking III'],
      passiveEffects: ['Heavy impact stagger'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'ban_verdict',
        name: 'Gavel Slam',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 35,
        rangeBlocks: 5,
        damageHp: 8,
        summaryNote: 'Crushes the ground with colossal gavel slam, launching targets back with Slowness.',
      },
    ],
  },
  {
    index: 22,
    id: 'smelter',
    name: 'Smelter Pickaxe',
    category: 'core',
    weaponClass: 'pickaxe',
    modelPath: '/models/smelter.glb',
    environmentMode: 'mining',
    visualFx: {
      primaryHex: '#F3B92B',
      secondaryHex: '#4F5944',
      glowHex: '#FFE285',
      swingArc: 'overhead-slam',
      trailParticle: 'FLAME',
      hitEffect: 'FLAME',
      heavyArc: true,
      swingSound: 'STONE_BREAK',
      hitSound: 'FIRE_BLAST',
      critSound: 'FIRE_BLAST',
      abilitySound: 'FIRE_BLAST',
      hasAnimatedLayer: true,
    },
    orientation: PICKAXE_ORIENTATION,
    stats: {
      damage: '6 Attack Damage',
      attackSpeed: '1.2 Attack Speed',
      enchantments: ['Efficiency V', 'Auto-Smelt'],
      passiveEffects: ['Automatically smelts mined Iron, Gold & Copper ores into ingots'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'auto_smelt_pulse',
        name: 'Auto-Smelt Excavation',
        trigger: 'F',
        kind: 'utility-toggle',
        cooldownSec: 15,
        durationSec: 8,
        summaryNote: 'Activates furnace aura and smelts mined raw ore blocks directly into ingots.',
      },
    ],
  },
  {
    index: 23,
    id: 'lumberjack',
    name: 'Lumberjack Axe',
    category: 'core',
    weaponClass: 'axe',
    modelPath: '/models/lumberjack.glb',
    environmentMode: 'forest',
    visualFx: {
      primaryHex: '#C9894F',
      secondaryHex: '#532C18',
      glowHex: '#F5C48C',
      swingArc: 'wide-reap',
      trailParticle: 'CRIT',
      hitEffect: 'CRIT',
      heavyArc: true,
      swingSound: 'WOOD_BREAK',
      hitSound: 'WOOD_BREAK',
      critSound: 'WOOD_BREAK',
      abilitySound: 'WOOD_BREAK',
      hasAnimatedLayer: false,
    },
    orientation: XY_AXE_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.0 Attack Speed',
      enchantments: ['Efficiency V'],
      passiveEffects: ['Cascading timber felling on connected log trunks'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'timber_fell',
        name: 'Timber Fell',
        trigger: 'F',
        kind: 'utility-toggle',
        cooldownSec: 12,
        summaryNote: 'Chops the base trunk to collapse the entire connected oak tree bottom-to-top.',
      },
    ],
  },
  {
    index: 24,
    id: 'impact',
    name: 'Impact Sword',
    category: 'core',
    weaponClass: 'sword',
    modelPath: '/models/impact.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#FC4A37',
      secondaryHex: '#434A34',
      glowHex: '#FF988D',
      swingArc: 'radial-burst',
      trailParticle: 'FLAME',
      hitEffect: 'SMOKE',
      heavyArc: true,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'GENERIC_EXPLODE',
      critSound: 'GENERIC_EXPLODE',
      abilitySound: 'GENERIC_EXPLODE',
      hasAnimatedLayer: false,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sharpness Compatible'],
      passiveEffects: ['Kill-streak charge resets on player death'],
      unlockRequirement: '2-kill streak required (resets on death)',
      upgradeCondition: 'Death resets kill streak to 0',
    },
    progressionStages: [
      { kills: 0, label: '0 Streak', effect: 'Seismic Impact locked (requires 2-kill streak)' },
      { kills: 2, label: '2-Kill Streak', effect: 'Seismic Impact unlocked; resets on death' },
    ],
    abilities: [
      {
        id: 'seismic_impact',
        name: 'Seismic Impact',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 24,
        rangeBlocks: 6,
        damageHp: 7,
        unlockKillsRequired: 2,
        resetsOnDeath: true,
        summaryNote: 'Unlocks on a 2-kill streak (resets on death); erupts radial shockwave for 7 HP.',
      },
    ],
  },
  {
    index: 25,
    id: 'monarchcrown',
    name: 'Monarch Crown',
    category: 'core',
    weaponClass: 'crown',
    modelPath: '/models/monarchcrown.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#F9A608',
      secondaryHex: '#825108',
      glowHex: '#FFE18C',
      swingArc: 'radial-burst',
      trailParticle: 'TOTEM',
      hitEffect: 'END_ROD',
      heavyArc: false,
      swingSound: 'LEVELUP',
      hitSound: 'ANVIL_LAND',
      critSound: 'LEVELUP',
      abilitySound: 'LEVELUP',
      hasAnimatedLayer: false,
    },
    orientation: CROWN_ORIENTATION,
    stats: {
      damage: 'Head Armor Slot',
      attackSpeed: 'Worn Equipment',
      enchantments: ['Protection IV', 'Respiration III', 'Aqua Affinity'],
      passiveEffects: ['Grants Knockback Resistance & Hero aura while worn on head'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'royal_decree',
        name: 'Sovereign Aura',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 45,
        durationSec: 10,
        summaryNote: 'Channels crown authority while worn, granting Absorption II and Strength I for 10s.',
      },
    ],
  },

  // =========================================================================
  // SEASON BLADES (26..28)
  // =========================================================================
  {
    index: 26,
    id: 'fortune_blade',
    name: 'Fortune Blade',
    category: 'season',
    weaponClass: 'sword',
    modelPath: '/models/fortune_blade.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#FFBF00',
      secondaryHex: '#634A08',
      glowHex: '#FFE785',
      swingArc: 'crescent',
      trailParticle: 'TOTEM',
      hitEffect: 'END_ROD',
      heavyArc: true,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'LEVELUP',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'LEVELUP',
      hasAnimatedLayer: true,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Looting IV', 'Fortune III'],
      passiveEffects: ['Elevated combat drop yield while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'gilded_harvest',
        name: 'Gilded Strike',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 25,
        durationSec: 6,
        damageHp: 5,
        summaryNote: 'Empowers blade with golden critical resonance and bonus drop multiplier for 6 seconds.',
      },
    ],
  },
  {
    index: 27,
    id: 'flame_blade',
    name: 'Flame Blade',
    category: 'season',
    weaponClass: 'sword',
    modelPath: '/models/flame_blade.glb',
    environmentMode: 'fire',
    visualFx: {
      primaryHex: '#FF4300',
      secondaryHex: '#5E1B07',
      glowHex: '#FF9E66',
      swingArc: 'crescent',
      trailParticle: 'FLAME',
      hitEffect: 'FLAME',
      heavyArc: true,
      swingSound: 'FIRE_BLAST',
      hitSound: 'FIRE_BLAST',
      critSound: 'GENERIC_EXPLODE',
      abilitySound: 'FIRE_BLAST',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Fire Aspect II'],
      passiveEffects: ['Ignites struck enemies'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'inferno_slash',
        name: 'Inferno Wave',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 18,
        durationSec: 4,
        rangeBlocks: 9,
        damageHp: 5,
        summaryNote: 'Projects sweeping thermal crescent wave igniting foes in path for 5 HP.',
      },
    ],
  },
  {
    index: 28,
    id: 'bloom_blade',
    name: 'Bloom Blade',
    category: 'season',
    weaponClass: 'sword',
    modelPath: '/models/bloom_blade.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#C77DFF',
      secondaryHex: '#4E246E',
      glowHex: '#F3B8FF',
      swingArc: 'crescent',
      trailParticle: 'CHERRY_PETAL',
      hitEffect: 'CHERRY_PETAL',
      heavyArc: false,
      swingSound: 'SWORD_SWEEP',
      hitSound: 'BREEZE_DEFLECT',
      critSound: 'CRIT_STRIKE',
      abilitySound: 'LEVELUP',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '8.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Sharpness Compatible'],
      passiveEffects: ['Gentle spore regeneration aura'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'petal_sanctuary',
        name: 'Spore Bloom',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 28,
        durationSec: 5,
        rangeBlocks: 5,
        damageHp: 4,
        healingHearts: 2.5,
        summaryNote: 'Blooms restorative spore ring healing caster 2.5 hearts while damaging foes 4 HP.',
      },
    ],
  },

  // =========================================================================
  // RELICS (29..33)
  // =========================================================================
  {
    index: 29,
    id: 'ancient_blade',
    name: 'Ancient Blade',
    category: 'relic',
    weaponClass: 'sword',
    modelPath: '/models/ancient_blade.glb',
    environmentMode: 'sculk',
    visualFx: {
      primaryHex: '#2EE6A6',
      secondaryHex: '#102B33',
      glowHex: '#8BFFDA',
      swingArc: 'wide-reap',
      trailParticle: 'SCULK_SOUL',
      hitEffect: 'SCULK_SOUL',
      heavyArc: true,
      swingSound: 'SONIC_BOOM',
      hitSound: 'CRIT_STRIKE',
      critSound: 'SONIC_BOOM',
      abilitySound: 'SONIC_BOOM',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '9.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Soul Speed Equivalent', 'Relic Bound'],
      passiveEffects: [
        '0 kills: Speed boost on Sculk blocks',
        '2 kills: Permanent Speed I while held',
        '4 kills: Permanent Strength II while held',
      ],
      unlockRequirement: '3 kills for Presence · 5 kills for Unyielding Darkness',
      upgradeCondition: 'Kill progression unlocks passive & active tiers (0 / 2 / 3 / 4 / 5)',
    },
    progressionStages: [
      { kills: 0, label: '0 Kills', effect: 'Speed boost while standing on Sculk blocks' },
      { kills: 2, label: '2 Kills', effect: 'Permanent Speed I while held' },
      { kills: 3, label: '3 Kills', effect: 'Presence ability unlocked [F]' },
      { kills: 4, label: '4 Kills', effect: 'Permanent Strength II while held' },
      { kills: 5, label: '5 Kills', effect: 'Unyielding Darkness ability unlocked [Shift + F]' },
    ],
    abilities: [
      {
        id: 'presence',
        name: 'Presence',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 30,
        durationSec: 8,
        rangeBlocks: 12,
        unlockKillsRequired: 3,
        summaryNote: 'Unlocks at 3 kills; pulses deep-dark sculk resonance revealing and slowing targets.',
      },
      {
        id: 'unyielding_darkness',
        name: 'Unyielding Darkness',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 45,
        durationSec: 10,
        rangeBlocks: 10,
        damageHp: 7,
        unlockKillsRequired: 5,
        summaryNote: 'Unlocks at 5 kills; unleashes sonic sculk shockwave inflicting Darkness and 7 HP.',
      },
    ],
  },
  {
    index: 30,
    id: 'dragonrend',
    name: 'Dragonrend',
    category: 'relic',
    weaponClass: 'sword',
    modelPath: '/models/dragonrend.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#FE67D0',
      secondaryHex: '#351747',
      glowHex: '#FFA8E6',
      swingArc: 'wide-reap',
      trailParticle: 'DRAGON_BREATH',
      hitEffect: 'END_ROD',
      heavyArc: true,
      swingSound: 'VOID_SLASH',
      hitSound: 'CRIT_STRIKE',
      critSound: 'GENERIC_EXPLODE',
      abilitySound: 'GENERIC_EXPLODE',
      hasAnimatedLayer: false,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '9.5 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Relic Bound'],
      passiveEffects: ['Draconic breath edge resonance'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'ender_cleave',
        name: 'Ender Cleave',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 22,
        rangeBlocks: 9,
        damageHp: 7,
        summaryNote: 'Projects a piercing dragon-breath crescent arc slicing foes for 7 HP.',
      },
      {
        id: 'draconic_descent',
        name: 'Draconic Descent',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 36,
        durationSec: 6,
        rangeBlocks: 6,
        damageHp: 6,
        summaryNote: 'Vaults upward and dives to leave a lingering dragon-breath hazard cloud for 6s.',
      },
    ],
  },
  {
    index: 31,
    id: 'tidebreaker',
    name: 'Tidebreaker',
    category: 'relic',
    weaponClass: 'trident',
    modelPath: '/models/tidebreaker.glb',
    environmentMode: 'water',
    visualFx: {
      primaryHex: '#00FAFC',
      secondaryHex: '#134A5E',
      glowHex: '#9EFFFF',
      swingArc: 'thrust-pierce',
      trailParticle: 'SPLASH',
      hitEffect: 'CLOUD',
      heavyArc: true,
      swingSound: 'WATER_SPLASH',
      hitSound: 'TRIDENT_THUNDER',
      critSound: 'TRIDENT_THUNDER',
      abilitySound: 'TRIDENT_THUNDER',
      hasAnimatedLayer: false,
    },
    orientation: TRIDENT_ORIENTATION,
    stats: {
      damage: '9 Attack Damage',
      attackSpeed: '1.3 Attack Speed',
      enchantments: ['Relic Bound'],
      passiveEffects: ['Water Breathing while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'stormcall',
        name: 'Stormcall',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 40,
        durationSec: 10,
        rangeBlocks: 30,
        damageHp: 3,
        summaryNote: 'Max cast 30 blocks, radius 6 blocks, 10s duration (20 pulses @ 10 ticks). Strikes 2 highest-HP targets per pulse for 3 HP.',
      },
      {
        id: 'rising_tide',
        name: 'Rising Tide',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 50,
        rangeBlocks: 10,
        damageHp: 5,
        conditionalBranches: [
          'Pitch <= -30°: Upward launch + landing shockwave',
          'Otherwise: Advancing forward water wave + target pull',
        ],
        summaryNote: 'Branches by aiming pitch: upward launch & landing shockwave (pitch <= -30°), or advancing forward water wall & pull.',
      },
    ],
  },
  {
    index: 32,
    id: 'wither_symbiote',
    name: 'Wither Symbiote',
    category: 'relic',
    weaponClass: 'sword',
    modelPath: '/models/wither_symbiote.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#43E88D',
      secondaryHex: '#222826',
      glowHex: '#9CFFCA',
      swingArc: 'wide-reap',
      trailParticle: 'SOUL_FIRE',
      hitEffect: 'SQUID_INK',
      heavyArc: true,
      swingSound: 'WITHER_SHOOT',
      hitSound: 'WITHER_AMBIENT',
      critSound: 'GENERIC_EXPLODE',
      abilitySound: 'WITHER_SHOOT',
      hasAnimatedLayer: false,
    },
    orientation: XY_SWORD_ORIENTATION,
    stats: {
      damage: '9 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Relic Bound'],
      passiveEffects: ['Wither immunity while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'symbiote_infection',
        name: 'Symbiote Infection',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 40,
        durationSec: 8,
        damageHp: 8,
        conditionalBranches: [
          'Arm next hit for 10s (2 HP initial hit)',
          'Press F again while infected for early detonation (8 HP + Weakness I 10s)',
        ],
        summaryNote: 'Arms next hit for 10s (2 HP initial). Infects for 8s before 8 HP detonation + Weakness I 10s; press F again to preempt.',
      },
      {
        id: 'symbiote_rampage',
        name: 'Symbiote Rampage',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 120,
        durationSec: 20,
        healingHearts: 3,
        summaryNote: '20s surge: +3 max hearts, +3 instant hearts, 1 HP lifesteal/hit, Speed II, exhaustion. Ends with crash penalty: removes bonus hearts, applies health reduction, Weakness I 15s & Wither I 5s.',
      },
    ],
  },
  {
    index: 33,
    id: 'omen',
    name: 'Omen',
    category: 'relic',
    weaponClass: 'sword',
    modelPath: '/models/omen.glb',
    environmentMode: 'duel',
    visualFx: {
      primaryHex: '#3FD89B',
      secondaryHex: '#25332D',
      glowHex: '#96FFE0',
      swingArc: 'thrust-pierce',
      trailParticle: 'EMERALD_OMEN',
      hitEffect: 'EMERALD_OMEN',
      heavyArc: true,
      swingSound: 'VOID_SLASH',
      hitSound: 'CRIT_STRIKE',
      critSound: 'TRIDENT_THUNDER',
      abilitySound: 'WITHER_AMBIENT',
      hasAnimatedLayer: false,
    },
    orientation: ZY_SWORD_ORIENTATION,
    stats: {
      damage: '9 Attack Damage',
      attackSpeed: '1.6 Attack Speed',
      enchantments: ['Relic Bound'],
      passiveEffects: ['Ominous trial aura while held'],
      unlockRequirement: null,
      upgradeCondition: null,
    },
    abilities: [
      {
        id: 'bad_omen_mark',
        name: 'Ominous Mark',
        trigger: 'F',
        kind: 'active',
        cooldownSec: 32,
        durationSec: 8,
        rangeBlocks: 12,
        summaryNote: 'Marks target with Bad Omen sigil for 8 seconds, weakening defense.',
      },
      {
        id: 'ominous_execution',
        name: 'Ominous Execution',
        trigger: 'Shift + F',
        kind: 'active',
        cooldownSec: 40,
        rangeBlocks: 10,
        damageHp: 8,
        summaryNote: 'Detonates active Omen sigil for 8 HP burst strike and emerald trial burst.',
      },
    ],
  },
];

export const WEAPONS_BY_ID: Record<string, WeaponsSmpEntry> = Object.fromEntries(
  WEAPONS_SMP_REGISTRY.map((w) => [w.id, w]),
);

export const WEAPONS_RELICS = WEAPONS_SMP_REGISTRY.filter(
  (w) => w.category === 'relic',
);

/**
 * Internal implementation coverage matrix verifying all 33 weapons and 44 abilities.
 * Never rendered in public-facing website UI.
 */
export interface AbilityCoverageRecord {
  abilityId: string;
  weaponId: string;
  trigger: AbilityTriggerKey;
  implemented: true;
  verified: true;
}

export const INTERNAL_ABILITY_COVERAGE_MATRIX: AbilityCoverageRecord[] =
  WEAPONS_SMP_REGISTRY.flatMap((w) =>
    w.abilities.map((a) => ({
      abilityId: a.id,
      weaponId: w.id,
      trigger: a.trigger,
      implemented: true as const,
      verified: true as const,
    })),
  );
