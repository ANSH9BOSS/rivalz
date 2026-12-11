/**
 * Rivalz Core Public Read-Only API & WebSocket Types.
 *
 * Strictly aligned with Rivalz Core OpenAPI 3.0.3 specification
 * (https://api.rivalzsmp.fun/openapi.json) and production payloads.
 */

export type LeaderboardCategory = 'ranked' | 'elo' | 'playtime' | 'team_elo';

export type SkinModelVariant = 'steve' | 'alex';

export type RawSkinModel = 'SLIM' | 'CLASSIC' | 'UNKNOWN';

export interface PlayerSkinContract {
  uuid: string;
  username: string;
  model: SkinModelVariant;
  rawModel: RawSkinModel;
  hasSyncedSkin: boolean;
  skinUrl: string | null;
  capeUrl: string | null;
  updatedAt: string | null;
  cachedTextureAvailable?: boolean;
  outerLayersSupported?: boolean;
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
  icon?: string | null;
}

export interface CompetitivePolicySnapshot {
  competitiveEngineEnabled: boolean;
  policyVersion: string;
  startingRating: number;
  kFactor: number;
  ratingFloor: number;
  roundingMode: string;
  permanentRatings: boolean;
  tieBreakers: string[];
  teamClassificationRules: Record<string, boolean>;
}

export interface IntegrationCapabilityItem {
  integrationId: string;
  state: 'AVAILABLE' | 'UNSUPPORTED' | string;
  pluginName: string;
  pluginVersion: string | null;
  apiVersion: string | null;
  updatedAt: string | null;
}

export interface IntegrationCapabilitiesSnapshot {
  serverId: string;
  competitiveEngineEnabled: boolean;
  integrations: IntegrationCapabilityItem[];
}

export interface CompetitiveConfigSnapshot {
  divisions: DivisionDefinition[];
  rankedSeasonName: string | null;
  rankedTotalPositions: number;
  eloTrackingStartIso: string | null;
  activityTrackingStartIso: string | null;
  contractVersion: string | null;
  policy: CompetitivePolicySnapshot | null;
}

export interface LiveServerTelemetry {
  online: boolean;
  serverStatus: 'ONLINE' | 'OFFLINE' | 'UNKNOWN' | string;
  serverId: string;
  freshness: 'FRESH' | 'STALE' | 'UNKNOWN' | string;
  ageSeconds: number | null;
  address: string;
  playersOnline: number | null;
  playersMax: number | null;
  version: string | null;
  uptimeMs: number | null;
  tps: number | null;
  tps1m: number | null;
  tps5m: number | null;
  tps15m: number | null;
  mspt: number | null;
  lastHeartbeatAt: string | null;
  lastSyncIso: string | null;
  motd: string | null;
}

export interface MinecraftStatRegistryEntry {
  key: string; // e.g., "minecraft:custom/minecraft:walk_one_cm"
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
  firstObservedAt?: string | null;
}

export interface TeamBannerLayer {
  pattern: string;
  color: string;
}

export interface TeamBannerSpec {
  baseColor: string;
  colorHex?: string | null;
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
  prefix?: string | null;
  suffix?: string | null;
  perkList?: string[];
  specialItems: Array<{
    id: string;
    name: string;
    verified: boolean;
  }>;
}

export interface RankedSlotEntry {
  position: number;
  occupied: boolean;
  holderUuid: string | null;
  holderUsername: string | null;
  assignedAtIso: string | null;
  skin: PlayerSkinContract | null;
  teamId: string | null;
  perks: {
    hearts: number | null;
    xpMultiplier: number | null;
    potionMultiplier: number | null;
    extraSlots: number | null;
    prefix: string | null;
    suffix: string | null;
    list: string[];
  };
}

export interface RankedLeaderboardBundle {
  availability: string;
  totalSlots: number;
  populatedSlots: number;
  freshnessAt: string | null;
  positions: RankedSlotEntry[];
  entries: LeaderboardPlayerEntry[];
}

export interface LeaderboardMetaEnvelope<T> {
  availability: string;
  ratingEngineActive?: boolean;
  freshnessAt: string | null;
  entries: T[];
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
  afkPlaytimeSeconds?: number | null;
  totalOnlineSeconds?: number | null;
  blocksMined: number | null;
  recentForm: Array<'W' | 'L' | 'D'>;
  corruptionId: string | null;
}

