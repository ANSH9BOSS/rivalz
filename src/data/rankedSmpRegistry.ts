export type SpecialRankState = 0 | -1;

export interface RankTierSpec {
  rank: number; // 1..30, 0 = UNRANKED, -1 = BLACKLISTED
  key: string;
  label: string;
  shortTag: string;
  prefix: string;
  perksAvailable: boolean;
  hearts: number | null;
  maxHp: number | null; // 1 heart = 2 HP
  xpMultiplier: number | null;
  potionMultiplier: number | null;
  extraInventorySlots: number | null; // 0..54
  hammerEligible: boolean;
  gradient: {
    from: string;
    to: string;
    bandLabel: string;
  };
}

export interface RanksYmlEntryOverride {
  rank: number;
  hearts: number;
  xpMultiplier: number;
  potionMultiplier: number;
  extraInventorySlots: number;
}

export interface RankedPluginConfig {
  pluginName: string;
  pluginVersion: string;
  pluginAuthor: string;
  websiteDeveloper: string;
  totalRanks: number;
  verifiedDefaultsUpToRank: number;
  experimentalPhysicalRankDropEnabled: boolean;
  craftingRecipesCount: number;
  maxRankStealDifference: number | null;
  stealCooldownSeconds: number;
  extraInventoryDropsOnDeathDefault: boolean;
  theme: {
    bg: string;
    surface: string;
    silver: string;
    silverMuted: string;
    gold: string;
    goldBright: string;
    border: string;
  };
}

export const RANKED_PLUGIN_CONFIG: RankedPluginConfig = {
  pluginName: 'RankedSMPX',
  pluginVersion: '3.0.1',
  pluginAuthor: 'mukulx',
  websiteDeveloper: 'ANSH9BOSS',
  totalRanks: 30,
  verifiedDefaultsUpToRank: 20,
  experimentalPhysicalRankDropEnabled: false,
  craftingRecipesCount: 0,
  maxRankStealDifference: null,
  stealCooldownSeconds: 0,
  extraInventoryDropsOnDeathDefault: true,
  theme: {
    bg: '#050507',
    surface: '#0C0D12',
    silver: '#E2E6EF',
    silverMuted: '#8D95A5',
    gold: '#F2BC45',
    goldBright: '#FF9E2C',
    border: 'rgba(226, 230, 239, 0.14)',
  },
};

export function getRankGradient(rank: number): {
  from: string;
  to: string;
  bandLabel: string;
} {
  if (rank === -1) {
    return {
      from: '#52525B',
      to: '#EF4444',
      bandLabel: 'Blacklisted',
    };
  }
  if (rank === 0) {
    return {
      from: '#CBD5E1',
      to: '#7DD3FC',
      bandLabel: 'Unranked',
    };
  }
  if (rank >= 1 && rank <= 5) {
    return {
      from: '#F2BC45',
      to: '#FF7A18',
      bandLabel: 'Ranks #1–#5',
    };
  }
  if (rank >= 6 && rank <= 10) {
    return {
      from: '#E2E8F0',
      to: '#60A5FA',
      bandLabel: 'Ranks #6–#10',
    };
  }
  if (rank >= 11 && rank <= 15) {
    return {
      from: '#16A34A',
      to: '#A3E635',
      bandLabel: 'Ranks #11–#15',
    };
  }
  return {
    from: '#9333EA',
    to: '#F472B6',
    bandLabel: 'Ranks #16–#30',
  };
}

