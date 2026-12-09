import type { ConceptId } from '../types/brand';
import type { MinecraftIngredientId } from '../engine/minecraft/ProceduralItemSprites';

export interface ConceptLogoAsset {
  conceptId: ConceptId;
  title: string;
  subtitle: string;
  logoPath: string;
  uploaded: boolean;
  palette: {
    base: string;
    surface: string;
    accent: string;
    secondary: string;
    highlight: string;
  };
}

export const CONCEPT_LOGO_ASSETS: Record<ConceptId, ConceptLogoAsset> = {
  corrupted: {
    conceptId: 'corrupted',
    title: 'Corrupted SMP',
    subtitle: 'Nine corruptions · Watt polarity · Obsidian dominion',
    logoPath: '/assets/aistudio/image_95fe106d.png',
    uploaded: true,
    palette: {
      base: '#050507',
      surface: '#101014',
      accent: '#873CFF',
      secondary: '#4B16A8',
      highlight: '#F0EDF5',
    },
  },
  ranked: {
    conceptId: 'ranked',
    title: 'Ranked SMP',
    subtitle: 'Competitive seasons · Precision brackets · Sovereign iron',
    logoPath: '/assets/brand/ranked-logo.png',
    uploaded: false,
    palette: {
      base: '#090A0D',
      surface: '#14171F',
      accent: '#E2E6EF',
      secondary: '#9CA3B2',
      highlight: '#FFFFFF',
    },
  },
  weapons: {
    conceptId: 'weapons',
    title: 'Weapons SMP',
    subtitle: 'Forged armaments · Brushed steel · Ember combat',
    logoPath: '/assets/brand/weapons-logo.png',
    uploaded: false,
    palette: {
      base: '#0B0909',
      surface: '#171313',
      accent: '#FF6B24',
      secondary: '#6B6565',
      highlight: '#FFE7D9',
    },
  },
};

export type CorruptionChoreographyKind =
  | 'clown'
  | 'darkness'
  | 'ender'
  | 'breeze'
  | 'fire'
  | 'velocity'
  | 'health'
  | 'invin'
  | 'ocean';

export interface CorruptionEntry {
  id: CorruptionChoreographyKind;
  name: string;
  epithet: string;
  iconPath: string;
  iconSize: 24;
  /** Internal Minecraft resource identifier; never surfaced in UI badges */
  internalCustomModelData: 401 | 402 | 403 | 404 | 405 | 406 | 407 | 408 | 409;
  verifiedMechanics: {
    activationCommand: '/ability1';
    cooldown: string;
    duration?: string;
    configuredParams: string[];
    passiveNote: string;
    negativesNote: string;
    configurationDisclaimer: string;
  };
  decorativeVisual: {
    isDecorativeOnly: true;
    accentHex: string;
    secondaryHex: string;
    glowHex: string;
    atmosphereSummary: string;
    choreography: CorruptionChoreographyKind;
  };
}

const SHARED_CONFIG_DISCLAIMER =
  'Configured values reflect server plugin settings and do not guarantee final combat damage after armor, enchantments, or resistance.';

