import {
  getWattState,
  type CorruptionChoreographyKind,
  type WattLevel,
} from './corruptionRegistry';

export type PowerDemoCategory = 'active' | 'passive' | 'negative1' | 'negative2';

export interface CorruptionArenaTheme {
  floorPrimary: string;
  floorSecondary: string;
  borderAccent: string;
  floorMcmeta?: string;
}

export interface CorruptionVerifiedPowerSpec {
  id: CorruptionChoreographyKind;
  name: string;
  guiTitle: string;
  evidenceClassification: 'Runtime observed';
  active: {
    abilityName: string;
    command: '/ability1';
    requiredWatt: 2;
    guiCooldown: string;
    guiDuration: string;
    configCooldown: string;
    configNote: string;
    summaryLines: string[];
    simulationTicks: number;
  };
  passive: {
    minWatt: -2;
    traits: string[];
    focusSummary: string;
    simulationTicks: number;
  };
  negative1: {
    activeAtWattMax: -1;
    verified: true;
    description: string;
    simulationTicks: number;
  };
  negative2: {
    activeAtWattMax: -2;
    verified: boolean;
    description: string;
    unavailableReason?: string;
    simulationTicks: number;
  };
  arenaTheme: CorruptionArenaTheme;
}

export const CORRUPTION_POWERS_V7: Record<
  CorruptionChoreographyKind,
  CorruptionVerifiedPowerSpec
