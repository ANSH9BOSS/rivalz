/**
 * ISOLATED DEVELOPMENT TEST FIXTURES ONLY.
 * Never bundled or active in production builds (guarded by import.meta.env.PROD === false
 * and explicit VITE_ENABLE_DEV_FIXTURES / localStorage opt-in).
 */

import { DEFAULT_RANK_TIERS } from '../data/rankedSmpRegistry';
import type {
  CombatEncounterDetail,
  CompetitiveConfigSnapshot,
  DivisionDefinition,
  GlobalSearchResults,
  HallOfFameEntry,
  LeaderboardCategory,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  LiveServerTelemetry,
  MinecraftStatRegistryEntry,
  PlayerComparisonBundle,
  PlayerProfileFull,
  PlayerSkinContract,
  TeamBannerSpec,
  TeamComparisonBundle,
  TeamProfileFull,
} from '../types/rivalzCore';

const FIXTURE_DIVISIONS: DivisionDefinition[] = [
  {
    id: 'unrated',
    name: 'Unrated',
    shortName: 'UNR',
    minElo: 0,
    maxElo: 999,
    colorHex: '#8E8899',
    accentHex: '#726E7C',
    tierOrder: 0,
  },
  {
    id: 'iron',
    name: 'Iron Vanguard',
    shortName: 'IRN',
    minElo: 1000,
    maxElo: 1249,
    colorHex: '#CBD5E1',
    accentHex: '#94A3B8',
    tierOrder: 1,
  },
  {
    id: 'bronze',
    name: 'Bronze Sentinel',
    shortName: 'BRZ',
    minElo: 1250,
    maxElo: 1499,
    colorHex: '#D97706',
    accentHex: '#B45309',
    tierOrder: 2,
  },
  {
    id: 'silver',
    name: 'Silver Dominion',
    shortName: 'SLV',
    minElo: 1500,
    maxElo: 1799,
    colorHex: '#E2E8F0',
    accentHex: '#7DD3FC',
    tierOrder: 3,
  },
  {
    id: 'obsidian',
    name: 'Obsidian Sovereign',
    shortName: 'OBS',
    minElo: 1800,
    maxElo: 2099,
    colorHex: '#A855F7',
    accentHex: '#8429E8',
    tierOrder: 4,
  },
  {
    id: 'mythic',
    name: 'Ascendant Crown',
    shortName: 'ASC',
    minElo: 2100,
    maxElo: null,
    colorHex: '#F2BC45',
    accentHex: '#FF9E2C',
    tierOrder: 5,
  },
];

function divisionForElo(elo: number): {
  current: DivisionDefinition;
  next: DivisionDefinition | null;
  progressPct: number;
} {
  let idx = 0;
  for (let i = 0; i < FIXTURE_DIVISIONS.length; i++) {
    const d = FIXTURE_DIVISIONS[i];
    if (elo >= d.minElo && (d.maxElo === null || elo <= d.maxElo)) {
      idx = i;
      break;
    }
  }
  const current = FIXTURE_DIVISIONS[idx];
  const next = FIXTURE_DIVISIONS[idx + 1] ?? null;
  if (!next || current.maxElo === null) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minElo - current.minElo);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((elo - current.minElo) / span) * 100)),
  );
  return { current, next, progressPct };
}

export const FIXTURE_COMPETITIVE_CONFIG: CompetitiveConfigSnapshot = {
  divisions: FIXTURE_DIVISIONS,
  rankedSeasonName: 'Fixture Season 01',
  rankedTotalPositions: 30,
  eloTrackingStartIso: '2026-10-01T00:00:00Z',
  activityTrackingStartIso: '2026-10-01T00:00:00Z',
  contractVersion: 'fixture-dev-1.0',
  policy: null,
};

export const FIXTURE_SERVER_STATUS: LiveServerTelemetry = {
  online: true,
  serverStatus: 'ONLINE',
  serverId: 'rivalz-fixture',
  freshness: 'FRESH',
  ageSeconds: 2,
  address: 'play.rivalzsmp.fun',
  playersOnline: 42,
  playersMax: 120,
  version: '1.21.11',
  uptimeMs: 3600_000,
  tps: 19.94,
  tps1m: 19.94,
  tps5m: 19.96,
  tps15m: 19.98,
  mspt: 14.2,
  lastHeartbeatAt: new Date().toISOString(),
  lastSyncIso: new Date().toISOString(),
  motd: 'RivalzSmp — Isolated Dev Fixture Mode',
};