export const CORRUPTION_ENTRIES: CorruptionEntry[] = [
  {
    id: 'clown',
    name: 'Clown',
    epithet: 'Prismatic Distortion',
    iconPath: '/assets/aistudio/clown_97fc75be.png',
    iconSize: 24,
    internalCustomModelData: 401,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '90s',
      duration: '5s',
      configuredParams: ['Duration: 5 seconds'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#FF3647',
      secondaryHex: '#C718FF',
      glowHex: '#FF7080',
      atmosphereSummary: 'Fractured crimson and monochrome prism distortion.',
      choreography: 'clown',
    },
  },
  {
    id: 'darkness',
    name: 'Darkness',
    epithet: 'Abyssal Eclipse',
    iconPath: '/assets/aistudio/darkness_440f2a3c.png',
    iconSize: 24,
    internalCustomModelData: 402,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '60s',
      duration: '10s darkness',
      configuredParams: ['Darkness Duration: 10 seconds'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#8E8899',
      secondaryHex: '#23202A',
      glowHex: '#BDB7C7',
      atmosphereSummary: 'Light-absorbing obsidian veil and drifting shadow smoke.',
      choreography: 'darkness',
    },
  },
  {
    id: 'ender',
    name: 'Ender',
    epithet: 'Dimensional Tear',
    iconPath: '/assets/aistudio/ender_f30a6db0.png',
    iconSize: 24,
    internalCustomModelData: 403,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '90s',
      configuredParams: ['Configured Parameter: 20 damage'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#873CFF',
      secondaryHex: '#43159E',
      glowHex: '#B685FF',
      atmosphereSummary: 'Violet rift compression and spatial phase displacement.',
      choreography: 'ender',
    },
  },
  {
    id: 'breeze',
    name: 'Wind',
    epithet: 'Gale Current',
    iconPath: '/assets/aistudio/breeze_72b648e8.png',
    iconSize: 24,
    internalCustomModelData: 404,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '90s',
      duration: '10s',
      configuredParams: ['Duration: 10 seconds'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#5EEAD4',
      secondaryHex: '#475569',
      glowHex: '#99F6E4',
      atmosphereSummary: 'High-velocity air ribbons and cool mineral updrafts.',
      choreography: 'breeze',
    },
  },
  {
    id: 'fire',
    name: 'Fire',
    epithet: 'Cinder Core',
    iconPath: '/assets/aistudio/fire_079a7230.png',
    iconSize: 24,
    internalCustomModelData: 405,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '60s',
      duration: '10s',
      configuredParams: [
        'Duration: 10 seconds',
        'Configured Multipliers: 1.25 / 1.1',
        'Fire Ticks: 100',
      ],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#FF6B1A',
      secondaryHex: '#991B1B',
      glowHex: '#FDBA74',
      atmosphereSummary: 'Ascending thermal embers and radiant heat distortion.',
      choreography: 'fire',
    },
  },
  {
    id: 'velocity',
    name: 'Velocity',
    epithet: 'Kinetic Surge',
    iconPath: '/assets/aistudio/velocity_0ff12641.png',
    iconSize: 24,
    internalCustomModelData: 406,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '90s',
      duration: '5s',
      configuredParams: ['Duration: 5 seconds', 'Multiplier: 1.5x'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#22D3EE',
      secondaryHex: '#0F3C5C',
      glowHex: '#A5F3FC',
      atmosphereSummary: 'Directional azure speed trails and razor-sharp slipstream.',
      choreography: 'velocity',
    },
  },
  {
    id: 'health',
    name: 'Health',
    epithet: 'Vital Resonance',
    iconPath: '/assets/aistudio/health_02bd2959.png',
    iconSize: 24,
    internalCustomModelData: 407,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '60s',
      duration: '20s',
      configuredParams: ['Duration: 20 seconds'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#F43F5E',
      secondaryHex: '#10B981',
      glowHex: '#FDA4AF',
      atmosphereSummary: 'Rhythmic crimson vitality waves tempered with emerald.',
      choreography: 'health',
    },
  },
  {
    id: 'invin',
    name: 'Invincibility',
    epithet: 'Aegis Bastion',
    iconPath: '/assets/aistudio/invin_a7b4155a.png',
    iconSize: 24,
    internalCustomModelData: 408,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '120s',
      duration: '5s invulnerability',
      configuredParams: ['Invulnerability Duration: 5 seconds'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#EAB308',
      secondaryHex: '#3B82F6',
      glowHex: '#FDE047',
      atmosphereSummary: 'Structured metallic gold barrier and heavy plate aura.',
      choreography: 'invin',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    epithet: 'Tidal Abyss',
    iconPath: '/assets/aistudio/ocean_584f387e.png',
    iconSize: 24,
    internalCustomModelData: 409,
    verifiedMechanics: {
      activationCommand: '/ability1',
      cooldown: '90s',
      duration: '15s',
      configuredParams: ['Duration: 15 seconds', 'Multiplier: 1.2x'],
      passiveNote: 'Passive effect active at -2 Watts and above (exact trait unconfirmed in public notes).',
      negativesNote: 'Two negatives at -3 / -2 Watts, one at -1 Watt, suppressed at 0 Watts and above.',
      configurationDisclaimer: SHARED_CONFIG_DISCLAIMER,
    },
    decorativeVisual: {
      isDecorativeOnly: true,
      accentHex: '#38BDF8',
      secondaryHex: '#0F766E',
      glowHex: '#7DD3FC',
      atmosphereSummary: 'Submerged abyssal pressure and slow caustic refraction.',
      choreography: 'ocean',
    },
  },
];

export type WattLevel = -3 | -2 | -1 | 0 | 1 | 2 | 3 | 4 | 5;

export interface WattStateSpec {
  level: WattLevel;
  label: string;
  shortLabel: string;
  iconPath: string;
  iconSize: 16;
  tone: 'negative' | 'neutral' | 'positive';
  negativeCount: 0 | 1 | 2;
  passiveEnabled: boolean;
  activeUnlocked: boolean;
  confirmedRule: string;
}

/**
 * Centralized Phase 08 Watt State Machine (-3 through +5, all states confirmed).
 */