> = {
  clown: {
    id: 'clown',
    name: 'Clown',
    guiTitle: 'Clown Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: "Clown's Bracelet",
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '1:00',
      guiDuration: '0:20',
      configCooldown: '90s',
      configNote: '5s duration (config)',
      summaryLines: [
        '10 blocks reach.',
        'Next Shift attack forces enemy to open a GUI.',
      ],
      simulationTicks: 110,
    },
    passive: {
      minWatt: -2,
      traits: [
        'Explosions charge your next attack for 15s.',
        'Projectiles pull enemies towards you.',
        'Use an Egg for a mini explosion (5s CD).',
        'Sneak-drop item trap: Slowness VI, Blindness I, Withering II, clears Absorption, 3 hearts true dmg (5s dur, 10s expire, 20s CD).',
      ],
      focusSummary: 'Egg mini explosion · Pull shot · Sneak-drop trap',
      simulationTicks: 140,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'You cannot get Absorption.',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: false,
      description: 'Second negative effect unavailable in GUI tooltip.',
      unavailableReason: 'Not printed in in-game /corruptions GUI tooltip.',
      simulationTicks: 80,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/red_concrete.png',
      floorSecondary: '/assets/minecraft/textures/block/purple_concrete.png',
      borderAccent: '/assets/minecraft/textures/block/obsidian.png',
    },
  },
  darkness: {
    id: 'darkness',
    name: 'Darkness',
    guiTitle: 'Darkness Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Shadow Cage',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '3:00',
      guiDuration: '0:30',
      configCooldown: '60s',
      configNote: '10s darkness (config)',
      summaryLines: [
        'Grants Strength I & Speed III.',
        'Weakens enemies and spawns a 10x10 sphere cage.',
      ],
      simulationTicks: 120,
    },
    passive: {
      minWatt: -2,
      traits: [
        'Permanent Invisibility; hostile mobs do not target you.',
        'Bypass Totems of Undying; 15% night hit evasion.',
        'Darkness Bar: +1 hit / +2 crit -> 20 bars = 4s Full Invis + Speed III.',
      ],
      focusSummary: 'Shadow vanish · Bypass totems · 20-bar surge',
      simulationTicks: 130,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: "Totems don't work.",
      simulationTicks: 90,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: 'Sunlight burns without a helmet and inflicts Hunger II.',
      simulationTicks: 95,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/obsidian.png',
      floorSecondary: '/assets/minecraft/textures/block/crying_obsidian.png',
      borderAccent: '/assets/minecraft/textures/block/blackstone.png',
    },
  },
  ender: {
    id: 'ender',
    name: 'Ender',
    guiTitle: 'Ender Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Ender Border',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '3:00',
      guiDuration: '0:25',
      configCooldown: '90s',
      configNote: '20 damage param (config)',
      summaryLines: [
        'Creates a 20-block inescapable border.',
        'Caster: Strength I, Regen I, 5-block reach, Storm -> Strength II (3s).',
        'Enemies: Slowness II, Darkness, Glowing, No Magic, Storm -> Weakness 255.',
      ],
      simulationTicks: 135,
    },
    passive: {
      minWatt: -2,
      traits: [
        'Void fall teleports you to spawn.',
        'Eating shoots 2 Shulker Bullets (Poison & Blindness) or heals 1 heart.',
        '4-block reach standing still; Strength I < 4h, Strength II < 2h.',
      ],
      focusSummary: 'Shulker Bullets on eat · 4-block reach · Void warp',
      simulationTicks: 125,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'Take 1.5x damage from non-players and projectiles.',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: "Outside The End: Slowness I and can't gain Speed.",
      simulationTicks: 85,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/end_stone.png',
      floorSecondary: '/assets/minecraft/textures/block/purpur_block.png',
      borderAccent: '/assets/minecraft/textures/block/obsidian.png',
    },
  },
  breeze: {
    id: 'breeze',
    name: 'Wind',
    guiTitle: 'Breeze Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Tornado Charges',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '2:00',
      guiDuration: '0:15',
      configCooldown: '90s',
      configNote: '10s duration (config)',
      summaryLines: [
        'Shoot 3 Wind Charges.',
        'Spawns a swirling Tornado for 5s lifting targets.',
      ],
      simulationTicks: 130,
    },
    passive: {
      minWatt: -2,
      traits: [
        'No fall damage & passive Speed II.',
        'Sneaking fires straight; deflects incoming projectiles toward look.',
        'Every 3rd hit auto-crits; enemies < 3h emit Wind Particles.',
      ],
      focusSummary: 'Projectile deflect · 3rd-hit auto crit · Wind cue',
      simulationTicks: 125,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'Attacks deal 2 less damage.',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: 'Longer cooldowns: Shield 7.5s · Wind Charge 3s · Enderpearl 3s.',
      simulationTicks: 90,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/white_concrete.png',
      floorSecondary: '/assets/minecraft/textures/block/iron_block.png',
      borderAccent: '/assets/minecraft/textures/block/quartz_block_side.png',
    },
  },
  fire: {
    id: 'fire',
    name: 'Fire',
    guiTitle: 'Fire Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Lava Pit',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '2:00',
      guiDuration: '0:10',
      configCooldown: '60s',
      configNote: '1.25x / 1.1x · 100 fire ticks',
      summaryLines: [
        'Expands up to 10-block radius; all attacks become Critical.',
        '+130°/s heat up to 520°: 130°+ evap water & stun own shield; 260°+ Fire; 390°+ Blue Fire; 520°+ -10 dura/s.',
      ],
      simulationTicks: 135,
    },
    passive: {
      minWatt: -2,
      traits: [
        'Permanent Fire Resistance.',
        '15th hit inflicts Radioactive Fire (1 heart / 0.25s) or Blue Fire (4s).',
        'Deal 1.25x vs Blue Fire targets · 1.1x vs Fire targets.',
      ],
      focusSummary: '15th-hit Radioactive Fire · Blue Fire 1.25x',
      simulationTicks: 125,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'Your shield burns over time.',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: 'You take 1.3x damage while in water.',
      simulationTicks: 85,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/basalt_side.png',
      floorSecondary: '/assets/minecraft/textures/block/magma.png',
      borderAccent: '/assets/minecraft/textures/block/blackstone.png',
      floorMcmeta: '/assets/minecraft/textures/block/magma.png.mcmeta',
    },
  },
  velocity: {
    id: 'velocity',
    name: 'Velocity',
    guiTitle: 'Velocity Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Dash',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '0:45',
      guiDuration: '0:10',
      configCooldown: '90s',
      configNote: '5s · 1.5x multiplier (config)',
      summaryLines: [
        'Directional dash granting Speed VI and Triple Invincibility Frames.',
      ],
      simulationTicks: 105,
    },
    passive: {
      minWatt: -2,
      traits: [
        '1.5x projectile speed; zero knockback when crouching.',
        'Right-click Feather resets player velocity.',
        '3 hits within 1s after stunning a shield lock shield for 15s.',
      ],
      focusSummary: 'Feather velocity reset · 3-hit 15s shield stun',
      simulationTicks: 125,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'Hunger II when moving.',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: 'Slowness when under 5 hearts.',
      simulationTicks: 85,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/iron_block.png',
      floorSecondary: '/assets/minecraft/textures/block/obsidian.png',
      borderAccent: '/assets/minecraft/textures/block/deepslate.png',
    },
  },
  invin: {
    id: 'invin',
    name: 'Invincibility',
    guiTitle: 'Invincibility Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Bulletproof',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '2:30',
      guiDuration: '0:20',
      configCooldown: '120s',
      configNote: '5s invulnerability (config)',
      summaryLines: [
        'Grants Resistance II; each hit steals Armor Durability.',
        'Players within 12 blocks cannot use their Shields.',
      ],
      simulationTicks: 115,
    },
    passive: {
      minWatt: -2,
      traits: [
        'Permanent Resistance I.',
        'Right-click Iron Ingot repairs all armor +50 durability (1m CD).',
        'Stunning an enemy shield immediately unstuns your shield.',
      ],
      focusSummary: 'Iron Ingot +50 repair · Shield stun counter',
      simulationTicks: 120,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'When your shield gets disabled you get Weakness II and Blindness I for 3s.',
      simulationTicks: 90,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: false,
      description: 'Second negative effect unavailable in GUI tooltip.',
      unavailableReason: 'Not printed in in-game /corruptions GUI tooltip.',
      simulationTicks: 80,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/quartz_block_side.png',
      floorSecondary: '/assets/minecraft/textures/block/gold_block.png',
      borderAccent: '/assets/minecraft/textures/block/iron_block.png',
    },
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean',
    guiTitle: 'Ocean Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Ocean Guardian',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '1:00',
      guiDuration: '0:07',
      configCooldown: '90s',
      configNote: '15s · 1.2x multiplier (config)',
      summaryLines: [
        'Spawns a drowning wave within 7 blocks.',
        'Sets enemies within 7 blocks to Adventure mode.',
      ],
      simulationTicks: 115,
    },
    passive: {
      minWatt: -2,
      traits: [
        "15% crit evasion; Dolphin's Grace & Water Breathing; Riptide 2x efficiency.",
        'Tridents deal 1.25x damage and bypass + stun shields.',
        'Armor is Unbreakable in water and rain.',
      ],
      focusSummary: 'Trident shield bypass 1.25x · Rain unbreakable',
      simulationTicks: 120,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'Armor takes 2x durability damage (25% chance).',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: 'Fire deals 3x damage.',
      simulationTicks: 85,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/prismarine_bricks.png',
      floorSecondary: '/assets/minecraft/textures/block/dark_prismarine.png',
      borderAccent: '/assets/minecraft/textures/block/prismarine.png',
      floorMcmeta: '/assets/minecraft/textures/block/prismarine.png.mcmeta',
    },
  },
  health: {
    id: 'health',
    name: 'Health',
    guiTitle: 'Health Corruption',
    evidenceClassification: 'Runtime observed',
    active: {
      abilityName: 'Ancient Healing',
      command: '/ability1',
      requiredWatt: 2,
      guiCooldown: '1:45',
      guiDuration: '0:20',
      configCooldown: '60s',
      configNote: '20s duration (config)',
      summaryLines: [
        'Health Boost II & full instant heal; auto-repairs armor (6/8/12/24 dura).',
        'Poppies heal 3 hearts (5s CD) and grant Absorption I.',
      ],
      simulationTicks: 120,
    },
    passive: {
      minWatt: -2,
      traits: [
        'All critical hits clear enemy Absorption.',
        'Eating grants Saturation II for 1s.',
        'Speed III while you have Regeneration.',
      ],
      focusSummary: 'Crit clears Absorption · Poppy + Regen Speed III',
      simulationTicks: 115,
    },
    negative1: {
      activeAtWattMax: -1,
      verified: true,
      description: 'When under 7 hearts, you get Blindness I.',
      simulationTicks: 85,
    },
    negative2: {
      activeAtWattMax: -2,
      verified: true,
      description: 'When under 4 hearts, you get Weakness I.',
      simulationTicks: 85,
    },
    arenaTheme: {
      floorPrimary: '/assets/minecraft/textures/block/obsidian.png',
      floorSecondary: '/assets/minecraft/textures/block/red_concrete.png',
      borderAccent: '/assets/minecraft/textures/block/obsidian.png',
    },
  },
};

