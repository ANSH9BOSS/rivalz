/**
 * Rivalz Core Public Read-Only API & WebSocket Types.
 *
 * Notice: The repository did not include RIVALZ_WEBSITE_INTEGRATION_EXPORT;
 * therefore this schema defines a strictly typed, runtime-validated public
 * contract adapter awaiting authoritative OpenAPI / AsyncAPI verification.
 */

export type LeaderboardCategory = 'ranked' | 'elo' | 'playtime' | 'team_elo';

export type SkinModelVariant = 'steve' | 'alex';

export interface PlayerSkinContract {
  uuid: string;
  username: string;
  model: SkinModelVariant;
  skinUrl: string | null;
  capeUrl: string | null;
  updatedAt: string | null;
}

export interface DivisionDefinition {
  id: string;
  name: string;
  shortName: string;
  minElo: number;
  maxElo: number | null;
  colorHex: string;
  accentHex: string;
  tierOrder: number;
}

export interface CompetitiveConfigSnapshot {
  divisions: DivisionDefinition[];
  rankedSeasonName: string | null;
  rankedTotalPositions: number;
  eloTrackingStartIso: string | null;
  activityTrackingStartIso: string | null;
  contractVersion: string | null;
}

export interface LiveServerTelemetry {
  online: boolean;
  address: string;
  playersOnline: number | null;
  playersMax: number | null;
  version: string | null;
  tps: number | null;
  mspt: number | null;
  lastSyncIso: string | null;
  motd: string | null;
}

export interface MinecraftStatRegistryEntry {
  key: string; // e.g., "minecraft:mined:minecraft:obsidian" or "minecraft:custom:minecraft:walk_one_cm"
  category:
    | 'mined'
    | 'broken'
    | 'crafted'
    | 'used'
    | 'picked_up'
    | 'dropped'
    | 'killed'
    | 'killed_by'
    | 'custom';
  namespace: string;
  itemId: string;
  displayName: string;
  unit: 'count' | 'cm' | 'ticks' | 'damage' | 'raw';
  iconPath: string | null;
  verifiedCustomAssetId?: string | null;
}

export interface TeamBannerLayer {
  pattern: string;
  color: string;
}

export interface TeamBannerSpec {
  baseColor: string;
  layers: TeamBannerLayer[];
}

export interface TeamSummaryRef {
  id: string;
  name: string;
  tag: string | null;
  banner: TeamBannerSpec | null;
  elo: number | null;
  division: DivisionDefinition | null;
  archived?: boolean;
}

export interface RankedPositionSummary {
  position: number; // 1..30, 0 = UNRANKED, -1 = BLACKLISTED
  previousPosition: number | null;
  highestPosition: number | null;
  assignedAtIso: string | null;
  perksAvailable: boolean;
  hearts: number | null;
  xpMultiplier: number | null;
  potionMultiplier: number | null;
  extraInventorySlots: number | null;
  specialItems: Array<{
    id: string;
    name: string;
    verified: boolean;
  }>;
}

export interface LeaderboardPlayerEntry {
  position: number;
  uuid: string;
  username: string;
  skin: PlayerSkinContract;
  online: boolean;
  team: TeamSummaryRef | null;
  rankedPosition: number | null;
  playerElo: number | null;
  division: DivisionDefinition | null;
  kills: number | null;
  deaths: number | null;
  kdRatio: number | null;
  divisionProgressPct: number | null;
  activePlaytimeSeconds: number | null;
  blocksMined: number | null;
  recentForm: Array<'W' | 'L' | 'D'>;
  corruptionId: string | null;
}

export interface LeaderboardTeamEntry {
  position: number;
  teamId: string;
  name: string;
  tag: string | null;
  banner: TeamBannerSpec | null;
  teamElo: number;
  division: DivisionDefinition | null;
  leader: {
    uuid: string;
    username: string;
    skin: PlayerSkinContract;
  };
  memberCount: number;
  membersPreview: Array<{
    uuid: string;
    username: string;
    role: string;
    online: boolean;
    skin: PlayerSkinContract;
  }>;
  kills: number | null;
  deaths: number | null;
  kdRatio: number | null;
}

export interface EloHistoryPoint {
  timestampIso: string;
  elo: number;
  delta: number | null;
  encounterId: string | null;
  eventType: 'match' | 'promotion' | 'demotion' | 'adjustment';
  note: string | null;
}

export interface CombatParticipant {
  uuid: string;
  username: string;
  skin: PlayerSkinContract;
  teamId: string | null;
  teamName: string | null;
  outcome: 'victory' | 'defeat' | 'assist' | 'draw';
  damageDealt: number | null;
  damageReceived: number | null;
  healingDone: number | null;
  weaponId: string | null;
  weaponName: string | null;
  eloDelta: number | null;
}

export interface CombatEncounterSummary {
  id: string;
  occurredAtIso: string;
  durationSeconds: number | null;
  rated: boolean;
  arenaOrWorld: string | null;
  outcome: 'victory' | 'defeat' | 'draw';
  opponentUuid: string | null;
  opponentUsername: string | null;
  opponentSkin: PlayerSkinContract | null;
  finalWeaponId: string | null;
  finalWeaponName: string | null;
  damageDealt: number | null;
  damageReceived: number | null;
  healingDone: number | null;
  assists: number | null;
  playerEloDelta: number | null;
  teamEloDelta: number | null;
  deathCause: string | null;
  participantCount: number;
}