export const WATT_STATES: WattStateSpec[] = [
  {
    level: -3,
    label: '-3 Watts',
    shortLabel: '-3',
    iconPath: '/assets/aistudio/-3_e3ce0b7a.png',
    iconSize: 16,
    tone: 'negative',
    negativeCount: 2,
    passiveEnabled: false,
    activeUnlocked: false,
    confirmedRule: 'Critical depletion: Two negative effects active. Passive disabled. Active ability locked.',
  },
  {
    level: -2,
    label: '-2 Watts',
    shortLabel: '-2',
    iconPath: '/assets/aistudio/-2_44f4dcac.png',
    iconSize: 16,
    tone: 'negative',
    negativeCount: 2,
    passiveEnabled: true,
    activeUnlocked: false,
    confirmedRule: 'Two negative effects active. Passive trait enabled. Active ability locked.',
  },
  {
    level: -1,
    label: '-1 Watt',
    shortLabel: '-1',
    iconPath: '/assets/aistudio/-1_92cc0a1f.png',
    iconSize: 16,
    tone: 'negative',
    negativeCount: 1,
    passiveEnabled: true,
    activeUnlocked: false,
    confirmedRule: 'Starting charge. One negative effect active. Passive enabled. Active ability locked.',
  },
  {
    level: 0,
    label: '0 Watts',
    shortLabel: '0',
    iconPath: '/assets/aistudio/0_f3d57fcf.png',
    iconSize: 16,
    tone: 'neutral',
    negativeCount: 0,
    passiveEnabled: true,
    activeUnlocked: false,
    confirmedRule: 'Neutral threshold. Zero negative effects. Passive enabled. Active ability locked.',
  },
  {
    level: 1,
    label: '+1 Watt',
    shortLabel: '+1',
    iconPath: '/assets/aistudio/1_6082b472.png',
    iconSize: 16,
    tone: 'positive',
    negativeCount: 0,
    passiveEnabled: true,
    activeUnlocked: false,
    confirmedRule: 'Zero negative effects. Passive enabled. Active ability (/ability1) remains locked until +2.',
  },
  {
    level: 2,
    label: '+2 Watts',
    shortLabel: '+2',
    iconPath: '/assets/aistudio/2_6bfd1c42.png',
    iconSize: 16,
    tone: 'positive',
    negativeCount: 0,
    passiveEnabled: true,
    activeUnlocked: true,
    confirmedRule: 'Unlock threshold reached. Zero negative effects. Passive enabled. Active /ability1 unlocked.',
  },
  {
    level: 3,
    label: '+3 Watts',
    shortLabel: '+3',
    iconPath: '/assets/aistudio/3_59569d26.png',
    iconSize: 16,
    tone: 'positive',
    negativeCount: 0,
    passiveEnabled: true,
    activeUnlocked: true,
    confirmedRule: 'Zero negative effects. Passive enabled. Active /ability1 unlocked.',
  },
  {
    level: 4,
    label: '+4 Watts',
    shortLabel: '+4',
    iconPath: '/assets/aistudio/4_7d22a6a3.png',
    iconSize: 16,
    tone: 'positive',
    negativeCount: 0,
    passiveEnabled: true,
    activeUnlocked: true,
    confirmedRule: 'Zero negative effects. Passive enabled. Active /ability1 unlocked.',
  },
  {
    level: 5,
    label: '+5 Watts',
    shortLabel: '+5',
    iconPath: '/assets/aistudio/5_8b583a78.png',
    iconSize: 16,
    tone: 'positive',
    negativeCount: 0,
    passiveEnabled: true,
    activeUnlocked: true,
    confirmedRule: 'Maximum documented charge. Zero negative effects. Passive enabled & /ability1 unlocked.',
  },
];

export function getWattState(level: WattLevel): WattStateSpec {
  const clamped = Math.max(-3, Math.min(5, level)) as WattLevel;
  return WATT_STATES.find((w) => w.level === clamped) ?? WATT_STATES[2];
}

export function stepWattKill(level: WattLevel): WattLevel {
  return Math.min(5, level + 1) as WattLevel;
}

export function stepWattDeath(level: WattLevel): WattLevel {
  return Math.max(-3, level - 1) as WattLevel;
}

export const REBIRTH_ASSET = {
  id: 'rebirth',
  name: 'Rebirth',
  iconPath: '/assets/aistudio/rebirth_cec49fbf.png',
  iconSize: 32,
  verifiedSummary:
    'Allows players to change their Corruption in Corrupted SMP survival gameplay.',
} as const;

export const WATT_ITEM_ICON = {
  iconPath: '/assets/aistudio/1_6082b472.png',
  iconSize: 16,
} as const;

export type VerifiedRecipeId = 'watt' | 'rebirth';