export interface PowerWattGateStatus {
  allowed: boolean;
  reason: string;
  suggestedWatt?: WattLevel;
}

export function getPowerGateForWatt(
  spec: CorruptionVerifiedPowerSpec,
  category: PowerDemoCategory,
  wattLevel: WattLevel,
): PowerWattGateStatus {
  const wattSpec = getWattState(wattLevel);

  if (category === 'active') {
    if (wattSpec.activeUnlocked) {
      return { allowed: true, reason: `Unlocked at ${wattSpec.shortLabel} Watts` };
    }
    return {
      allowed: false,
      reason: `Requires +2 Watts (currently ${wattSpec.shortLabel})`,
      suggestedWatt: 2,
    };
  }

  if (category === 'passive') {
    if (wattSpec.passiveEnabled) {
      return { allowed: true, reason: `Active at ${wattSpec.shortLabel} Watts` };
    }
    return {
      allowed: false,
      reason: 'Disabled at -3 Watts (requires -2+)',
      suggestedWatt: -2,
    };
  }

  if (category === 'negative1') {
    if (wattSpec.negativeCount >= 1) {
      return { allowed: true, reason: `Active at ${wattSpec.shortLabel} Watts` };
    }
    return {
      allowed: false,
      reason: 'Suppressed at 0+ Watts (triggers at -1..-3)',
      suggestedWatt: -1,
    };
  }

  // negative2
  if (!spec.negative2.verified) {
    return {
      allowed: false,
      reason: spec.negative2.unavailableReason ?? 'Unavailable in GUI tooltip',
    };
  }
  if (wattSpec.negativeCount >= 2) {
    return { allowed: true, reason: `Active at ${wattSpec.shortLabel} Watts` };
  }
  return {
    allowed: false,
    reason: 'Suppressed above -2 Watts (triggers at -2..-3)',
    suggestedWatt: -2,
  };
}