export const FIXTURE_STATS_REGISTRY: MinecraftStatRegistryEntry[] = [
  {
    key: 'minecraft:mined:minecraft:obsidian',
    category: 'mined',
    namespace: 'minecraft',
    itemId: 'minecraft:obsidian',
    displayName: 'Obsidian Mined',
    unit: 'count',
    iconPath: '/assets/minecraft/textures/block/obsidian.png',
  },
  {
    key: 'minecraft:mined:minecraft:crying_obsidian',
    category: 'mined',
    namespace: 'minecraft',
    itemId: 'minecraft:crying_obsidian',
    displayName: 'Crying Obsidian Mined',
    unit: 'count',
    iconPath: '/assets/minecraft/textures/block/crying_obsidian.png',
  },
  {
    key: 'minecraft:mined:minecraft:deepslate',
    category: 'mined',
    namespace: 'minecraft',
    itemId: 'minecraft:deepslate',
    displayName: 'Deepslate Mined',
    unit: 'count',
    iconPath: '/assets/minecraft/textures/block/deepslate.png',
  },
  {
    key: 'minecraft:mined:minecraft:amethyst_block',
    category: 'mined',
    namespace: 'minecraft',
    itemId: 'minecraft:amethyst_block',
    displayName: 'Amethyst Block Mined',
    unit: 'count',
    iconPath: '/assets/minecraft/textures/block/amethyst_block.png',
  },
  {
    key: 'minecraft:custom:minecraft:walk_one_cm',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:walk_one_cm',
    displayName: 'Distance Walked',
    unit: 'cm',
    iconPath: null,
  },
  {
    key: 'minecraft:custom:minecraft:sprint_one_cm',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:sprint_one_cm',
    displayName: 'Distance Sprinted',
    unit: 'cm',
    iconPath: null,
  },
  {
    key: 'minecraft:custom:minecraft:aviate_one_cm',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:aviate_one_cm',
    displayName: 'Distance Flown (Elytra)',
    unit: 'cm',
    iconPath: null,
  },
  {
    key: 'minecraft:custom:minecraft:swim_one_cm',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:swim_one_cm',
    displayName: 'Distance Swum',
    unit: 'cm',
    iconPath: null,
  },
  {
    key: 'minecraft:custom:minecraft:jump',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:jump',
    displayName: 'Jumps',
    unit: 'count',
    iconPath: null,
  },
  {
    key: 'minecraft:custom:minecraft:fish_caught',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:fish_caught',
    displayName: 'Fish Caught',
    unit: 'count',
    iconPath: null,
  },
  {
    key: 'minecraft:custom:minecraft:traded_with_villager',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:traded_with_villager',
    displayName: 'Villager Trades',
    unit: 'count',
    iconPath: '/assets/minecraft/textures/item/emerald.png',
  },
  {
    key: 'minecraft:custom:minecraft:mob_kills',
    category: 'custom',
    namespace: 'minecraft',
    itemId: 'minecraft:mob_kills',
    displayName: 'Mob Kills',
    unit: 'count',
    iconPath: '/assets/minecraft/textures/item/netherite_sword.png',
  },
];

const FIXTURE_TEAM_BANNERS: TeamBannerSpec[] = [
  {
    baseColor: 'black',
    layers: [
      { pattern: 'gradient_up', color: 'purple' },
      { pattern: 'rhombus', color: 'yellow' },
    ],
  },
  {
    baseColor: 'gray',
    layers: [
      { pattern: 'stripe_center', color: 'light_blue' },
      { pattern: 'border', color: 'white' },
    ],
  },
  {
    baseColor: 'brown',
    layers: [
      { pattern: 'cross', color: 'orange' },
      { pattern: 'triangle_top', color: 'yellow' },
    ],
  },
  {
    baseColor: 'purple',
    layers: [
      { pattern: 'diagonal_left', color: 'magenta' },
      { pattern: 'border', color: 'black' },
    ],
  },
];

function makeSkin(index: number, username: string): PlayerSkinContract {
  const model = index % 3 === 0 ? 'alex' : 'steve';
  return {
    uuid: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    username,
    model,
    rawModel: model === 'alex' ? 'SLIM' : 'CLASSIC',
    hasSyncedSkin: false,
    skinUrl: null, // Procedural nearest-neighbor Steve/Alex fixture skin rendered cleanly
    capeUrl: null,
    updatedAt: '2026-12-01T12:00:00Z',
  };
}

const CORRUPTION_IDS = ['ender', 'fire', 'ocean', 'breeze', 'velocity', 'health', 'darkness', 'rebirth', null];

interface FixtureSeedPlayer {
  idx: number;
  uuid: string;
  username: string;
  rankedPosition: number;
  elo: number;
  activeSeconds: number;
  kills: number;
  deaths: number;
  blocksMined: number;
  teamIdx: number | null;
  online: boolean;
  corruptionId: string | null;
}

const SEED_PLAYERS: FixtureSeedPlayer[] = Array.from({ length: 30 }, (_, i) => {
  const rank = i + 1;
  const username = `FixtureRival_${String(rank).padStart(2, '0')}`;
  const uuid = `00000000-0000-4000-8000-${String(rank).padStart(12, '0')}`;
  const elo = Math.round(2340 - i * 38 + ((i % 3) * 14));
  const activeSeconds = Math.round((210 - i * 5) * 3600 + (i * 780));
  const kills = Math.max(8, 194 - i * 5);
  const deaths = Math.max(4, 18 + (i % 7) * 4);
  const blocksMined = 92_400 - i * 2400;
  const teamIdx = i < 24 ? i % 6 : null;
  return {
    idx: rank,
    uuid,
    username,
    rankedPosition: rank,
    elo,
    activeSeconds,
    kills,
    deaths,
    blocksMined,
    teamIdx,
    online: i < 11 || i % 4 === 0,
    corruptionId: CORRUPTION_IDS[i % CORRUPTION_IDS.length],
  };
});

const TEAM_NAMES = [
  'Fixture Obsidian Vanguard',
  'Fixture Silver Bastion',
  'Fixture Bronze Syndicate',
  'Fixture Violet Crown',
  'Fixture Nether Reach',
  'Fixture End Spire',
  'Fixture Iron Watch',
  'Fixture Basalt Pact',
  'Fixture Dusk Legion',
  'Fixture Prismarine Order',
  'Fixture Crimson Anvil',
  'Fixture Quartz Keep',
  'Fixture Void Cartel',
  'Fixture Echo Division',
  'Fixture Ember Forged',
  'Fixture Stormbound',
  'Fixture Frost Citadel',
  'Fixture Deep Slate',
  'Fixture Apex Wardens',
  'Fixture Rift Seekers',
];