export interface LeaderboardTeamEntry {
  position: number;
  teamId: string;
  name: string;
  tag: string | null;
  colorHex?: string | null;
  banner: TeamBannerSpec | null;
  teamElo: number;
  peakRating?: number | null;
  ratedWins?: number | null;
  ratedLosses?: number | null;
  matchesPlayed?: number | null;
  division: DivisionDefinition | null;
  leader: {
    uuid: string;
    username: string;
    skin: PlayerSkinContract;
  };
  memberCount: number;
  onlineCount?: number | null;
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

export interface RegisteredPlayerSummary {
  uuid: string;
  uuidKind: string | null;
  username: string;
  firstJoinedAtIso: string | null;
  lastSeenAtIso: string | null;
  online: boolean;
  currentRank: number | null;
  currentTeamId: string | null;
  skin: PlayerSkinContract;
  rating: number | null;
  activePlaytimeSeconds: number | null;
  division?: DivisionDefinition | null;
  currentTeamName?: string | null;
}

export interface RegisteredPlayersPage {
  total: number;
  limit: number;
  offset: number;
  items: RegisteredPlayerSummary[];
}

export interface RegisteredTeamSummary {
  id: string;
  name: string;
  tag: string | null;
  colorHex?: string | null;
  status?: string | null;
  archived: boolean;
  leaderUuid?: string | null;
  leaderUsername?: string | null;
  teamElo: number | null;
  memberCount: number;
  banner: TeamBannerSpec | null;
  division?: DivisionDefinition | null;
}

export interface RegisteredTeamsPage {
  total: number;
  limit: number;
  offset: number;
  items: RegisteredTeamSummary[];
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
  state?: string | null;
  closeReason?: string | null;
}

export interface PlayerStatValue {
  statKey: string;
  category: MinecraftStatRegistryEntry['category'];
  namespace?: string;
  itemId: string;
  displayName: string;
  value: number;
  importedBaselineValue?: number | null;
  liveTrackedValue?: number | null;
  isHistoricalBaseline?: boolean;
  updatedAtIso?: string | null;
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
  completed: boolean;
  completedAtIso: string | null;
  criteriaCompleted: number | null;
  criteriaTotal: number | null;
  source?: string | null;
}

export interface VerifiedPersonalRecord {
  id: string;
  label: string;
  valueFormatted: string;
  achievedAtIso: string | null;
  category: string;
}

export interface PlayerTeamHistoryRecord {
  teamId: string;
  teamName: string;
  teamTag: string | null;
  role: string | null;
  action: 'joined' | 'left' | 'promoted' | 'demoted' | 'kicked' | 'created' | string;
  joinedAtIso: string | null;
  leftAtIso: string | null;
  reason: string | null;
}

export interface PlayerProfileFull {
  uuid: string;
  uuidKind?: string | null;
  username: string;
  previousUsernames: string[];
  skin: PlayerSkinContract;
  online: boolean;
  lastRecordedActivityIso: string | null;
  trackingStartedAtIso: string | null;
  competitiveEngineEnabled?: boolean;
  accountInitialized?: boolean;
  corruptionAvailability?: string | null;
  team: (TeamSummaryRef & { role: string | null; joinedAtIso: string | null }) | null;
  teamHistory: PlayerTeamHistoryRecord[];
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
  vanillaHighlights?: {
    blocksMinedTotal: number | null;
    itemsCraftedTotal: number | null;
    itemsUsedTotal: number | null;
    itemsBrokenTotal: number | null;
    mobsKilledTotal: number | null;
    vanillaPlayerKills: number | null;
    vanillaDeaths: number | null;
    earliestHistoricalBaselineAt: string | null;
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
  title?: string | null;
  online: boolean;
  skin: PlayerSkinContract;
  joinedAtIso: string | null;
  playerElo: number | null;
  rankedPosition?: number | null;
  contributionKills: number | null;
  contributionDeaths: number | null;
  contributionEloDelta: number | null;
  contributionActiveSeconds: number | null;
  contributionEncounters?: number | null;
  contributionVictories?: number | null;
  contributionDefeats?: number | null;
  contributionDamageDealt?: number | null;
  contributionBlocksMined?: number | null;
}

export interface TeamProfileFull {
  id: string;
  name: string;
  tag: string | null;
  colorHex?: string | null;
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
  onlineMemberCount?: number | null;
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
  recentPerformanceSummary?: {
    matchesPlayed: number | null;
    recentForm: Array<'W' | 'L' | 'D'>;
    latestDelta: number | null;
  };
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
  source?: string | null;
}

export interface HallOfFameBundle {
  entries: HallOfFameEntry[];
  emptyCategories: Array<{ key: string; title: string }>;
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
    activePlaytimeSeconds: number | null;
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
      type: 'WELCOME';
      streamId?: string;
      reconcileViaRest?: boolean;
      clientId?: string;
      defaultChannels?: string[];
      revisions?: Record<string, number>;
      timestamp?: string;
      revision?: number;
    }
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
    }
  | {
      type: 'discord_message_created';
      revision: number;
      payload: DiscordMessage;
    }
  | {
      type: 'discord_message_updated';
      revision: number;
      payload: DiscordMessage;
    }
  | {
      type: 'discord_message_deleted';
      revision: number;
      payload: { channelId: string; messageId: string };
    }
  | {
      type: 'discord_channel_updated';
      revision: number;
      payload: DiscordChannelSummary;
    }
  | {
      type: 'discord_pins_updated';
      revision: number;
      payload: { channelId: string };
    }
  | {
      type: 'event_created';
      revision: number;
      payload: RivalzEventSummary;
    }
  | {
      type: 'event_updated';
      revision: number;
      payload: RivalzEventSummary;
    };

export type RivalzEventStatus =
  | 'upcoming'
  | 'live'
  | 'completed'
  | 'cancelled'
  | 'archived';

export interface RivalzEventSummary {
  id: string;
  slug: string | null;
  title: string;
  summary: string | null;
  category: string;
  status: RivalzEventStatus;
  startsAtIso: string | null;
  endsAtIso: string | null;
  timezoneLabel: string | null;
  formatLabel: string | null;
  locationOrArena: string | null;
  prizeSummary: string | null;
  participantCount: number | null;
  maxParticipants: number | null;
  featured: boolean;
  bannerImageUrl: string | null;
  discordAnnouncementUrl: string | null;
  rulesUrl: string | null;
  updatedAtIso: string | null;
}

export interface RivalzEventDetail extends RivalzEventSummary {
  description: string | null;
  rules: string[];
  bracketsOrPhases: Array<{
    label: string;
    timeIso: string | null;
    note: string | null;
  }>;
  participants: Array<{
    id: string;
    name: string;
    kind: 'player' | 'team';
    seed: number | null;
    result: string | null;
  }>;
  resultsSummary: string | null;
}

export interface RivalzEventsPage {
  availability: string;
  total: number;
  items: RivalzEventSummary[];
  freshnessAt: string | null;
}

export interface DiscordAuthor {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  roleColorHex: string | null;
  roleLabel: string | null;
  isBot: boolean;
  isSystem: boolean;
}

export interface DiscordAttachment {
  id: string;
  filename: string;
  contentType: string | null;
  sizeBytes: number | null;
  url: string | null;
  proxyUrl: string | null;
  width: number | null;
  height: number | null;
  isImage: boolean;
  isVideo: boolean;
}

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline: boolean;
}