// Exact verified default rank table (#1–#20 + 0 UNRANKED + -1 BLACKLISTED).
// Ranks #21–#30 are NOT extrapolated: without an active ranks.yml entry, perk values stay null/unavailable.
const EXACT_DEFAULT_RANKS_RAW: ReadonlyArray<{
  rank: number;
  hearts: number;
  xpMultiplier: number;
  potionMultiplier: number;
  extraInventorySlots: number;
}> = [
  { rank: 1, hearts: 20.0, xpMultiplier: 3.0, potionMultiplier: 2.0, extraInventorySlots: 54 },
  { rank: 2, hearts: 19.5, xpMultiplier: 2.9, potionMultiplier: 1.96, extraInventorySlots: 54 },
  { rank: 3, hearts: 19.0, xpMultiplier: 2.8, potionMultiplier: 1.91, extraInventorySlots: 50 },
  { rank: 4, hearts: 18.5, xpMultiplier: 2.7, potionMultiplier: 1.87, extraInventorySlots: 45 },
  { rank: 5, hearts: 18.0, xpMultiplier: 2.6, potionMultiplier: 1.82, extraInventorySlots: 40 },
  { rank: 6, hearts: 17.5, xpMultiplier: 2.5, potionMultiplier: 1.78, extraInventorySlots: 35 },
  { rank: 7, hearts: 17.0, xpMultiplier: 2.4, potionMultiplier: 1.73, extraInventorySlots: 30 },
  { rank: 8, hearts: 16.5, xpMultiplier: 2.3, potionMultiplier: 1.69, extraInventorySlots: 25 },
  { rank: 9, hearts: 16.0, xpMultiplier: 2.2, potionMultiplier: 1.64, extraInventorySlots: 20 },
  { rank: 10, hearts: 15.5, xpMultiplier: 2.1, potionMultiplier: 1.6, extraInventorySlots: 15 },
  { rank: 11, hearts: 15.0, xpMultiplier: 2.0, potionMultiplier: 1.5, extraInventorySlots: 0 },
  { rank: 12, hearts: 14.5, xpMultiplier: 1.9, potionMultiplier: 1.45, extraInventorySlots: 0 },
  { rank: 13, hearts: 14.0, xpMultiplier: 1.8, potionMultiplier: 1.4, extraInventorySlots: 0 },
  { rank: 14, hearts: 13.5, xpMultiplier: 1.7, potionMultiplier: 1.35, extraInventorySlots: 0 },
  { rank: 15, hearts: 13.0, xpMultiplier: 1.6, potionMultiplier: 1.3, extraInventorySlots: 0 },
  { rank: 16, hearts: 12.5, xpMultiplier: 1.5, potionMultiplier: 1.25, extraInventorySlots: 0 },
  { rank: 17, hearts: 12.0, xpMultiplier: 1.4, potionMultiplier: 1.2, extraInventorySlots: 0 },
  { rank: 18, hearts: 11.5, xpMultiplier: 1.3, potionMultiplier: 1.15, extraInventorySlots: 0 },
  { rank: 19, hearts: 11.0, xpMultiplier: 1.2, potionMultiplier: 1.1, extraInventorySlots: 0 },
  { rank: 20, hearts: 10.5, xpMultiplier: 1.1, potionMultiplier: 1.05, extraInventorySlots: 0 },
  { rank: 0, hearts: 10.0, xpMultiplier: 1.0, potionMultiplier: 1.0, extraInventorySlots: 0 },
  { rank: -1, hearts: 10.0, xpMultiplier: 1.0, potionMultiplier: 1.0, extraInventorySlots: 0 },
];

export function buildConfiguredRanks(
  totalRanks = RANKED_PLUGIN_CONFIG.totalRanks,
  activeRanksOverride?: ReadonlyArray<RanksYmlEntryOverride>,
): RankTierSpec[] {
  const safeTotal = Math.max(1, Math.round(totalRanks));
  const overrideMap = new Map<number, RanksYmlEntryOverride>();
  if (activeRanksOverride) {
    for (const item of activeRanksOverride) {
      overrideMap.set(item.rank, item);
    }
  }
  const defaultMap = new Map<number, (typeof EXACT_DEFAULT_RANKS_RAW)[number]>();
  for (const item of EXACT_DEFAULT_RANKS_RAW) {
    defaultMap.set(item.rank, item);
  }

  const orderedRankNumbers: number[] = [];
  for (let r = 1; r <= safeTotal; r++) {
    orderedRankNumbers.push(r);
  }
  orderedRankNumbers.push(0, -1);

  return orderedRankNumbers.map((rank) => {
    const isUnranked = rank === 0;
    const isBlacklisted = rank === -1;
    const source = overrideMap.get(rank) ?? defaultMap.get(rank) ?? null;
    const perksAvailable = source !== null;

    const label = isUnranked
      ? 'UNRANKED'
      : isBlacklisted
        ? 'BLACKLISTED'
        : `Rank #${rank}`;

    const shortTag = isUnranked ? '0' : isBlacklisted ? '-1' : `#${rank}`;
    const prefix = isUnranked
      ? '[UNRANKED]'
      : isBlacklisted
        ? '[BLACKLISTED]'
        : `[#${rank}]`;

    return {
      rank,
      key: isUnranked ? 'unranked' : isBlacklisted ? 'blacklisted' : `rank-${rank}`,
      label,
      shortTag,
      prefix,
      perksAvailable,
      hearts: source ? source.hearts : null,
      maxHp: source ? source.hearts * 2 : null,
      xpMultiplier: source ? source.xpMultiplier : null,
      potionMultiplier: source ? source.potionMultiplier : null,
      extraInventorySlots: source ? source.extraInventorySlots : null,
      hammerEligible: rank === 1,
      gradient: getRankGradient(rank),
    };
  });
}