export const FIXTURE_TEAM_LEADERBOARD: LeaderboardTeamEntry[] = TEAM_NAMES.map(
  (name, idx) => {
    const teamElo = 2240 - idx * 42;
    const { current } = divisionForElo(teamElo);
    const assigned = SEED_PLAYERS.filter((p) => p.teamIdx === idx);
    const leaderSeed = assigned[0] ?? SEED_PLAYERS[idx % SEED_PLAYERS.length];
    const membersSource =
      idx === 0
        ? SEED_PLAYERS.slice(0, 8)
        : assigned.length > 0
          ? assigned
          : [leaderSeed];
    return {
      position: idx + 1,
      teamId: `fixture-team-${String(idx + 1).padStart(2, '0')}`,
      name,
      tag: `FX${String(idx + 1).padStart(2, '0')}`,
      banner: FIXTURE_TEAM_BANNERS[idx % FIXTURE_TEAM_BANNERS.length],
      teamElo,
      division: current,
      leader: {
        uuid: leaderSeed.uuid,
        username: leaderSeed.username,
        skin: makeSkin(leaderSeed.idx, leaderSeed.username),
      },
      memberCount: membersSource.length,
      membersPreview: membersSource.map((m, mIdx) => ({
        uuid: m.uuid,
        username: m.username,
        role: mIdx === 0 ? 'Leader' : mIdx === 1 ? 'Officer' : 'Member',
        online: m.online,
        skin: makeSkin(m.idx, m.username),
      })),
      kills: 420 - idx * 14,
      deaths: 112 + idx * 5,
      kdRatio: Number(((420 - idx * 14) / Math.max(1, 112 + idx * 5)).toFixed(2)),
    };
  },
);

function toLeaderboardPlayerEntry(
  p: FixtureSeedPlayer,
  position: number,
): LeaderboardPlayerEntry {
  const { current, progressPct } = divisionForElo(p.elo);
  const team = p.teamIdx !== null ? FIXTURE_TEAM_LEADERBOARD[p.teamIdx] : null;
  return {
    position,
    uuid: p.uuid,
    username: p.username,
    skin: makeSkin(p.idx, p.username),
    online: p.online,
    team: team
      ? {
          id: team.teamId,
          name: team.name,
          tag: team.tag,
          banner: team.banner,
          elo: team.teamElo,
          division: team.division,
        }
      : null,
    rankedPosition: p.rankedPosition,
    playerElo: p.elo,
    division: current,
    kills: p.kills,
    deaths: p.deaths,
    kdRatio: Number((p.kills / Math.max(1, p.deaths)).toFixed(2)),
    divisionProgressPct: progressPct,
    activePlaytimeSeconds: p.activeSeconds,
    blocksMined: p.blocksMined,
    recentForm:
      p.idx % 3 === 0
        ? ['W', 'W', 'L', 'W', 'W']
        : p.idx % 2 === 0
          ? ['W', 'L', 'W', 'W', 'W']
          : ['W', 'W', 'W', 'L', 'W'],
    corruptionId: p.corruptionId,
  };
}

export function getFixturePlayerLeaderboard(
  category: Exclude<LeaderboardCategory, 'team_elo'>,
): LeaderboardPlayerEntry[] {
  if (category === 'ranked') {
    return SEED_PLAYERS.map((p, idx) => toLeaderboardPlayerEntry(p, idx + 1));
  }
  if (category === 'elo') {
    return [...SEED_PLAYERS]
      .sort((a, b) => b.elo - a.elo)
      .slice(0, 20)
      .map((p, idx) => toLeaderboardPlayerEntry(p, idx + 1));
  }
  return [...SEED_PLAYERS]
    .sort((a, b) => b.activeSeconds - a.activeSeconds)
    .slice(0, 20)
    .map((p, idx) => toLeaderboardPlayerEntry(p, idx + 1));
}