export interface CombatEncounterDetail extends CombatEncounterSummary {
  participants: CombatParticipant[];
  notes: string[];
}

export interface RivalryRecord {
  opponentId: string;
  opponentName: string;
  opponentKind: 'player' | 'team';
  opponentSkin: PlayerSkinContract | null;
  opponentBanner: TeamBannerSpec | null;
  totalEncounters: number;
  victories: number;
  defeats: number;
  ratingGained: number | null;
  ratingLost: number | null;
  recentForm: Array<'W' | 'L' | 'D'>;
  lastEncounterIso: string | null;
  damageDealt: number | null;
  damageReceived: number | null;
}

export interface ActivityHeatmapCell {
  dateIso: string; // YYYY-MM-DD
  activeSeconds: number;
  sessionsCount: number;
}

export interface ActivitySessionRecord {
  id: string;
  startedAtIso: string;
  endedAtIso: string | null;
  activeSeconds: number;
  afkSeconds: number;
}

export interface PlayerStatValue {
  statKey: string;
  category: MinecraftStatRegistryEntry['category'];
  itemId: string;
  displayName: string;
  value: number;
  unit: MinecraftStatRegistryEntry['unit'];
  iconPath: string | null;
  verifiedCustomAssetId?: string | null;
}

export interface PlayerItemStatRow {
  itemId: string;
  displayName: string;
  category: string;
  crafted: number | null;
  used: number | null;
  broken: number | null;
  pickedUp: number | null;
  dropped: number | null;
  iconPath: string | null;
  verifiedCustomAssetId?: string | null;
}

export interface PlayerAdvancementRecord {
  id: string;
  title: string;
  description: string | null;
  category: string;
  completedAtIso: string | null;
  criteriaCompleted: number | null;
  criteriaTotal: number | null;
}

export interface VerifiedPersonalRecord {
  id: string;
  label: string;
  valueFormatted: string;
  achievedAtIso: string | null;
  category: string;
}

export interface PlayerProfileFull {
  uuid: string;
  username: string;
  previousUsernames: string[];
  skin: PlayerSkinContract;
  online: boolean;
  lastRecordedActivityIso: string | null;
  trackingStartedAtIso: string | null;
  team: (TeamSummaryRef & { role: string | null; joinedAtIso: string | null }) | null;
  corruptionId: string | null;
  ranked: RankedPositionSummary | null;
  rankHistory: Array<{
    timestampIso: string;
    fromRank: number | null;
    toRank: number;
    reason: string | null;
  }>;
  elo: {
    current: number | null;
    highest: number | null;
    lowest: number | null;
    division: DivisionDefinition | null;
    nextDivision: DivisionDefinition | null;
    divisionProgressPct: number | null;
    totalGained: number | null;
    totalLost: number | null;
    biggestGain: number | null;
    promotionsCount: number | null;
    demotionsCount: number | null;
    strongestDefeated: {
      uuid: string;
      username: string;
      eloAtMatch: number | null;
      occurredAtIso: string | null;
    } | null;
    history: EloHistoryPoint[];
  };
  combat: {
    ordinaryKills: number | null;
    ordinaryDeaths: number | null;
    ordinaryKd: number | null;
    ratedVictories: number | null;
    ratedDefeats: number | null;
    ratedWinRatePct: number | null;
    damageDealt: number | null;
    damageReceived: number | null;
    currentStreak: number | null;
    bestWinStreak: number | null;
    worstLossStreak: number | null;
    recentForm: Array<'W' | 'L' | 'D'>;
    mostUsedWeapons: Array<{
      weaponId: string;
      weaponName: string;
      uses: number;
      kills: number | null;
      damageDealt: number | null;
    }>;
    strongestDefeatedOpponents: Array<{
      uuid: string;
      username: string;
      elo: number | null;
      defeatedCount: number;
    }>;
    trends: Array<{
      periodLabel: string;
      victories: number;
      defeats: number;
      eloDelta: number | null;
    }>;
    recentEncounters: CombatEncounterSummary[];
  };
  activity: {
    activePlaytimeSeconds: number | null;
    totalPlaytimeSeconds: number | null;
    afkPlaytimeSeconds: number | null;
    longestSessionSeconds: number | null;
    dailySeconds: Array<{ dateIso: string; activeSeconds: number; afkSeconds: number }>;
    weeklySeconds: Array<{ weekLabel: string; activeSeconds: number }>;
    monthlySeconds: Array<{ monthLabel: string; activeSeconds: number }>;
    heatmap: ActivityHeatmapCell[];
    sessions: ActivitySessionRecord[];
  };
  worldStats: PlayerStatValue[];
  itemStats: PlayerItemStatRow[];
  advancements: PlayerAdvancementRecord[];
  records: VerifiedPersonalRecord[];
  rivalries: RivalryRecord[];
}