export interface VerifiedRecipeSpec {
  id: VerifiedRecipeId;
  name: string;
  subtitle: string;
  outputIconPath: string;
  outputAlt: string;
  accentHex: string;
  /** Row-major 3x3 array of MinecraftIngredientId */
  matrix: readonly [
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
    MinecraftIngredientId,
  ];
  ingredientsSummary: Array<{
    id: MinecraftIngredientId;
    quantity: number;
  }>;
  note: string;
}

export const VERIFIED_CRAFTING_RECIPES: VerifiedRecipeSpec[] = [
  {
    id: 'watt',
    name: 'Watt',
    subtitle: 'Restores player Watt charge',
    outputIconPath: WATT_ITEM_ICON.iconPath,
    outputAlt: 'Crafted Watt item icon',
    accentHex: '#873CFF',
    matrix: [
      'netherite_ingot',
      'ominous_trial_key',
      'netherite_ingot',
      'ominous_trial_key',
      'enchanted_golden_apple',
      'ominous_trial_key',
      'netherite_ingot',
      'ominous_trial_key',
      'netherite_ingot',
    ],
    ingredientsSummary: [
      { id: 'netherite_ingot', quantity: 4 },
      { id: 'ominous_trial_key', quantity: 4 },
      { id: 'enchanted_golden_apple', quantity: 1 },
    ],
    note: 'Defined by current server plugin configuration.',
  },
  {
    id: 'rebirth',
    name: 'Rebirth',
    subtitle: 'Allows players to change their Corruption',
    outputIconPath: REBIRTH_ASSET.iconPath,
    outputAlt: 'Crafted Rebirth artifact icon',
    accentHex: '#EAB308',
    matrix: [
      'reinforced_deepslate',
      'end_crystal',
      'reinforced_deepslate',
      'trial_key',
      'netherite_block',
      'trial_key',
      'reinforced_deepslate',
      'end_crystal',
      'reinforced_deepslate',
    ],
    ingredientsSummary: [
      { id: 'reinforced_deepslate', quantity: 4 },
      { id: 'end_crystal', quantity: 2 },
      { id: 'trial_key', quantity: 2 },
      { id: 'netherite_block', quantity: 1 },
    ],
    note: 'Defined by current server plugin configuration.',
  },
];

export interface CommandEntry {
  command: string;
  scope: 'player';
  summary: string;
  usageNote: string;
  verified: true;
}

export const CORRUPTED_COMMANDS: CommandEntry[] = [
  {
    command: '/ability1',
    scope: 'player',
    summary: 'Triggers your bound Corruption’s active ability.',
    usageNote: 'Requires +2 Watts or higher.',
    verified: true,
  },
  {
    command: '/trust',
    scope: 'player',
    summary: 'Adds or removes trusted allies protected from Corruption effects.',
    usageNote: 'Coordinate alongside Rivalz SMP team limits (max 10 players).',
    verified: true,
  },
  {
    command: '/withdraw',
    scope: 'player',
    summary: 'Withdraws Watt charge into an item under server Watt rules.',
    usageNote: 'Kills grant +1 Watt; deaths remove -1 Watt (-3 to +5 documented range).',
    verified: true,
  },
];

export const VERIFIED_ORIGIN_RULES = {
  serverAddress: 'play.rivalzsmp.fun',
  serverType: 'Semi-private Minecraft SMP',
  teamLimit: 10,
  totalCorruptions: 9,
  startingWatts: -1,
  wattKillDelta: '+1 Watt',
  wattDeathDelta: '-1 Watt',
  wattRange: '-3 to +5',
  pillars: [
    {
      index: '01',
      title: 'Nine Corruptions',
      body: 'Every player begins with one of nine Corruptions bound to their account.',
    },
    {
      index: '02',
      title: 'Watt Polarity',
      body: 'Entry starts at -1 Watt (1 negative + passive). Reaching +2 Watts unlocks /ability1; dropping to -3 disables passives with both negatives active.',
    },
    {
      index: '03',
      title: 'Survival Progression',
      body: 'Kills award +1 Watt and deaths remove -1 Watt across the -3 to +5 documented scale.',
    },
  ],
} as const;

export interface GuideFaqEntry {
  id: string;
  question: string;
  answer: string;
}

export const CORRUPTED_GUIDE_FAQ: GuideFaqEntry[] = [
  {
    id: 'starting-charge',
    question: 'What charge does a player start with?',
    answer: 'Players enter at -1 Watt with one negative effect active, their passive enabled, and /ability1 locked.',
  },
  {
    id: 'unlock-active',
    question: 'When does /ability1 unlock?',
    answer: 'Reaching +2 Watts or higher unlocks /ability1 while suppressing both negative effects.',
  },
  {
    id: 'change-corruption',
    question: 'How can a player change their Corruption?',
    answer: 'Crafting and using the Rebirth artifact allows players to change their Corruption.',
  },
];