export function getFixturePlayerProfile(
  identifier: string,
): PlayerProfileFull | null {
  const lower = identifier.trim().toLowerCase();
  const seed =
    SEED_PLAYERS.find(
      (p) => p.uuid.toLowerCase() === lower || p.username.toLowerCase() === lower,
    ) ?? null;
  if (!seed) return null;

  const { current, next, progressPct } = divisionForElo(seed.elo);
  const team =
    seed.teamIdx !== null ? FIXTURE_TEAM_LEADERBOARD[seed.teamIdx] : null;
  const rankTier =
    DEFAULT_RANK_TIERS.find((t) => t.rank === seed.rankedPosition) ?? null;
  const opp1 = SEED_PLAYERS[(seed.idx) % SEED_PLAYERS.length];
  const opp2 = SEED_PLAYERS[(seed.idx + 2) % SEED_PLAYERS.length];

  const baseTs = Date.UTC(2026, 10, 1, 18, 0, 0);
  const eloHistory = Array.from({ length: 14 }, (_, hIdx) => {
    const delta = hIdx % 4 === 2 ? -18 : 22;
    const eloAtPoint = Math.max(1000, seed.elo - (13 - hIdx) * 14 + (hIdx % 3) * 8);
    return {
      timestampIso: new Date(baseTs + hIdx * 86400_000 * 2).toISOString(),
      elo: hIdx === 13 ? seed.elo : eloAtPoint,
      delta: hIdx === 0 ? null : delta,
      encounterId: `fixture-enc-${seed.idx}-${hIdx}`,
      eventType:
        hIdx === 9
          ? ('promotion' as const)
          : hIdx === 5
            ? ('demotion' as const)
            : ('match' as const),
      note: hIdx === 9 ? `Promoted to ${current.name}` : null,
    };
  });

  const heatmap = Array.from({ length: 42 }, (_, dIdx) => {
    const d = new Date(Date.UTC(2026, 10, 1 + dIdx));
    const active = ((dIdx + seed.idx) % 5 === 0 ? 0 : 3200 + ((dIdx * 913) % 10800));
    return {
      dateIso: d.toISOString().slice(0, 10),
      activeSeconds: active,
      sessionsCount: active === 0 ? 0 : 1 + (dIdx % 3),
    };
  });

  return {
    uuid: seed.uuid,
    username: seed.username,
    previousUsernames: [`LegacyFixture_${seed.idx}`],
    skin: makeSkin(seed.idx, seed.username),
    online: seed.online,
    lastRecordedActivityIso: '2026-12-10T17:45:00Z',
    trackingStartedAtIso: '2026-10-01T00:00:00Z',
    team: team
      ? {
          id: team.teamId,
          name: team.name,
          tag: team.tag,
          banner: team.banner,
          elo: team.teamElo,
          division: team.division,
          role: team.leader.uuid === seed.uuid ? 'Leader' : 'Member',
          joinedAtIso: '2026-10-04T14:20:00Z',
        }
      : null,
    teamHistory: team
      ? [
          {
            teamId: team.teamId,
            teamName: team.name,
            teamTag: team.tag,
            role: team.leader.uuid === seed.uuid ? 'Leader' : 'Member',
            action: team.leader.uuid === seed.uuid ? 'created' : 'joined',
            joinedAtIso: '2026-10-04T14:20:00Z',
            leftAtIso: null,
            reason: null,
          },
          {
            teamId: 'fixture-team-legacy',
            teamName: 'Fixture Obsidian Outriders',
            teamTag: 'OUT',
            role: 'Member',
            action: 'left',
            joinedAtIso: '2026-09-12T10:00:00Z',
            leftAtIso: '2026-10-03T18:30:00Z',
            reason: 'Transferred to primary roster',
          },
        ]
      : [],
    corruptionId: seed.corruptionId,
    ranked: {
      position: seed.rankedPosition,
      previousPosition: Math.min(30, seed.rankedPosition + 2),
      highestPosition: Math.max(1, seed.rankedPosition - 1),
      assignedAtIso: '2026-12-06T20:15:00Z',
      perksAvailable: rankTier?.perksAvailable ?? false,
      hearts: rankTier?.hearts ?? null,
      xpMultiplier: rankTier?.xpMultiplier ?? null,
      potionMultiplier: rankTier?.potionMultiplier ?? null,
      extraInventorySlots: rankTier?.extraInventorySlots ?? null,
      specialItems:
        seed.rankedPosition === 1
          ? [{ id: 'hierarchy_hammer', name: 'Hierarchy Hammer', verified: true }]
          : seed.rankedPosition <= 5
            ? [{ id: 'diamond_spear', name: 'Diamond Spear Eligible', verified: true }]
            : [],
    },
    rankHistory: [
      {
        timestampIso: '2026-12-06T20:15:00Z',
        fromRank: Math.min(30, seed.rankedPosition + 2),
        toRank: seed.rankedPosition,
        reason: 'Fixture Ranked bracket evaluation',
      },
      {
        timestampIso: '2026-11-18T19:00:00Z',
        fromRank: Math.min(30, seed.rankedPosition + 4),
        toRank: Math.min(30, seed.rankedPosition + 2),
        reason: 'Fixture Weekly placement',
      },
    ],
    elo: {
      current: seed.elo,
      highest: seed.elo + 64,
      lowest: Math.max(1000, seed.elo - 290),
      division: current,
      nextDivision: next,
      divisionProgressPct: progressPct,
      totalGained: 840,
      totalLost: 310,
      biggestGain: 42,
      promotionsCount: 3,
      demotionsCount: 1,
      strongestDefeated: {
        uuid: opp1.uuid,
        username: opp1.username,
        eloAtMatch: opp1.elo,
        occurredAtIso: '2026-12-08T21:14:00Z',
      },
      history: eloHistory,
    },
    combat: {
      ordinaryKills: seed.kills,
      ordinaryDeaths: seed.deaths,
      ordinaryKd: Number((seed.kills / Math.max(1, seed.deaths)).toFixed(2)),
      ratedVictories: 34,
      ratedDefeats: 12,
      ratedWinRatePct: 73.9,
      damageDealt: 48_920,
      damageReceived: 29_410,
      currentStreak: 4,
      bestWinStreak: 9,
      worstLossStreak: 3,
      recentForm: ['W', 'W', 'L', 'W', 'W'],
      mostUsedWeapons: [
        {
          weaponId: 'minecraft:mace',
          weaponName: 'Heavy Mace',
          uses: 42,
          kills: 21,
          damageDealt: 19_800,
        },
        {
          weaponId: 'minecraft:netherite_sword',
          weaponName: 'Netherite Sword',
          uses: 68,
          kills: 19,
          damageDealt: 18_240,
        },
        {
          weaponId: 'minecraft:trident',
          weaponName: 'Trident',
          uses: 16,
          kills: 5,
          damageDealt: 4_120,
        },
      ],
      strongestDefeatedOpponents: [
        {
          uuid: opp1.uuid,
          username: opp1.username,
          elo: opp1.elo,
          defeatedCount: 4,
        },
        {
          uuid: opp2.uuid,
          username: opp2.username,
          elo: opp2.elo,
          defeatedCount: 2,
        },
      ],
      trends: [
        { periodLabel: 'Week 1', victories: 6, defeats: 3, eloDelta: 48 },
        { periodLabel: 'Week 2', victories: 8, defeats: 2, eloDelta: 96 },
        { periodLabel: 'Week 3', victories: 9, defeats: 4, eloDelta: 64 },
        { periodLabel: 'Week 4', victories: 11, defeats: 3, eloDelta: 112 },
      ],
      recentEncounters: [
        {
          id: `fixture-enc-${seed.idx}-13`,
          occurredAtIso: '2026-12-09T21:40:00Z',
          durationSeconds: 184,
          rated: true,
          arenaOrWorld: 'Overworld · Obsidian Wastes',
          outcome: 'victory',
          opponentUuid: opp1.uuid,
          opponentUsername: opp1.username,
          opponentSkin: makeSkin(opp1.idx, opp1.username),
          finalWeaponId: 'minecraft:mace',
          finalWeaponName: 'Mace',
          damageDealt: 312.5,
          damageReceived: 184.0,
          healingDone: 96.0,
          assists: 1,
          playerEloDelta: 24,
          teamEloDelta: 18,
          deathCause: null,
          participantCount: 3,
        },
        {
          id: `fixture-enc-${seed.idx}-12`,
          occurredAtIso: '2026-12-07T19:15:00Z',
          durationSeconds: 142,
          rated: true,
          arenaOrWorld: 'Nether · Basalt Bridge',
          outcome: 'defeat',
          opponentUuid: opp2.uuid,
          opponentUsername: opp2.username,
          opponentSkin: makeSkin(opp2.idx, opp2.username),
          finalWeaponId: 'minecraft:netherite_sword',
          finalWeaponName: 'Netherite Sword',
          damageDealt: 198.0,
          damageReceived: 264.0,
          healingDone: 52.0,
          assists: 0,
          playerEloDelta: -18,
          teamEloDelta: -12,
          deathCause: 'Slain by Netherite Sword',
          participantCount: 2,
        },
      ],
    },
    activity: {
      activePlaytimeSeconds: seed.activeSeconds,
      totalPlaytimeSeconds: Math.round(seed.activeSeconds * 1.14),
      afkPlaytimeSeconds: Math.round(seed.activeSeconds * 0.14),
      longestSessionSeconds: 21_420,
      dailySeconds: heatmap.slice(-10).map((c) => ({
        dateIso: c.dateIso,
        activeSeconds: c.activeSeconds,
        afkSeconds: Math.round(c.activeSeconds * 0.12),
      })),
      weeklySeconds: [
        { weekLabel: 'Nov W2', activeSeconds: 86_400 },
        { weekLabel: 'Nov W3', activeSeconds: 104_200 },
        { weekLabel: 'Nov W4', activeSeconds: 92_800 },
        { weekLabel: 'Dec W1', activeSeconds: 118_500 },
      ],
      monthlySeconds: [
        { monthLabel: '2026-10', activeSeconds: 196_000 },
        { monthLabel: '2026-11', activeSeconds: 284_400 },
        { monthLabel: '2026-12', activeSeconds: 118_500 },
      ],
      heatmap,
      sessions: [
        {
          id: `sess-${seed.idx}-1`,
          startedAtIso: '2026-12-10T14:10:00Z',
          endedAtIso: '2026-12-10T17:45:00Z',
          activeSeconds: 11_400,
          afkSeconds: 1_500,
        },
        {
          id: `sess-${seed.idx}-2`,
          startedAtIso: '2026-12-09T18:20:00Z',
          endedAtIso: '2026-12-09T23:10:00Z',
          activeSeconds: 15_900,
          afkSeconds: 1_500,
        },
      ],
    },
    worldStats: [
      {
        statKey: 'minecraft:mined:minecraft:obsidian',
        category: 'mined',
        itemId: 'minecraft:obsidian',
        displayName: 'Obsidian',
        value: 2840 - seed.idx * 30,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/block/obsidian.png',
      },
      {
        statKey: 'minecraft:mined:minecraft:deepslate',
        category: 'mined',
        itemId: 'minecraft:deepslate',
        displayName: 'Deepslate',
        value: 44_120 - seed.idx * 420,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/block/deepslate.png',
      },
      {
        statKey: 'minecraft:mined:minecraft:crying_obsidian',
        category: 'mined',
        itemId: 'minecraft:crying_obsidian',
        displayName: 'Crying Obsidian',
        value: 412,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/block/crying_obsidian.png',
      },
      {
        statKey: 'minecraft:mined:minecraft:cobblestone',
        category: 'mined',
        itemId: 'minecraft:cobblestone',
        displayName: 'Cobblestone',
        value: 18_920,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/block/cobblestone.png',
      },
      {
        statKey: 'minecraft:custom:minecraft:walk_one_cm',
        category: 'custom',
        itemId: 'minecraft:walk_one_cm',
        displayName: 'Distance Walked',
        value: 42_850_000,
        unit: 'cm',
        iconPath: null,
      },
      {
        statKey: 'minecraft:custom:minecraft:sprint_one_cm',
        category: 'custom',
        itemId: 'minecraft:sprint_one_cm',
        displayName: 'Distance Sprinted',
        value: 68_420_000,
        unit: 'cm',
        iconPath: null,
      },
      {
        statKey: 'minecraft:custom:minecraft:aviate_one_cm',
        category: 'custom',
        itemId: 'minecraft:aviate_one_cm',
        displayName: 'Distance Flown',
        value: 94_100_000,
        unit: 'cm',
        iconPath: null,
      },
      {
        statKey: 'minecraft:custom:minecraft:swim_one_cm',
        category: 'custom',
        itemId: 'minecraft:swim_one_cm',
        displayName: 'Distance Swum',
        value: 3_480_000,
        unit: 'cm',
        iconPath: null,
      },
      {
        statKey: 'minecraft:custom:minecraft:jump',
        category: 'custom',
        itemId: 'minecraft:jump',
        displayName: 'Jumps',
        value: 142_810,
        unit: 'count',
        iconPath: null,
      },
      {
        statKey: 'minecraft:custom:minecraft:fish_caught',
        category: 'custom',
        itemId: 'minecraft:fish_caught',
        displayName: 'Fish Caught',
        value: 184,
        unit: 'count',
        iconPath: null,
      },
      {
        statKey: 'minecraft:custom:minecraft:traded_with_villager',
        category: 'custom',
        itemId: 'minecraft:traded_with_villager',
        displayName: 'Villager Trades',
        value: 964,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/item/emerald.png',
      },
      {
        statKey: 'minecraft:killed:minecraft:wither_skeleton',
        category: 'killed',
        itemId: 'minecraft:wither_skeleton',
        displayName: 'Wither Skeletons Killed',
        value: 312,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/item/netherite_sword.png',
      },
      {
        statKey: 'minecraft:killed_by:minecraft:player',
        category: 'killed_by',
        itemId: 'minecraft:player',
        displayName: 'Killed by Player',
        value: seed.deaths,
        unit: 'count',
        iconPath: '/assets/minecraft/textures/item/iron_sword.png',
      },
    ],
    itemStats: [
      {
        itemId: 'minecraft:golden_apple',
        displayName: 'Golden Apple',
        category: 'consumable',
        crafted: 240,
        used: 218,
        broken: null,
        pickedUp: 412,
        dropped: 28,
        iconPath: '/assets/minecraft/textures/item/golden_apple.png',
      },
      {
        itemId: 'minecraft:ender_pearl',
        displayName: 'Ender Pearl',
        category: 'utility',
        crafted: null,
        used: 1240,
        broken: null,
        pickedUp: 1620,
        dropped: 180,
        iconPath: '/assets/minecraft/textures/item/ender_pearl.png',
      },
      {
        itemId: 'minecraft:wind_charge',
        displayName: 'Wind Charge',
        category: 'combat',
        crafted: 640,
        used: 590,
        broken: null,
        pickedUp: 720,
        dropped: 40,
        iconPath: '/assets/minecraft/textures/item/wind_charge.png',
      },
      {
        itemId: 'minecraft:mace',
        displayName: 'Mace',
        category: 'weapon',
        crafted: 2,
        used: 412,
        broken: 0,
        pickedUp: 4,
        dropped: 0,
        iconPath: '/assets/minecraft/textures/item/mace.png',
        verifiedCustomAssetId: 'heavy_mace',
      },
      {
        itemId: 'minecraft:netherite_sword',
        displayName: 'Netherite Sword',
        category: 'weapon',
        crafted: 4,
        used: 980,
        broken: 0,
        pickedUp: 6,
        dropped: 1,
        iconPath: '/assets/minecraft/textures/item/netherite_sword.png',
      },
      {
        itemId: 'minecraft:end_crystal',
        displayName: 'End Crystal',
        category: 'combat',
        crafted: 168,
        used: 152,
        broken: null,
        pickedUp: 190,
        dropped: 12,
        iconPath: '/assets/minecraft/textures/item/end_crystal.png',
      },
    ],
    advancements: [
      {
        id: 'minecraft:end/kill_dragon',
        title: 'Free the End',
        description: 'Defeat the Ender Dragon in the End dimension.',
        category: 'end',
        completed: true,
        completedAtIso: '2026-10-08T22:14:00Z',
        criteriaCompleted: 1,
        criteriaTotal: 1,
      },
      {
        id: 'minecraft:adventure/overoverkill',
        title: 'Over-Overkill',
        description: 'Deal 50 hearts of damage in a single hit using the Mace.',
        category: 'adventure',
        completed: true,
        completedAtIso: '2026-11-12T20:05:00Z',
        criteriaCompleted: 1,
        criteriaTotal: 1,
      },
      {
        id: 'minecraft:nether/netherite_armor',
        title: 'Cover Me in Debris',
        description: 'Acquire a full suit of Netherite armor.',
        category: 'nether',
        completed: true,
        completedAtIso: '2026-10-14T16:40:00Z',
        criteriaCompleted: 4,
        criteriaTotal: 4,
      },
    ],
    records: [
      {
        id: 'rec-peak-elo',
        label: 'Peak Player ELO',
        valueFormatted: `${seed.elo + 64} ELO`,
        achievedAtIso: '2026-12-03T21:10:00Z',
        category: 'elo',
      },
      {
        id: 'rec-win-streak',
        label: 'Longest Win Streak',
        valueFormatted: '9 Rated Wins',
        achievedAtIso: '2026-11-26T18:50:00Z',
        category: 'combat',
      },
      {
        id: 'rec-longest-session',
        label: 'Longest Continuous Session',
        valueFormatted: '5h 57m',
        achievedAtIso: '2026-11-19T04:12:00Z',
        category: 'activity',
      },
    ],
    rivalries: [
      {
        opponentId: opp1.uuid,
        opponentName: opp1.username,
        opponentKind: 'player',
        opponentSkin: makeSkin(opp1.idx, opp1.username),
        opponentBanner: null,
        totalEncounters: 7,
        victories: 4,
        defeats: 3,
        ratingGained: 92,
        ratingLost: 54,
        recentForm: ['W', 'L', 'W', 'W', 'L'],
        lastEncounterIso: '2026-12-09T21:40:00Z',
        damageDealt: 1840,
        damageReceived: 1620,
      },
      {
        opponentId: opp2.uuid,
        opponentName: opp2.username,
        opponentKind: 'player',
        opponentSkin: makeSkin(opp2.idx, opp2.username),
        opponentBanner: null,
        totalEncounters: 4,
        victories: 2,
        defeats: 2,
        ratingGained: 44,
        ratingLost: 38,
        recentForm: ['L', 'W', 'W', 'L'],
        lastEncounterIso: '2026-12-07T19:15:00Z',
        damageDealt: 910,
        damageReceived: 985,
      },
    ],
  };
}