export interface TeamMemberProfileRef {
  uuid: string;
  username: string;
  role: string;
  online: boolean;
  skin: PlayerSkinContract;
  joinedAtIso: string | null;
  playerElo: number | null;
  contributionKills: number | null;
  contributionDeaths: number | null;
  contributionEloDelta: number | null;
  contributionActiveSeconds: number | null;
}

export interface TeamProfileFull {
  id: string;
  name: string;
  tag: string | null;
  archived: boolean;
  createdAtIso: string | null;
  trackingStartedAtIso: string | null;
  banner: TeamBannerSpec | null;
  leader: {
    uuid: string;
    username: string;
    skin: PlayerSkinContract;
  };
  teamElo: number | null;
  highestTeamElo: number | null;
  lowestTeamElo: number | null;
  division: DivisionDefinition | null;
  roster: TeamMemberProfileRef[];
  membershipHistory: Array<{
    uuid: string;
    username: string;
    action: 'joined' | 'left' | 'promoted' | 'demoted' | 'kicked' | 'created';
    role: string | null;
    occurredAtIso: string;
  }>;
  combat: {
    lifetimeKills: number | null;
    lifetimeDeaths: number | null;
    lifetimeKd: number | null;
    currentRosterKills: number | null;
    currentRosterDeaths: number | null;
    ratedVictories: number | null;
    ratedDefeats: number | null;
    ratedWinRatePct: number | null;
  };
  eloHistory: EloHistoryPoint[];
  recentEncounters: CombatEncounterSummary[];
  activity: {
    combinedActiveSeconds: number | null;
    dailySeconds: Array<{ dateIso: string; activeSeconds: number }>;
  };
  rivalries: RivalryRecord[];
  records: VerifiedPersonalRecord[];
}

export interface PlayerComparisonBundle {
  left: PlayerProfileFull;
  right: PlayerProfileFull;
  headToHead: {
    totalEncounters: number;
    leftVictories: number;
    rightVictories: number;
    draws: number;
    lastEncounterIso: string | null;
    recentEncounters: CombatEncounterSummary[];
  };
}

export interface TeamComparisonBundle {
  left: TeamProfileFull;
  right: TeamProfileFull;
  headToHead: {
    totalEncounters: number;
    leftVictories: number;
    rightVictories: number;
    draws: number;
    lastEncounterIso: string | null;
    recentEncounters: CombatEncounterSummary[];
  };
}

export interface HallOfFameEntry {
  categoryKey: string;
  title: string;
  metricLabel: string;
  metricValueFormatted: string;
  achievedAtIso: string | null;
  holderKind: 'player' | 'team';
  holderId: string;
  holderName: string;
  skin: PlayerSkinContract | null;
  banner: TeamBannerSpec | null;
  seasonLabel: string | null;
}

export interface GlobalSearchResults {
  query: string;
  players: Array<{
    uuid: string;
    username: string;
    matchedPreviousName: string | null;
    online: boolean;
    skin: PlayerSkinContract;
    rankedPosition: number | null;
    playerElo: number | null;
    teamName: string | null;
  }>;
  teams: Array<{
    id: string;
    name: string;
    tag: string | null;
    teamElo: number | null;
    memberCount: number;
    banner: TeamBannerSpec | null;
    archived: boolean;
  }>;
}

export interface ApiMeta {
  revision: number;
  syncedAtIso: string;
  stale: boolean;
  source: 'live-api' | 'isolated-dev-fixture' | 'unavailable';
  contractPendingVerification: boolean;
}

export interface ApiResult<T> {
  ok: boolean;
  status: 'ready' | 'stale' | 'unavailable' | 'not_found' | 'error';
  data: T | null;
  errorMessage: string | null;
  meta: ApiMeta;
}

export type RivalzWsEvent =
  | {
      type: 'hello';
      revision: number;
      serverTimeIso: string;
    }
  | {
      type: 'server_status';
      revision: number;
      payload: LiveServerTelemetry;
    }
  | {
      type: 'player_presence';
      revision: number;
      payload: { uuid: string; username: string; online: boolean; lastSeenIso: string };
    }
  | {
      type: 'ranked_update';
      revision: number;
      payload: {
        uuid: string;
        username: string;
        fromPosition: number | null;
        toPosition: number;
      };
    }
  | {
      type: 'elo_update';
      revision: number;
      payload: {
        uuid: string;
        newElo: number;
        delta: number;
        division: DivisionDefinition | null;
      };
    }
  | {
      type: 'team_elo_update';
      revision: number;
      payload: {
        teamId: string;
        newTeamElo: number;
        delta: number;
        division: DivisionDefinition | null;
      };
    }
  | {
      type: 'team_membership';
      revision: number;
      payload: { teamId: string; uuid: string; action: string };
    }
  | {
      type: 'encounter_recorded';
      revision: number;
      payload: CombatEncounterSummary;
    }
  | {
      type: 'stats_update';
      revision: number;
      payload: { uuid: string; statKeys: string[] };
    }
  | {
      type: 'revision_gap';
      revision: number;
      expectedRevision: number;
    };