export const DEFAULT_RANK_TIERS: RankTierSpec[] = buildConfiguredRanks(
  RANKED_PLUGIN_CONFIG.totalRanks,
);

export function getRankSpec(
  rank: number,
  tiers: RankTierSpec[] = DEFAULT_RANK_TIERS,
): RankTierSpec {
  return tiers.find((t) => t.rank === rank) ?? tiers.find((t) => t.rank === 0) ?? tiers[0];
}

export function formatRankStat(value: number | null, suffix = '', decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}${suffix}`;
}

export function calculateExtendedPotionDuration(
  originalDurationSeconds: number,
  potionMultiplier: number | null,
  isExcludedSource: boolean,
): number | null {
  if (potionMultiplier === null) return null;
  if (isExcludedSource) return Math.max(0, Math.round(originalDurationSeconds));
  return Math.max(0, Math.round(originalDurationSeconds * potionMultiplier));
}

export function calculateMultipliedXp(
  baseXp: number,
  xpMultiplier: number | null,
): { exact: number; rounded: number } | null {
  if (xpMultiplier === null) return null;
  const exact = Math.max(0, baseXp) * xpMultiplier;
  return {
    exact: Number(exact.toFixed(2)),
    rounded: Math.round(exact),
  };
}

export const EXCLUDED_POTION_SOURCES = [
  'Instant Health / Instant Damage',
  'Excluded debuffs',
  'Non-player environmental effects',
] as const;

export type RankStealScenarioId =
  | 'A_UNRANKED_BEATS_RANKED'
  | 'B_LOWER_BEATS_HIGHER'
  | 'C_HIGHER_BEATS_LOWER'
  | 'D_ENVIRONMENTAL_OR_SELF'
  | 'E_BLACKLISTED_OR_BYPASS';

export interface RankStealInput {
  attackerRank: number;
  victimRank: number;
  cause: 'pvp' | 'environmental' | 'self';
  bypassPermission: boolean;
  cooldownActive: boolean;
  maxRankDifference: number | null;
}

export interface RankStealResult {
  scenarioId: RankStealScenarioId;
  changed: boolean;
  reason: string;
  attackerBefore: RankTierSpec;
  victimBefore: RankTierSpec;
  attackerAfter: RankTierSpec;
  victimAfter: RankTierSpec;
  hammerTransferred: boolean;
  newHammerHolder: 'attacker' | 'victim' | 'unchanged';
}

export function simulateRankSteal(
  input: RankStealInput,
  tiers: RankTierSpec[] = DEFAULT_RANK_TIERS,
): RankStealResult {
  const attackerBefore = getRankSpec(input.attackerRank, tiers);
  const victimBefore = getRankSpec(input.victimRank, tiers);

  const noChange = (
    scenarioId: RankStealScenarioId,
    reason: string,
  ): RankStealResult => ({
    scenarioId,
    changed: false,
    reason,
    attackerBefore,
    victimBefore,
    attackerAfter: attackerBefore,
    victimAfter: victimBefore,
    hammerTransferred: false,
    newHammerHolder: 'unchanged',
  });

  if (input.cause === 'environmental' || input.cause === 'self') {
    return noChange(
      'D_ENVIRONMENTAL_OR_SELF',
      'Non-PvP death — no rank transfer.',
    );
  }

  if (input.attackerRank === -1 || input.bypassPermission) {
    return noChange(
      'E_BLACKLISTED_OR_BYPASS',
      input.attackerRank === -1
        ? 'Blacklisted players cannot steal ranks.'
        : 'Protected by bypass permission.',
    );
  }

  if (input.victimRank <= 0) {
    return noChange('C_HIGHER_BEATS_LOWER', 'Target holds no rank to claim.');
  }

  if (input.cooldownActive) {
    return noChange('B_LOWER_BEATS_HIGHER', 'Rank steal cooldown active.');
  }

  // Scenario A: Unranked (0) defeats Ranked (> 0)
  if (input.attackerRank === 0 && input.victimRank > 0) {
    const attackerAfter = victimBefore;
    const victimAfter = getRankSpec(0, tiers);
    const hammerTransferred = victimBefore.rank === 1;
    return {
      scenarioId: 'A_UNRANKED_BEATS_RANKED',
      changed: true,
      reason: `Claimed #${victimBefore.rank}.`,
      attackerBefore,
      victimBefore,
      attackerAfter,
      victimAfter,
      hammerTransferred,
      newHammerHolder: hammerTransferred ? 'attacker' : 'unchanged',
    };
  }

  // Scenario B: Lower-ranked (higher rank number) defeats Higher-ranked (lower rank number)
  if (input.attackerRank > 0 && input.victimRank > 0 && input.attackerRank > input.victimRank) {
    const diff = input.attackerRank - input.victimRank;
    if (input.maxRankDifference !== null && diff > input.maxRankDifference) {
      return noChange(
        'B_LOWER_BEATS_HIGHER',
        `Rank gap (${diff}) exceeds cap (${input.maxRankDifference}).`,
      );
    }

    const attackerAfter = victimBefore;
    const victimAfter = attackerBefore;
    const hammerTransferred = victimBefore.rank === 1;
    return {
      scenarioId: 'B_LOWER_BEATS_HIGHER',
      changed: true,
      reason: hammerTransferred
        ? `Took #1 · Hierarchy Hammer transferred.`
        : `Swapped #${attackerBefore.rank} ↔ #${victimBefore.rank}.`,
      attackerBefore,
      victimBefore,
      attackerAfter,
      victimAfter,
      hammerTransferred,
      newHammerHolder: hammerTransferred ? 'attacker' : 'unchanged',
    };
  }

  // Scenario C: Higher-ranked defeats Lower-ranked (or equal)
  return noChange('C_HIGHER_BEATS_LOWER', 'Higher rank held — no swap.');
}