export function getFixtureEncounterDetail(
  encounterId: string,
): CombatEncounterDetail | null {
  const p1 = SEED_PLAYERS[0];
  const p2 = SEED_PLAYERS[1];
  const p3 = SEED_PLAYERS[2];
  return {
    id: encounterId,
    occurredAtIso: '2026-12-09T21:40:00Z',
    durationSeconds: 184,
    rated: true,
    arenaOrWorld: 'Overworld · Obsidian Wastes',
    outcome: 'victory',
    opponentUuid: p2.uuid,
    opponentUsername: p2.username,
    opponentSkin: makeSkin(p2.idx, p2.username),
    finalWeaponId: 'minecraft:mace',
    finalWeaponName: 'Mace',
    damageDealt: 312.5,
    damageReceived: 184.0,
    healingDone: 96.0,
    assists: 1,
    playerEloDelta: 24,
    teamEloDelta: 18,
    deathCause: null,
    participantCount: 3,
    participants: [
      {
        uuid: p1.uuid,
        username: p1.username,
        skin: makeSkin(p1.idx, p1.username),
        teamId: FIXTURE_TEAM_LEADERBOARD[0].teamId,
        teamName: FIXTURE_TEAM_LEADERBOARD[0].name,
        outcome: 'victory',
        damageDealt: 312.5,
        damageReceived: 184.0,
        healingDone: 96.0,
        weaponId: 'minecraft:mace',
        weaponName: 'Mace',
        eloDelta: 24,
      },
      {
        uuid: p3.uuid,
        username: p3.username,
        skin: makeSkin(p3.idx, p3.username),
        teamId: FIXTURE_TEAM_LEADERBOARD[0].teamId,
        teamName: FIXTURE_TEAM_LEADERBOARD[0].name,
        outcome: 'assist',
        damageDealt: 128.0,
        damageReceived: 92.0,
        healingDone: 44.0,
        weaponId: 'minecraft:netherite_sword',
        weaponName: 'Netherite Sword',
        eloDelta: 10,
      },
      {
        uuid: p2.uuid,
        username: p2.username,
        skin: makeSkin(p2.idx, p2.username),
        teamId: FIXTURE_TEAM_LEADERBOARD[1].teamId,
        teamName: FIXTURE_TEAM_LEADERBOARD[1].name,
        outcome: 'defeat',
        damageDealt: 184.0,
        damageReceived: 440.5,
        healingDone: 110.0,
        weaponId: 'minecraft:netherite_sword',
        weaponName: 'Netherite Sword',
        eloDelta: -24,
      },
    ],
    notes: [
      'Isolated dev fixture encounter (multi-participant rated skirmish).',
    ],
  };
}