export interface DiscordEmbed {
  title: string | null;
  description: string | null;
  url: string | null;
  colorHex: string | null;
  timestampIso: string | null;
  authorName: string | null;
  authorIconUrl: string | null;
  thumbnailUrl: string | null;
  imageUrl: string | null;
  footerText: string | null;
  fields: DiscordEmbedField[];
}

export interface DiscordReactionCount {
  emoji: string;
  emojiUrl: string | null;
  count: number;
}

export interface DiscordMessage {
  id: string;
  channelId: string;
  guildId: string;
  author: DiscordAuthor;
  content: string;
  createdAtIso: string;
  editedAtIso: string | null;
  pinned: boolean;
  type: 'default' | 'reply' | 'announcement' | 'system' | string;
  replyToMessageId: string | null;
  replyPreview: {
    authorName: string;
    excerpt: string;
  } | null;
  attachments: DiscordAttachment[];
  embeds: DiscordEmbed[];
  reactions: DiscordReactionCount[];
  discordJumpUrl: string | null;
}

export interface DiscordChannelSummary {
  id: string;
  guildId: string;
  name: string;
  topic: string | null;
  categoryName: string | null;
  type: 'announcement' | 'text' | 'forum' | string;
  authorized: boolean;
  readOnly: boolean;
  pinnedCount: number | null;
  lastMessageAtIso: string | null;
  discordUrl: string;
  description: string | null;
  publicLinks: Array<{ label: string; url: string }>;
}

export interface DiscordMessagePage {
  channel: DiscordChannelSummary | null;
  messages: DiscordMessage[];
  hasMoreBefore: boolean;
  oldestCursor: string | null;
  newestCursor: string | null;
  syncedAtIso: string | null;
}

export interface DiscordSyncStatus {
  available: boolean;
  state: 'ACTIVE' | 'UNAVAILABLE' | 'DISABLED' | 'SYNCING' | string;
  guildId: string;
  authorizedChannelIds: string[];
  lastSyncAtIso: string | null;
  wsConnected: boolean;
}

export interface ServerHistoryPoint {
  timestampIso: string;
  online: boolean;
  playersOnline: number;
  playersMax: number | null;
  tps: number | null;
  mspt: number | null;
}

export interface GlobalActivityItem {
  id: string;
  revision: number;
  category: 'combat' | 'elo' | 'players' | 'teams' | 'server';
  eventType: string;
  title: string;
  detail: string;
  accentHex: string;
  timestampIso: string;
  actorUuid: string | null;
  actorUsername: string | null;
  targetPath: string | null;
  targetLabel: string | null;
}