// ---------------------------------------------------------------------------
// Weapon & Ability Specifications
// ---------------------------------------------------------------------------

export const HIERARCHY_HAMMER_SPEC = {
  id: 'hierarchy_hammer',
  name: 'Hierarchy Hammer',
  subtitle: 'Rank #1 Exclusive',
  glbPaths: ['/glb-models/hierarchy_hammer.glb', '/models/hierarchy_hammer.glb'],
  fallbackTexturePath: '/assets/minecraft/textures/item/mace.png',
  enchantments: ['Unbreaking III', 'Mending I', 'Unbreakable'] as const,
  restrictions: ['Rank #1 Only', 'Unique Custody', 'Storage & /inv Restricted'] as const,
  sentencing: {
    defaultCooldownSeconds: 0,
    defaultDashSpeed: 1.0,
    speedClampMin: 0.1,
    speedClampMax: 2.5,
    velocityScale: 2.2,
    verticalVelocityOverride: 0.75,
    fallProtectionTicks: 100, // 5s
    fallProtectionSeconds: 5,
    missCooldownSeconds: 10,
    dustParticlesPerTick: 3,
    dustStartTick: 1,
    dustEndTick: 15,
    dustRgb: [242, 188, 69] as const,
    dustSize: 1.2,
    ringSpawnIntervalTicks: 3,
    maxRings: 4,
    pointsPerRing: 16,
    ringRadiusBlocks: 0.8,
    ringRotationIncrementRad: Math.PI / 16,
    soundName: 'ENTITY_BREEZE_DEFLECT',
    soundVolume: 0.75,
    soundPitch: 0.7,
  },
  verdict: {
    defaultComboRequired: 3, // Triggers on 4th qualifying hit
    comboResetSeconds: 5,
    comboResetTicks: 100,
    cooldownSeconds: 30,
    cooldownTicks: 600,
    defaultDamageHp: 40, // 20 hearts
    defaultDamageHearts: 20,
    totalTicks: 115, // 5.75s
    totalSeconds: 5.75,
    levitationTicks: 60,
    impactTick: 60,
    debrisCount: 24,
    debrisGlbPaths: {
      cobblestone: ['/glb-models/debris_cobblestone.glb', '/models/debris_cobblestone.glb'],
      stone: ['/glb-models/debris_stone.glb', '/models/debris_stone.glb'],
      dirt: ['/glb-models/debris_dirt.glb', '/models/debris_dirt.glb'],
    },
    debrisGravityPerTick: 0.045,
    debrisTrailIntervalTicks: 3,
    debrisShrinkThreshold: 0.55,
    electricSparkCount: 48,
    electricSparkSpeed: 0.8,
    helixLevels: 10,
    helixAngles: 8,
    helixRgb: [242, 188, 69] as const,
    helixParticleSize: 1.5,
    groundRingPoints: 36,
    groundRingRadiusBlocks: 2.5,
  },
  maceSmash: {
    defaultMinFallDistanceBlocks: 1.5,
    defaultDamageMultiplier: 1.0,
  },
  executionSkull: {
    durationTicks: 100, // 5s
    durationSeconds: 5,
    particlesPerTick: 1,
    particleTypes: ['ASH', 'WHITE_ASH', 'SMOKE'] as const,
    jitterAmplitude: 0.06,
  },
} as const;