export function getFixtureTeamProfile(teamId: string): TeamProfileFull | null {
  const lower = teamId.trim().toLowerCase();
  const team =
    FIXTURE_TEAM_LEADERBOARD.find(
      (t) => t.teamId.toLowerCase() === lower || t.name.toLowerCase() === lower,
    ) ?? null;
  if (!team) return null;

  const rivalTeam =
    FIXTURE_TEAM_LEADERBOARD.find((t) => t.teamId !== team.teamId) ??
    FIXTURE_TEAM_LEADERBOARD[0];

  const baseTs = Date.UTC(2026, 10, 2, 16, 0, 0);
  return {
    id: team.teamId,
    name: team.name,
    tag: team.tag,
    archived: false,
    createdAtIso: '2026-10-03T12:00:00Z',
    trackingStartedAtIso: '2026-10-03T12:00:00Z',
    banner: team.banner,
    leader: team.leader,
    teamElo: team.teamElo,
    highestTeamElo: team.teamElo + 58,
    lowestTeamElo: Math.max(1000, team.teamElo - 240),
    division: team.division,
    roster: team.membersPreview.map((m, i) => ({
      uuid: m.uuid,
      username: m.username,
      role: m.role,
      online: m.online,
      skin: m.skin,
      joinedAtIso: '2026-10-04T14:20:00Z',
      playerElo: SEED_PLAYERS[i]?.elo ?? 1600,
      contributionKills: 84 - i * 8,
      contributionDeaths: 22 + i * 2,
      contributionEloDelta: 110 - i * 14,
      contributionActiveSeconds: (140 - i * 12) * 3600,
    })),
    membershipHistory: team.membersPreview.map((m, i) => ({
      uuid: m.uuid,
      username: m.username,
      action: i === 0 ? ('created' as const) : ('joined' as const),
      role: m.role,
      occurredAtIso: '2026-10-03T12:00:00Z',
    })),
    combat: {
      lifetimeKills: team.kills,
      lifetimeDeaths: team.deaths,
      lifetimeKd: team.kdRatio,
      currentRosterKills: Math.max(0, (team.kills ?? 100) - 32),
      currentRosterDeaths: Math.max(0, (team.deaths ?? 40) - 12),
      ratedVictories: 28,
      ratedDefeats: 9,
      ratedWinRatePct: 75.7,
    },
    eloHistory: Array.from({ length: 12 }, (_, idx) => ({
      timestampIso: new Date(baseTs + idx * 86400_000 * 3).toISOString(),
      elo: idx === 11 ? team.teamElo : team.teamElo - (11 - idx) * 18,
      delta: idx === 0 ? null : idx % 4 === 2 ? -14 : 26,
      encounterId: `fixture-team-enc-${idx}`,
      eventType: idx === 8 ? ('promotion' as const) : ('match' as const),
      note: null,
    })),
    recentEncounters: [
      {
        id: `fixture-enc-team-${team.teamId}-1`,
        occurredAtIso: '2026-12-09T21:40:00Z',
        durationSeconds: 215,
        rated: true,
        arenaOrWorld: 'Overworld · End Portal Rim',
        outcome: 'victory',
        opponentUuid: rivalTeam.leader.uuid,
        opponentUsername: rivalTeam.name,
        opponentSkin: rivalTeam.leader.skin,
        finalWeaponId: 'minecraft:mace',
        finalWeaponName: 'Mace',
        damageDealt: 620,
        damageReceived: 410,
        healingDone: 180,
        assists: 2,
        playerEloDelta: null,
        teamEloDelta: 28,
        deathCause: null,
        participantCount: 4,
      },
    ],
    activity: {
      combinedActiveSeconds: team.membersPreview.length * 112 * 3600,
      dailySeconds: Array.from({ length: 10 }, (_, d) => ({
        dateIso: new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10),
        activeSeconds: 18_000 + d * 2_400,
      })),
    },
    rivalries: [
      {
        opponentId: rivalTeam.teamId,
        opponentName: rivalTeam.name,
        opponentKind: 'team',
        opponentSkin: null,
        opponentBanner: rivalTeam.banner,
        totalEncounters: 6,
        victories: 4,
        defeats: 2,
        ratingGained: 96,
        ratingLost: 42,
        recentForm: ['W', 'W', 'L', 'W', 'W'],
        lastEncounterIso: '2026-12-09T21:40:00Z',
        damageDealt: 2840,
        damageReceived: 2190,
      },
    ],
    records: [
      {
        id: 'team-rec-peak',
        label: 'Peak Team ELO',
        valueFormatted: `${team.teamElo + 58} ELO`,
        achievedAtIso: '2026-12-04T22:00:00Z',
        category: 'elo',
      },
    ],
  };
}

export function getFixturePlayerComparison(
  leftId: string,
  rightId: string,
): PlayerComparisonBundle | null {
  const left = getFixturePlayerProfile(leftId);
  const right = getFixturePlayerProfile(rightId);
  if (!left || !right) return null;
  return {
    left,
    right,
    headToHead: {
      totalEncounters: 5,
      leftVictories: 3,
      rightVictories: 2,
      draws: 0,
      lastEncounterIso: '2026-12-09T21:40:00Z',
      recentEncounters: left.combat.recentEncounters,
    },
  };
}

export function getFixtureTeamComparison(
  leftId: string,
  rightId: string,
): TeamComparisonBundle | null {
  const left = getFixtureTeamProfile(leftId);
  const right = getFixtureTeamProfile(rightId);
  if (!left || !right) return null;
  return {
    left,
    right,
    headToHead: {
      totalEncounters: 6,
      leftVictories: 4,
      rightVictories: 2,
      draws: 0,
      lastEncounterIso: '2026-12-09T21:40:00Z',
      recentEncounters: left.recentEncounters,
    },
  };
}

export const FIXTURE_HALL_OF_FAME: HallOfFameEntry[] = [
  {
    categoryKey: 'highest_player_elo',
    title: 'Highest Recorded Player ELO',
    metricLabel: 'Peak Player ELO',
    metricValueFormatted: '2,404 ELO',
    achievedAtIso: '2026-12-03T21:10:00Z',
    holderKind: 'player',
    holderId: SEED_PLAYERS[0].uuid,
    holderName: SEED_PLAYERS[0].username,
    skin: makeSkin(1, SEED_PLAYERS[0].username),
    banner: null,
    seasonLabel: 'Fixture Season 01',
  },
  {
    categoryKey: 'highest_team_elo',
    title: 'Highest Recorded Team ELO',
    metricLabel: 'Peak Team ELO',
    metricValueFormatted: '2,298 ELO',
    achievedAtIso: '2026-12-04T22:00:00Z',
    holderKind: 'team',
    holderId: FIXTURE_TEAM_LEADERBOARD[0].teamId,
    holderName: FIXTURE_TEAM_LEADERBOARD[0].name,
    skin: null,
    banner: FIXTURE_TEAM_LEADERBOARD[0].banner,
    seasonLabel: 'Fixture Season 01',
  },
  {
    categoryKey: 'longest_win_streak',
    title: 'Longest Rated Win Streak',
    metricLabel: 'Consecutive Wins',
    metricValueFormatted: '9 Wins',
    achievedAtIso: '2026-11-26T18:50:00Z',
    holderKind: 'player',
    holderId: SEED_PLAYERS[1].uuid,
    holderName: SEED_PLAYERS[1].username,
    skin: makeSkin(2, SEED_PLAYERS[1].username),
    banner: null,
    seasonLabel: 'Fixture Season 01',
  },
  {
    categoryKey: 'most_kills',
    title: 'Most Recorded PvP Kills',
    metricLabel: 'Verified Kills',
    metricValueFormatted: '194 Kills',
    achievedAtIso: '2026-12-10T16:00:00Z',
    holderKind: 'player',
    holderId: SEED_PLAYERS[0].uuid,
    holderName: SEED_PLAYERS[0].username,
    skin: makeSkin(1, SEED_PLAYERS[0].username),
    banner: null,
    seasonLabel: 'Fixture Season 01',
  },
  {
    categoryKey: 'most_active_playtime',
    title: 'Most Active Playtime (Non-AFK)',
    metricLabel: 'Active Time',
    metricValueFormatted: '210h 0m',
    achievedAtIso: '2026-12-10T17:45:00Z',
    holderKind: 'player',
    holderId: SEED_PLAYERS[0].uuid,
    holderName: SEED_PLAYERS[0].username,
    skin: makeSkin(1, SEED_PLAYERS[0].username),
    banner: null,
    seasonLabel: 'Fixture Season 01',
  },
  {
    categoryKey: 'ranked_champion',
    title: 'Ranked #1 Sovereignty Holder',
    metricLabel: 'RankedSMPX Position',
    metricValueFormatted: 'Rank #1',
    achievedAtIso: '2026-12-06T20:15:00Z',
    holderKind: 'player',
    holderId: SEED_PLAYERS[0].uuid,
    holderName: SEED_PLAYERS[0].username,
    skin: makeSkin(1, SEED_PLAYERS[0].username),
    banner: null,
    seasonLabel: 'Fixture Season 01',
  },
];