export const EXECUTION_SKULL_VERTICES_20: ReadonlyArray<readonly [number, number, number]> = [
  [-0.36, 0.42, 0.22],
  [0.36, 0.42, 0.22],
  [-0.42, 0.36, -0.18],
  [0.42, 0.36, -0.18],
  [0.0, 0.54, 0.08],
  [0.0, 0.48, -0.34],
  [-0.24, 0.52, -0.05],
  [0.24, 0.52, -0.05],
  [-0.22, 0.16, 0.38],
  [0.22, 0.16, 0.38],
  [-0.4, 0.12, 0.14],
  [0.4, 0.12, 0.14],
  [0.0, 0.05, 0.44],
  [-0.3, -0.06, 0.32],
  [0.3, -0.06, 0.32],
  [0.0, -0.12, 0.38],
  [-0.22, -0.28, 0.24],
  [0.22, -0.28, 0.24],
  [-0.12, -0.36, 0.34],
  [0.12, -0.36, 0.34],
];

export function calculateVerdictResistanceDamage(
  baseDamageHp: number,
  resistanceAmplifier: number | null,
): number {
  if (resistanceAmplifier === null || resistanceAmplifier < 0) {
    return baseDamageHp;
  }
  const factor = Math.max(0, 1 - (resistanceAmplifier + 1) * 0.2);
  return Number((baseDamageHp * factor).toFixed(2));
}

export const DIAMOND_SPEAR_SPEC = {
  id: 'diamond_spear',
  name: 'Diamond Spear',
  glbPaths: ['/glb-models/diamond_spear.glb', '/models/diamond_spear.glb'],
  inHandGlbPaths: [
    '/glb-models/diamond_spear_in_hand.glb',
    '/models/diamond_spear_in_hand.glb',
  ],
  traits: ['Lunge III', 'Unbreakable', 'Drop & Storage Restricted'] as const,
} as const;

export const DRAGON_EGG_SPEC = {
  id: 'dragon_egg',
  name: 'Dragon Egg',
  glbPaths: ['/glb-models/dragon_egg.glb', '/models/dragon_egg.glb'],
  transmitRangeBlocks: 60_000_000,
  receiveRangeBlocks: 60_000_000,
  carrierSlots: ['Inventory', 'Offhand', 'Cursor'] as const,
} as const;

export const RANK_DROP_ITEM_SPEC = {
  glbPaths: ['/glb-models/rank_drop_item.glb', '/models/rank_drop_item.glb'],
  enabledByDefault: false,
} as const;

export const RANK_REVEAL_TIMING = {
  seasonStart: {
    totalFrames: 40,
    ticksPerFrame: 2,
    totalTicks: 80,
    totalSeconds: 4.0,
    basePitch: 0.8,
    pitchStepPerFrame: 0.02,
  },
  roulette: {
    totalSpins: 20,
    winnerStartSpin: 17,
    demoParticipants: [
      'AetherVane',
      'Kaelith',
      'VexorMC',
      'Solstice',
      'Nyxen',
      'Drakkar',
      'Zenith',
      'RivenCore',
    ],
    getDelayTicks: (spin: number) => 1 + Math.floor(9 * Math.pow(spin / 20, 2)),
  },
} as const;

export interface RankedChapterDef {
  id:
    | 'arrival'
    | 'hierarchy'
    | 'hammer'
    | 'spear'
    | 'dragon-egg';
  chapter: string;
  label: string;
  shortLabel: string;
  targetProgress: number;
  start: number;
  end: number;
}

export const RANKED_CHAPTERS: readonly RankedChapterDef[] = [
  {
    id: 'arrival',
    chapter: '01',
    label: 'Arrival',
    shortLabel: 'Arrival',
    targetProgress: 0.0,
    start: 0.0,
    end: 0.12,
  },
  {
    id: 'hierarchy',
    chapter: '02',
    label: 'Hierarchy',
    shortLabel: 'Hierarchy',
    targetProgress: 0.22,
    start: 0.12,
    end: 0.36,
  },
  {
    id: 'hammer',
    chapter: '03',
    label: 'Hierarchy Hammer',
    shortLabel: 'Hammer',
    targetProgress: 0.50,
    start: 0.36,
    end: 0.68,
  },
  {
    id: 'spear',
    chapter: '04',
    label: 'Diamond Spear',
    shortLabel: 'Spear',
    targetProgress: 0.76,
    start: 0.68,
    end: 0.84,
  },
  {
    id: 'dragon-egg',
    chapter: '05',
    label: 'Dragon Egg',
    shortLabel: 'Dragon Egg',
    targetProgress: 0.94,
    start: 0.84,
    end: 1.0,
  },
] as const;