export function searchFixtureEntities(query: string): GlobalSearchResults {
  const q = query.trim().toLowerCase();
  const players = SEED_PLAYERS.filter(
    (p) =>
      p.username.toLowerCase().includes(q) ||
      `legacyfixture_${p.idx}`.includes(q) ||
      String(p.rankedPosition) === q,
  )
    .slice(0, 10)
    .map((p) => {
      const legacyMatch = !p.username.toLowerCase().includes(q)
        ? `LegacyFixture_${p.idx}`
        : null;
      const team =
        p.teamIdx !== null ? FIXTURE_TEAM_LEADERBOARD[p.teamIdx] : null;
      return {
        uuid: p.uuid,
        username: p.username,
        matchedPreviousName: legacyMatch,
        online: p.online,
        skin: makeSkin(p.idx, p.username),
        rankedPosition: p.rankedPosition,
        playerElo: p.elo,
        activePlaytimeSeconds: p.activeSeconds,
        teamName: team?.name ?? null,
      };
    });

  const teams = FIXTURE_TEAM_LEADERBOARD.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      (t.tag && t.tag.toLowerCase().includes(q)),
  )
    .slice(0, 8)
    .map((t) => ({
      id: t.teamId,
      name: t.name,
      tag: t.tag,
      teamElo: t.teamElo,
      memberCount: t.memberCount,
      banner: t.banner,
      archived: false,
    }));

  return { query, players, teams };
}
