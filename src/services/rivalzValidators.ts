import type {
  CombatEncounterDetail,
  CombatEncounterSummary,
  CompetitiveConfigSnapshot,
  CompetitivePolicySnapshot,
  DiscordAttachment,
  DiscordAuthor,
  DiscordChannelSummary,
  DiscordEmbed,
  DiscordMessage,
  DiscordMessagePage,
  DiscordReactionCount,
  DiscordSyncStatus,
  DivisionDefinition,
  EloHistoryPoint,
  GlobalActivityItem,
  GlobalSearchResults,
  HallOfFameBundle,
  HallOfFameEntry,
  IntegrationCapabilitiesSnapshot,
  LeaderboardMetaEnvelope,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  LiveServerTelemetry,
  MinecraftStatRegistryEntry,
  PlayerAdvancementRecord,
  PlayerItemStatRow,
  PlayerProfileFull,
  PlayerSkinContract,
  PlayerStatValue,
  PlayerTeamHistoryRecord,
  RankedLeaderboardBundle,
  RankedSlotEntry,
  RawSkinModel,
  RegisteredPlayersPage,
  RegisteredTeamsPage,
  RivalryRecord,
  RivalzEventDetail,
  RivalzEventStatus,
  RivalzEventSummary,
  RivalzEventsPage,
  RivalzWsEvent,
  ServerHistoryPoint,
  TeamBannerSpec,
  TeamProfileFull,
  VerifiedPersonalRecord,
} from '../types/rivalzCore';
import {
  formatDisplayStatKey,
  formatPlaytimeSeconds,
  sanitizeDiscordSnowflake,
  sanitizeDisplayText,
  sanitizeIdentifier,
  sanitizeRichBodyText,
  sanitizeSafeAssetUrl,
  sanitizeSafeExternalUrl,
  sanitizeSafeMediaUrl,
  stripMinecraftFormatting,
} from '../utils/security';
import { RIVALZ_CORE_CONFIG } from './rivalzContractConfig';
import { getRankSpec } from '../data/rankedSmpRegistry';
import { OFFICIAL_RIVALZ_CONFIG } from '../config/officialConfig';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asNumOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asStrOrNull(v: unknown, maxLen = 160): string | null {
  if (typeof v !== 'string') return null;
  const s = sanitizeDisplayText(v, '', maxLen);
  return s || null;
}

function asBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function msToSeconds(ms: unknown): number | null {
  const n = asNumOrNull(ms);
  if (n === null) return null;
  return Math.max(0, Math.round(n / 1000));
}

function normalizeRawSkinModel(rawModel: unknown): RawSkinModel {
  if (rawModel === 'SLIM' || rawModel === 'alex') return 'SLIM';
  if (rawModel === 'CLASSIC' || rawModel === 'steve') return 'CLASSIC';
  return 'UNKNOWN';
}

function inferStatCategory(
  rawCat: unknown,
  rawKey: string,
): MinecraftStatRegistryEntry['category'] {
  const allowed = new Set([
    'mined',
    'broken',
    'crafted',
    'used',
    'picked_up',
    'dropped',
    'killed',
    'killed_by',
    'custom',
  ]);
  const cleanCat = String(rawCat || '')
    .replace(/^minecraft:/, '')
    .toLowerCase();
  if (allowed.has(cleanCat)) {
    return cleanCat as MinecraftStatRegistryEntry['category'];
  }
  const keyFirstPart = rawKey.split('/')[0]?.replace(/^minecraft:/, '').toLowerCase();
  if (keyFirstPart && allowed.has(keyFirstPart)) {
    return keyFirstPart as MinecraftStatRegistryEntry['category'];
  }
  return 'custom';
}

function inferStatUnit(
  rawUnit: unknown,
  statName: string,
): MinecraftStatRegistryEntry['unit'] {
  if (
    rawUnit === 'cm' ||
    rawUnit === 'ticks' ||
    rawUnit === 'damage' ||
    rawUnit === 'raw' ||
    rawUnit === 'count'
  ) {
    return rawUnit;
  }
  const n = statName.toLowerCase();
  if (n.endsWith('_one_cm') || n.endsWith('_cm')) return 'cm';
  if (
    n === 'play_time' ||
    n === 'total_world_time' ||
    n === 'sneak_time' ||
    n.startsWith('time_since_') ||
    n.endsWith('_time') ||
    n.endsWith('_ticks')
  ) {
    return 'ticks';
  }
  if (n.startsWith('damage_')) return 'damage';
  return 'count';
}

function asValidHexColor(v: unknown): string | null {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())
    ? v.trim()
    : null;
}

export function buildSkinFromFlatFields(
  uuid: string,
  username: string,
  skinModel: unknown,
  skinTextureUrl: unknown,
  capeUrl?: unknown,
  updatedAt?: unknown,
  extra?: {
    cachedTextureAvailable?: boolean;
    outerLayersSupported?: boolean;
  },
): PlayerSkinContract {
  const rawModel = normalizeRawSkinModel(skinModel);
  const model = rawModel === 'SLIM' ? 'alex' : 'steve';
  const safeSkinUrl = sanitizeSafeAssetUrl(
    skinTextureUrl,
    RIVALZ_CORE_CONFIG.apiBaseUrl,
  );
  const safeCapeUrl = sanitizeSafeAssetUrl(capeUrl, RIVALZ_CORE_CONFIG.apiBaseUrl);
  const cachedTextureAvailable = extra?.cachedTextureAvailable;
  return {
    uuid: sanitizeIdentifier(uuid),
    username: sanitizeDisplayText(username, 'Player', 24),
    model,
    rawModel,
    hasSyncedSkin: Boolean(safeSkinUrl || cachedTextureAvailable),
    skinUrl: safeSkinUrl,
    capeUrl: safeCapeUrl,
    updatedAt: asStrOrNull(updatedAt, 64),
    cachedTextureAvailable,
    outerLayersSupported: extra?.outerLayersSupported,
  };
}

export function validateSkinContract(
  raw: unknown,
  fallbackUuid = '',
  fallbackUsername = 'Player',
): PlayerSkinContract {
  const r = isRecord(raw) ? raw : {};
  const uuid = sanitizeIdentifier(r.uuid) || sanitizeIdentifier(fallbackUuid);
  const username = sanitizeDisplayText(r.username, fallbackUsername, 24);
  const cachedTextureAvailable =
    typeof r.cachedTextureAvailable === 'boolean'
      ? r.cachedTextureAvailable
      : undefined;
  const outerLayersSupported =
    typeof r.outerLayersSupported === 'boolean'
      ? r.outerLayersSupported
      : undefined;
  return buildSkinFromFlatFields(
    uuid,
    username,
    r.skinModel ?? r.model,
    r.textureUrl ?? r.skinUrl ?? r.skinTextureUrl,
    r.capeUrl,
    r.resolvedAt ?? r.updatedAt,
    { cachedTextureAvailable, outerLayersSupported },
  );
}

export function validateDivision(raw: unknown): DivisionDefinition | null {
  if (typeof raw === 'string') {
    const code = sanitizeDisplayText(raw, '', 40).toUpperCase();
    if (!code) return null;
    const isUnranked = code === 'UNRANKED';
    const pretty = code
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(' ');
    return {
      id: sanitizeIdentifier(code),
      name: pretty || 'Unranked',
      shortName: (pretty || 'UNR').slice(0, 8),
      minElo: 0,
      maxElo: null,
      colorHex: isUnranked ? '#8E8899' : '#A4A0AC',
      accentHex: isUnranked ? '#6E687A' : '#8429E8',
      tierOrder: isUnranked ? 0 : 1,
      icon: null,
    };
  }
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id ?? raw.currentDivision);
  const name = sanitizeDisplayText(raw.name ?? raw.currentDisplayName, '', 40);
  if (!id || !name) return null;
  const hex = asValidHexColor(raw.colorHex);
  const accent = asValidHexColor(raw.accentHex);
  return {
    id,
    name,
    shortName: sanitizeDisplayText(raw.shortName, name.slice(0, 8), 12),
    minElo: asNumOrNull(raw.minRating ?? raw.minElo) ?? 0,
    maxElo: asNumOrNull(raw.maxRating ?? raw.maxElo),
    colorHex: hex ?? '#A4A0AC',
    accentHex: accent ?? hex ?? '#8429E8',
    tierOrder: asNumOrNull(raw.order ?? raw.tierOrder) ?? 0,
    icon: asStrOrNull(raw.icon, 40),
  };
}

export function validateBanner(
  raw: unknown,
  fallbackColorHex?: string | null,
): TeamBannerSpec | null {
  if (!isRecord(raw)) {
    const hex = asValidHexColor(fallbackColorHex);
    return hex ? { baseColor: '', colorHex: hex, layers: [] } : null;
  }
  const colorHex = asValidHexColor(fallbackColorHex ?? raw.colorHex);
  const rawBaseStr =
    typeof raw.baseColor === 'string' ? raw.baseColor.trim() : '';
  const baseColor = rawBaseStr
    ? sanitizeDisplayText(rawBaseStr, 'black', 24)
    : colorHex
      ? ''
      : 'black';
  const layersRaw = Array.isArray(raw.layers)
    ? raw.layers
    : Array.isArray(raw.patterns)
      ? raw.patterns
      : [];
  const layers = layersRaw
    .filter(isRecord)
    .slice(0, 12)
    .map((l) => ({
      pattern: sanitizeDisplayText(l.pattern, 'stripe_center', 32),
      color: sanitizeDisplayText(l.color, 'purple', 24),
    }));
  return { baseColor, colorHex, layers };
}

export function validateServerTelemetry(raw: unknown): LiveServerTelemetry | null {
  if (!isRecord(raw)) return null;
  const tpsObj = isRecord(raw.tps) ? raw.tps : null;
  const tps1m = tpsObj ? asNumOrNull(tpsObj.tps1m) : asNumOrNull(raw.tps);
  const tps5m = tpsObj ? asNumOrNull(tpsObj.tps5m) : null;
  const tps15m = tpsObj ? asNumOrNull(tpsObj.tps15m) : null;
  const online = asBool(raw.online, false);
  return {
    online,
    serverStatus: sanitizeDisplayText(
      raw.status,
      online ? 'ONLINE' : 'OFFLINE',
      24,
    ).toUpperCase(),
    serverId: sanitizeDisplayText(raw.serverId, 'rivalz-main', 40),
    freshness: sanitizeDisplayText(raw.freshness, 'UNKNOWN', 24).toUpperCase(),
    ageSeconds: asNumOrNull(raw.ageSeconds),
    address: sanitizeDisplayText(raw.address, 'play.rivalzsmp.fun', 64),
    playersOnline: asNumOrNull(raw.currentPlayers ?? raw.playersOnline),
    playersMax: asNumOrNull(raw.maxPlayers ?? raw.playersMax),
    version: asStrOrNull(raw.minecraftVersion ?? raw.version, 32),
    uptimeMs: asNumOrNull(raw.uptimeMs),
    tps: tps1m,
    tps1m,
    tps5m,
    tps15m,
    mspt: asNumOrNull(raw.mspt),
    lastHeartbeatAt: asStrOrNull(raw.lastHeartbeatAt, 64),
    lastSyncIso: asStrOrNull(raw.lastSuccessfulSyncAt ?? raw.lastSyncIso, 64),
    motd: asStrOrNull(raw.motd, 160),
  };
}

export function validateIntegrationCapabilities(
  raw: unknown,
): IntegrationCapabilitiesSnapshot | null {
  if (!isRecord(raw)) return null;
  const listRaw = Array.isArray(raw.integrations) ? raw.integrations : [];
  const integrations = listRaw.filter(isRecord).map((item) => ({
    integrationId: sanitizeDisplayText(
      item.integrationId ?? item.id,
      'unknown',
      48,
    ),
    state: sanitizeDisplayText(item.state, 'UNKNOWN', 24).toUpperCase(),
    pluginName: sanitizeDisplayText(item.pluginName, 'Plugin', 48),
    pluginVersion: asStrOrNull(item.pluginVersion, 24),
    apiVersion: asStrOrNull(item.apiVersion, 32),
    updatedAt: asStrOrNull(item.updatedAt ?? item.observedAt, 64),
  }));
  return {
    serverId: sanitizeDisplayText(raw.serverId, 'rivalz-main', 40),
    competitiveEngineEnabled: asBool(
      raw.competitiveEngineEnabled ?? raw.ratingEngineActive,
      false,
    ),
    integrations,
  };
}

export function validateCompetitivePolicy(
  raw: unknown,
): CompetitivePolicySnapshot | null {
  if (!isRecord(raw)) return null;
  const rulesRaw = isRecord(raw.teamClassificationRules)
    ? raw.teamClassificationRules
    : {};
  const rules: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rulesRaw)) {
    if (typeof v === 'boolean') rules[sanitizeDisplayText(k, k, 48)] = v;
  }
  return {
    competitiveEngineEnabled: asBool(raw.competitiveEngineEnabled, false),
    policyVersion: sanitizeDisplayText(raw.policyVersion, 'v1.0.0', 32),
    startingRating: asNumOrNull(raw.startingRating) ?? 1000,
    kFactor: asNumOrNull(raw.kFactor) ?? 32,
    ratingFloor: asNumOrNull(raw.ratingFloor) ?? 0,
    roundingMode: sanitizeDisplayText(raw.roundingMode, 'HALF_UP', 24),
    permanentRatings: asBool(raw.permanentRatings, true),
    tieBreakers: Array.isArray(raw.tieBreakers)
      ? raw.tieBreakers
          .map((t) => sanitizeDisplayText(t, '', 48))
          .filter(Boolean)
      : [],
    teamClassificationRules: rules,
  };
}

export function validateCompetitiveConfig(
  rawDivisions: unknown,
  rawPolicy?: unknown,
): CompetitiveConfigSnapshot | null {
  const divListRaw = Array.isArray(rawDivisions)
    ? rawDivisions
    : isRecord(rawDivisions) && Array.isArray(rawDivisions.divisions)
      ? rawDivisions.divisions
      : null;
  if (!divListRaw) return null;

  const divisions = divListRaw
    .map(validateDivision)
    .filter((d): d is DivisionDefinition => d !== null)
    .sort((a, b) => a.tierOrder - b.tierOrder);

  const policy = rawPolicy ? validateCompetitivePolicy(rawPolicy) : null;
  const policyVersion =
    policy?.policyVersion ??
    (isRecord(rawDivisions) ? asStrOrNull(rawDivisions.policyVersion, 32) : null);

  return {
    divisions,
    rankedSeasonName: 'Ranked SMP Season I',
    rankedTotalPositions: 30,
    eloTrackingStartIso: null,
    activityTrackingStartIso: null,
    contractVersion: policyVersion,
    policy,
  };
}

export function validateStatisticsRegistry(
  raw: unknown,
): MinecraftStatRegistryEntry[] | null {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.statistics)
      ? raw.statistics
      : null;
  if (!list) return null;
  return list
    .filter(isRecord)
    .map((entry) => {
      const statKey = sanitizeDisplayText(entry.statKey ?? entry.key, '', 120);
      const itemName = sanitizeDisplayText(
        entry.name ?? entry.itemId ?? statKey.split('/').pop() ?? '',
        '',
        64,
      ).replace(/^minecraft:/, '');
      const category = inferStatCategory(entry.category, statKey);
      return {
        key: statKey,
        category,
        namespace: sanitizeDisplayText(entry.namespace, 'minecraft', 32),
        itemId: itemName,
        displayName:
          asStrOrNull(entry.displayName, 64) ??
          formatDisplayStatKey(itemName || statKey),
        unit: inferStatUnit(entry.unit, itemName || statKey),
        iconPath: sanitizeSafeAssetUrl(entry.iconPath, RIVALZ_CORE_CONFIG.apiBaseUrl),
        verifiedCustomAssetId: asStrOrNull(entry.verifiedCustomAssetId, 64),
        firstObservedAt: asStrOrNull(entry.firstObservedAt, 64),
      };
    })
    .filter((e) => e.key.length > 0);
}

export function validateRankedLeaderboardBundle(
  raw: unknown,
): RankedLeaderboardBundle | null {
  if (!isRecord(raw) || !Array.isArray(raw.positions)) return null;

  const positions: RankedSlotEntry[] = raw.positions
    .filter(isRecord)
    .map((slot, idx) => {
      const position = asNumOrNull(slot.position) ?? idx + 1;
      const occupied = asBool(slot.occupied, false);
      const holderUuid = asStrOrNull(slot.holderUuid, 64);
      const holderUsername = asStrOrNull(slot.holderUsername, 24);
      const perksRaw = isRecord(slot.perks) ? slot.perks : {};
      const listRaw = Array.isArray(perksRaw.list) ? perksRaw.list : [];
      return {
        position,
        occupied,
        holderUuid,
        holderUsername,
        assignedAtIso: asStrOrNull(slot.assignedAt, 64),
        skin:
          holderUuid && holderUsername
            ? buildSkinFromFlatFields(
                holderUuid,
                holderUsername,
                slot.skinModel,
                slot.skinTextureUrl,
              )
            : null,
        teamId: asStrOrNull(slot.teamId, 64),
        perks: {
          hearts: asNumOrNull(perksRaw.hearts),
          xpMultiplier: asNumOrNull(perksRaw.xpMultiplier),
          potionMultiplier: asNumOrNull(perksRaw.potionMultiplier),
          extraSlots: asNumOrNull(perksRaw.extraSlots),
          prefix: stripMinecraftFormatting(perksRaw.prefix, 32) || null,
          suffix: stripMinecraftFormatting(perksRaw.suffix, 32) || null,
          list: listRaw
            .map((p) => sanitizeDisplayText(p, '', 64))
            .filter(Boolean),
        },
      };
    })
    .sort((a, b) => a.position - b.position);

  const entries: LeaderboardPlayerEntry[] = positions
    .filter((p) => p.occupied && p.holderUuid && p.holderUsername)
    .map((p) => ({
      position: p.position,
      uuid: p.holderUuid!,
      username: p.holderUsername!,
      skin:
        p.skin ??
        buildSkinFromFlatFields(p.holderUuid!, p.holderUsername!, 'UNKNOWN', null),
      online: false,
      team: p.teamId
        ? {
            id: p.teamId,
            name: p.teamId,
            tag: null,
            banner: null,
            elo: null,
            division: null,
          }
        : null,
      rankedPosition: p.position,
      playerElo: null,
      division: null,
      kills: null,
      deaths: null,
      kdRatio: null,
      divisionProgressPct: null,
      activePlaytimeSeconds: null,
      blocksMined: null,
      recentForm: [],
      corruptionId: null,
    }));

  return {
    availability: sanitizeDisplayText(raw.availability, 'AVAILABLE', 24),
    totalSlots: asNumOrNull(raw.totalSlots) ?? positions.length,
    populatedSlots: asNumOrNull(raw.populatedSlots) ?? entries.length,
    freshnessAt: asStrOrNull(raw.freshnessAt, 64),
    positions,
    entries,
  };
}

export function validateLeaderboardPlayersEnvelope(
  raw: unknown,
  kind: 'elo' | 'playtime',
): LeaderboardMetaEnvelope<LeaderboardPlayerEntry> | null {
  const listRaw = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.entries)
      ? raw.entries
      : null;
  if (!listRaw) return null;

  const entries = listRaw
    .filter(isRecord)
    .map((row, idx): LeaderboardPlayerEntry | null => {
      const uuid = sanitizeIdentifier(row.uuid);
      const username = sanitizeDisplayText(row.username, '', 24);
      if (!uuid || !username) return null;
      const teamId = asStrOrNull(row.currentTeamId ?? row.teamId, 64);
      const wins = asNumOrNull(row.wins);
      const losses = asNumOrNull(row.losses);
      const kdRatio =
        asNumOrNull(row.kdRatio) ??
        (wins !== null && losses !== null && wins + losses > 0
          ? Number((wins / Math.max(1, losses)).toFixed(2))
          : null);
      return {
        position: asNumOrNull(row.position) ?? idx + 1,
        uuid,
        username,
        skin: isRecord(row.skin)
          ? validateSkinContract(row.skin, uuid, username)
          : buildSkinFromFlatFields(
              uuid,
              username,
              row.skinModel,
              row.skinTextureUrl,
            ),
        online: asBool(row.online, false),
        team: teamId
          ? {
              id: teamId,
              name: asStrOrNull(row.teamName, 40) ?? teamId,
              tag: null,
              banner: null,
              elo: null,
              division: null,
            }
          : null,
        rankedPosition: asNumOrNull(row.currentRank ?? row.rankedPosition),
        playerElo: asNumOrNull(row.rating ?? row.playerElo ?? row.elo),
        division: validateDivision(row.division),
        kills: asNumOrNull(row.kills ?? wins),
        deaths: asNumOrNull(row.deaths ?? losses),
        kdRatio,
        divisionProgressPct: asNumOrNull(row.divisionProgressPct),
        activePlaytimeSeconds:
          kind === 'playtime'
            ? msToSeconds(row.activeMs) ?? asNumOrNull(row.activePlaytimeSeconds)
            : msToSeconds(row.activePlaytimeMs ?? row.activeMs) ??
              asNumOrNull(row.activePlaytimeSeconds),
        afkPlaytimeSeconds: msToSeconds(row.afkMs),
        totalOnlineSeconds: msToSeconds(row.totalOnlineMs),
        blocksMined: asNumOrNull(row.blocksMined),
        recentForm: Array.isArray(row.recentForm)
          ? row.recentForm.filter(
              (f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D',
            )
          : [],
        corruptionId: asStrOrNull(row.corruptionId, 32),
      };
    })
    .filter((r): r is LeaderboardPlayerEntry => r !== null);

  return {
    availability: isRecord(raw)
      ? sanitizeDisplayText(raw.availability, 'AVAILABLE', 24)
      : 'AVAILABLE',
    ratingEngineActive: isRecord(raw) ? asBool(raw.ratingEngineActive, false) : undefined,
    freshnessAt: isRecord(raw) ? asStrOrNull(raw.freshnessAt, 64) : null,
    entries,
  };
}

export function validateLeaderboardTeamsEnvelope(
  raw: unknown,
): LeaderboardMetaEnvelope<LeaderboardTeamEntry> | null {
  const listRaw = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.entries)
      ? raw.entries
      : null;
  if (!listRaw) return null;

  const entries = listRaw
    .filter(isRecord)
    .map((row, idx): LeaderboardTeamEntry | null => {
      const teamId = sanitizeIdentifier(row.teamId || row.id);
      const name = sanitizeDisplayText(row.name, '', 40);
      if (!teamId || !name) return null;
      const colorHex = asValidHexColor(row.colorHex);
      const leaderRaw = isRecord(row.leader) ? row.leader : {};
      const membersRaw = Array.isArray(row.membersPreview) ? row.membersPreview : [];
      const parsedMembers = membersRaw.filter(isRecord).map((m) => {
        const mu = sanitizeIdentifier(m.uuid);
        const mn = sanitizeDisplayText(m.username, 'Member', 24);
        return {
          uuid: mu,
          username: mn,
          role: sanitizeDisplayText(m.role, 'Member', 24),
          online: asBool(m.online, false),
          skin: isRecord(m.skin)
            ? validateSkinContract(m.skin, mu, mn)
            : buildSkinFromFlatFields(mu, mn, m.skinModel, m.skinTextureUrl),
        };
      });
      const leaderUuid = sanitizeIdentifier(leaderRaw.uuid ?? row.leaderUuid);
      const matchedLeaderMember = parsedMembers.find(
        (m) => m.uuid && m.uuid === leaderUuid,
      );
      const leaderUsername = sanitizeDisplayText(
        leaderRaw.username ?? row.leaderUsername ?? matchedLeaderMember?.username,
        'Team Leader',
        24,
      );
      const leaderSkin = isRecord(leaderRaw.skin)
        ? validateSkinContract(leaderRaw.skin, leaderUuid, leaderUsername)
        : matchedLeaderMember
          ? matchedLeaderMember.skin
          : buildSkinFromFlatFields(
              leaderUuid,
              leaderUsername,
              row.leaderSkinModel,
              row.leaderSkinTextureUrl,
            );
      return {
        position: asNumOrNull(row.position) ?? idx + 1,
        teamId,
        name,
        tag: asStrOrNull(row.tag, 10),
        colorHex,
        banner: validateBanner(row.banner, colorHex),
        teamElo: asNumOrNull(row.rating ?? row.teamElo) ?? 1000,
        peakRating: asNumOrNull(row.peakRating),
        ratedWins: asNumOrNull(row.wins ?? row.ratedWins),
        ratedLosses: asNumOrNull(row.losses ?? row.ratedLosses),
        matchesPlayed: asNumOrNull(row.matchesPlayed),
        division: validateDivision(row.division),
        leader: {
          uuid: leaderUuid,
          username: leaderUsername,
          skin: leaderSkin,
        },
        memberCount: asNumOrNull(row.memberCount) ?? parsedMembers.length,
        onlineCount: asNumOrNull(row.onlineCount),
        membersPreview: parsedMembers,
        kills: asNumOrNull(row.kills),
        deaths: asNumOrNull(row.deaths),
        kdRatio: asNumOrNull(row.kdRatio),
      };
    })
    .filter((t): t is LeaderboardTeamEntry => t !== null);

  return {
    availability: isRecord(raw)
      ? sanitizeDisplayText(raw.availability, 'EMPTY', 24)
      : 'AVAILABLE',
    ratingEngineActive: isRecord(raw) ? asBool(raw.ratingEngineActive, false) : false,
    freshnessAt: isRecord(raw) ? asStrOrNull(raw.freshnessAt, 64) : null,
    entries,
  };
}

export function validateRegisteredPlayersPage(
  raw: unknown,
): RegisteredPlayersPage | null {
  const envelope = isRecord(raw) && isRecord(raw.data) ? raw.data : raw;
  const rawItems = Array.isArray(envelope)
    ? envelope
    : isRecord(envelope)
      ? Array.isArray(envelope.items)
        ? envelope.items
        : Array.isArray(envelope.players)
          ? envelope.players
          : Array.isArray(envelope.entries)
            ? envelope.entries
            : null
      : null;
  if (!rawItems) return null;

  const items = rawItems
    .filter(isRecord)
    .map((p) => {
      const uuid = sanitizeIdentifier(p.uuid ?? p.playerUuid);
      const username = sanitizeDisplayText(p.username, '', 24);
      if (!uuid || !username) return null;
      return {
        uuid,
        uuidKind: asStrOrNull(p.uuidKind, 24),
        username,
        firstJoinedAtIso: asStrOrNull(p.firstJoinedAt ?? p.firstJoinedAtIso, 64),
        lastSeenAtIso: asStrOrNull(p.lastSeenAt ?? p.lastSeenAtIso, 64),
        online: asBool(p.online, false),
        currentRank: asNumOrNull(p.currentRank),
        currentTeamId: asStrOrNull(p.currentTeamId, 64),
        skin: buildSkinFromFlatFields(
          uuid,
          username,
          p.skinModel,
          p.skinTextureUrl,
        ),
        rating: asNumOrNull(p.rating ?? p.elo),
        activePlaytimeSeconds:
          msToSeconds(p.activePlaytimeMs) ?? asNumOrNull(p.activePlaytimeSeconds),
        division: validateDivision(p.division),
        currentTeamName: asStrOrNull(p.currentTeamName ?? p.teamName, 40),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    total: isRecord(envelope) ? (asNumOrNull(envelope.total) ?? items.length) : items.length,
    limit: isRecord(envelope) ? (asNumOrNull(envelope.limit) ?? 50) : 50,
    offset: isRecord(envelope) ? (asNumOrNull(envelope.offset) ?? 0) : 0,
    items,
  };
}

export function validateRegisteredTeamsPage(
  raw: unknown,
): RegisteredTeamsPage | null {
  const envelope = isRecord(raw) && isRecord(raw.data) ? raw.data : raw;
  const rawItems = Array.isArray(envelope)
    ? envelope
    : isRecord(envelope)
      ? Array.isArray(envelope.items)
        ? envelope.items
        : Array.isArray(envelope.teams)
          ? envelope.teams
          : Array.isArray(envelope.entries)
            ? envelope.entries
            : null
      : null;
  if (!rawItems) return null;

  const items = rawItems
    .filter(isRecord)
    .map((t) => {
      const id = sanitizeIdentifier(t.id ?? t.teamId);
      const name = sanitizeDisplayText(t.name ?? t.teamName, '', 40);
      if (!id || !name) return null;
      const colorHex = asValidHexColor(t.colorHex);
      const status = asStrOrNull(t.status, 24);
      const archived =
        asBool(t.archived, false) ||
        status === 'DISBANDED' ||
        Boolean(t.disbandedAt);
      return {
        id,
        name,
        tag: asStrOrNull(t.tag, 10),
        colorHex,
        status,
        archived,
        leaderUuid: asStrOrNull(t.leaderUuid, 64),
        leaderUsername: asStrOrNull(t.leaderUsername, 24),
        teamElo: asNumOrNull(t.rating ?? t.teamElo),
        memberCount: asNumOrNull(t.memberCount) ?? 0,
        banner: validateBanner(t.banner, colorHex),
        division: validateDivision(t.division),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    total: isRecord(envelope) ? (asNumOrNull(envelope.total) ?? items.length) : items.length,
    limit: isRecord(envelope) ? (asNumOrNull(envelope.limit) ?? 50) : 50,
    offset: isRecord(envelope) ? (asNumOrNull(envelope.offset) ?? 0) : 0,
    items,
  };
}

export function validateEncounterSummary(raw: unknown): CombatEncounterSummary | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id ?? raw.encounterId);
  if (!id) return null;
  const oppUuid = asStrOrNull(raw.opponentUuid, 64);
  const oppName = asStrOrNull(raw.opponentUsername, 24);
  return {
    id,
    occurredAtIso: sanitizeDisplayText(
      raw.occurredAt ?? raw.occurredAtIso,
      '',
      64,
    ),
    durationSeconds:
      asNumOrNull(raw.durationSeconds) ?? msToSeconds(raw.durationMs),
    rated: asBool(raw.rated, false),
    arenaOrWorld: asStrOrNull(raw.arenaOrWorld ?? raw.world, 48),
    outcome:
      raw.outcome === 'victory' || raw.outcome === 'VICTORY'
        ? 'victory'
        : raw.outcome === 'defeat' || raw.outcome === 'DEFEAT'
          ? 'defeat'
          : 'draw',
    opponentUuid: oppUuid,
    opponentUsername: oppName,
    opponentSkin: oppName
      ? validateSkinContract(raw.opponentSkin, oppUuid || '', oppName)
      : null,
    finalWeaponId: asStrOrNull(raw.finalWeaponId, 64),
    finalWeaponName: asStrOrNull(raw.finalWeaponName, 48),
    damageDealt: asNumOrNull(raw.damageDealt),
    damageReceived: asNumOrNull(raw.damageReceived),
    healingDone: asNumOrNull(raw.healingDone),
    assists: asNumOrNull(raw.assists),
    playerEloDelta: asNumOrNull(raw.playerEloDelta),
    teamEloDelta: asNumOrNull(raw.teamEloDelta),
    deathCause: asStrOrNull(raw.deathCause, 96),
    participantCount: asNumOrNull(raw.participantCount) ?? 2,
  };
}

export function validateEncounterDetail(
  raw: unknown,
): CombatEncounterDetail | null {
  const base = validateEncounterSummary(raw);
  if (!base || !isRecord(raw)) return null;
  const partsRaw = Array.isArray(raw.participants) ? raw.participants : [];
  const participants = partsRaw.filter(isRecord).map((p) => {
    const u = sanitizeIdentifier(p.uuid);
    const n = sanitizeDisplayText(p.username, 'Player', 24);
    return {
      uuid: u,
      username: n,
      skin: validateSkinContract(p.skin, u, n),
      teamId: asStrOrNull(p.teamId, 64),
      teamName: asStrOrNull(p.teamName, 40),
      outcome:
        p.outcome === 'victory' ||
        p.outcome === 'defeat' ||
        p.outcome === 'assist'
          ? (p.outcome as 'victory' | 'defeat' | 'assist')
          : ('draw' as const),
      damageDealt: asNumOrNull(p.damageDealt),
      damageReceived: asNumOrNull(p.damageReceived),
      healingDone: asNumOrNull(p.healingDone),
      weaponId: asStrOrNull(p.weaponId, 64),
      weaponName: asStrOrNull(p.weaponName, 48),
      eloDelta: asNumOrNull(p.eloDelta),
    };
  });
  const notes = Array.isArray(raw.notes)
    ? raw.notes.map((n) => sanitizeDisplayText(n, '', 160)).filter(Boolean)
    : [];
  return { ...base, participants, notes };
}

function parseEloHistoryArray(raw: unknown): EloHistoryPoint[] {
  const arr = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.history)
      ? raw.history
      : [];
  return arr
    .filter(isRecord)
    .map((h) => ({
      timestampIso: sanitizeDisplayText(
        h.occurredAt ?? h.timestampIso ?? h.createdAt,
        '',
        64,
      ),
      elo: asNumOrNull(h.newElo ?? h.elo ?? h.rating) ?? 0,
      delta: asNumOrNull(h.delta),
      encounterId: asStrOrNull(h.encounterId, 64),
      eventType:
        h.eventType === 'promotion' ||
        h.eventType === 'demotion' ||
        h.eventType === 'adjustment'
          ? (h.eventType as 'promotion' | 'demotion' | 'adjustment')
          : ('match' as const),
      note: asStrOrNull(h.note ?? h.reason, 96),
    }))
    .filter((h) => h.timestampIso.length > 0);
}

function parseRivalriesArray(
  raw: unknown,
  defaultKind: 'player' | 'team',
): RivalryRecord[] {
  const arr = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.rivalries)
      ? raw.rivalries
      : [];
  return arr.filter(isRecord).map((riv) => {
    const oppId = sanitizeIdentifier(riv.opponentId ?? riv.opponentUuid ?? riv.teamId);
    const oppName = sanitizeDisplayText(
      riv.opponentName ?? riv.opponentUsername,
      'Opponent',
      40,
    );
    const oppKind = riv.opponentKind === 'team' ? 'team' : defaultKind;
    return {
      opponentId: oppId,
      opponentName: oppName,
      opponentKind: oppKind,
      opponentSkin:
        oppKind === 'team'
          ? null
          : buildSkinFromFlatFields(
              oppId,
              oppName,
              riv.opponentSkinModel,
              riv.opponentSkinTextureUrl,
            ),
      opponentBanner: oppKind === 'team' ? validateBanner(riv.opponentBanner) : null,
      totalEncounters: asNumOrNull(riv.totalEncounters ?? riv.encounters) ?? 0,
      victories: asNumOrNull(riv.victories ?? riv.wins) ?? 0,
      defeats: asNumOrNull(riv.defeats ?? riv.losses) ?? 0,
      ratingGained: asNumOrNull(riv.ratingGained),
      ratingLost: asNumOrNull(riv.ratingLost),
      recentForm: Array.isArray(riv.recentForm)
        ? riv.recentForm.filter(
            (f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D',
          )
        : [],
      lastEncounterIso: asStrOrNull(riv.lastEncounterAt ?? riv.lastEncounterIso, 64),
      damageDealt: asNumOrNull(riv.damageDealt),
      damageReceived: asNumOrNull(riv.damageReceived),
    };
  });
}

function buildItemStatsFromWorldStats(
  worldStats: PlayerStatValue[],
): PlayerItemStatRow[] {
  const map = new Map<string, PlayerItemStatRow>();
  for (const ws of worldStats) {
    if (
      ws.category !== 'crafted' &&
      ws.category !== 'used' &&
      ws.category !== 'broken' &&
      ws.category !== 'picked_up' &&
      ws.category !== 'dropped'
    ) {
      continue;
    }
    const existing = map.get(ws.itemId) ?? {
      itemId: ws.itemId,
      displayName: ws.displayName,
      category: ws.category,
      crafted: null,
      used: null,
      broken: null,
      pickedUp: null,
      dropped: null,
      iconPath: ws.iconPath,
      verifiedCustomAssetId: ws.verifiedCustomAssetId ?? null,
    };
    if (ws.category === 'crafted') existing.crafted = ws.value;
    if (ws.category === 'used') existing.used = ws.value;
    if (ws.category === 'broken') existing.broken = ws.value;
    if (ws.category === 'picked_up') existing.pickedUp = ws.value;
    if (ws.category === 'dropped') existing.dropped = ws.value;
    map.set(ws.itemId, existing);
  }
  return Array.from(map.values());
}

export function assemblePlayerProfileFromEndpoints(parts: {
  core: unknown;
  statistics?: unknown;
  combat?: unknown;
  playtime?: unknown;
  advancements?: unknown;
  rankHistory?: unknown;
  eloHistory?: unknown;
  teamHistory?: unknown;
  records?: unknown;
  analytics?: unknown;
  competitive?: unknown;
  rivalries?: unknown;
  competitiveEngineEnabled?: boolean;
}): PlayerProfileFull | null {
  if (!isRecord(parts.core)) return null;
  const raw = parts.core;

  // Support both flat live profile envelope and dev-fixture canonical shape
  if ('worldStats' in raw && 'activity' in raw && isRecord(raw.activity)) {
    // Dev fixture canonical fallback
    return validatePlayerProfileCanonical(raw);
  }

  const uuid = sanitizeIdentifier(raw.uuid);
  const username = sanitizeDisplayText(raw.username, '', 24);
  if (!uuid || !username) return null;

  const skin = validateSkinContract(raw.skin, uuid, username);
  const rankedRaw = isRecord(raw.rankedSmp) ? raw.rankedSmp : null;
  const teamRaw = isRecord(raw.team) ? raw.team : null;
  const eloSummary = isRecord(raw.elo) ? raw.elo : {};
  const playtimeSummary = isRecord(raw.playtime) ? raw.playtime : {};
  const corruptionRaw = isRecord(raw.corruptionSmp) ? raw.corruptionSmp : null;

  const compRaw = isRecord(parts.competitive) ? parts.competitive : {};
  const analyticsRaw = isRecord(parts.analytics) ? parts.analytics : {};
  const combatAnalytics = isRecord(analyticsRaw.combatAnalytics)
    ? analyticsRaw.combatAnalytics
    : {};
  const vanillaRaw = isRecord(analyticsRaw.vanillaHighlights)
    ? analyticsRaw.vanillaHighlights
    : {};
  const playtimeAnalytics = isRecord(analyticsRaw.playtimeSummary)
    ? analyticsRaw.playtimeSummary
    : {};

  const ptRaw = isRecord(parts.playtime) ? parts.playtime : {};
  const ptTotals = isRecord(ptRaw.totals) ? ptRaw.totals : {};
  const ptBuckets = Array.isArray(ptRaw.buckets) ? ptRaw.buckets : [];
  const ptSessions = Array.isArray(ptRaw.recentSessions)
    ? ptRaw.recentSessions
    : [];

  const dailySeconds = ptBuckets
    .filter((b) => isRecord(b) && b.bucketType === 'DAILY')
    .map((b) => ({
      dateIso: sanitizeDisplayText(b.bucketStart, '', 32).slice(0, 10),
      activeSeconds: msToSeconds(b.activeMs) ?? 0,
      afkSeconds: msToSeconds(b.afkMs) ?? 0,
    }))
    .filter((d) => d.dateIso.length > 0);

  const weeklySeconds = ptBuckets
    .filter((b) => isRecord(b) && b.bucketType === 'WEEKLY')
    .map((b) => ({
      weekLabel: sanitizeDisplayText(b.bucketStart, '', 32).slice(0, 10),
      activeSeconds: msToSeconds(b.activeMs) ?? 0,
    }));

  const monthlySeconds = ptBuckets
    .filter((b) => isRecord(b) && b.bucketType === 'MONTHLY')
    .map((b) => ({
      monthLabel: sanitizeDisplayText(b.bucketStart, '', 32).slice(0, 7),
      activeSeconds: msToSeconds(b.activeMs) ?? 0,
    }));

  const heatmap = dailySeconds.map((d) => ({
    dateIso: d.dateIso,
    activeSeconds: d.activeSeconds,
    sessionsCount: 1,
  }));

  const sessions = ptSessions.filter(isRecord).map((s) => ({
    id: sanitizeIdentifier(s.sessionId ?? s.id),
    startedAtIso: sanitizeDisplayText(s.startedAt, '', 64),
    endedAtIso: asStrOrNull(s.endedAt, 64),
    activeSeconds: msToSeconds(s.activeMs) ?? 0,
    afkSeconds: msToSeconds(s.afkMs) ?? 0,
    state: asStrOrNull(s.state, 24),
    closeReason: asStrOrNull(s.closeReason, 48),
  }));

  const statsList =
    isRecord(parts.statistics) && Array.isArray(parts.statistics.statistics)
      ? parts.statistics.statistics
      : [];

  const worldStats: PlayerStatValue[] = statsList
    .filter(isRecord)
    .map((ws) => {
      const statKey = sanitizeDisplayText(ws.statKey, '', 120);
      const rawTail = statKey.split('/').pop() || statKey;
      const itemId = rawTail.replace(/^minecraft:/, '');
      const category = inferStatCategory(ws.category, statKey);
      return {
        statKey,
        category,
        itemId,
        displayName: formatDisplayStatKey(itemId || statKey),
        value: asNumOrNull(ws.currentValue ?? ws.value) ?? 0,
        importedBaselineValue: asNumOrNull(ws.importedBaselineValue),
        liveTrackedValue: asNumOrNull(ws.liveTrackedValue),
        isHistoricalBaseline: asBool(ws.isHistoricalBaseline, false),
        updatedAtIso: asStrOrNull(ws.updatedAt, 64),
        unit: inferStatUnit(ws.unit, itemId),
        iconPath: null,
        verifiedCustomAssetId: null,
      };
    })
    .filter((ws) => ws.statKey.length > 0);

  const itemStats = buildItemStatsFromWorldStats(worldStats);

  const advList =
    isRecord(parts.advancements) && Array.isArray(parts.advancements.advancements)
      ? parts.advancements.advancements
      : [];
  const advancements: PlayerAdvancementRecord[] = advList
    .filter(isRecord)
    .map((adv) => {
      const key = sanitizeDisplayText(adv.advancementKey ?? adv.id, '', 120);
      const segments = key.replace(/^minecraft:/, '').split('/');
      const cat = segments[0] || 'general';
      const critObj = isRecord(adv.criteria) ? adv.criteria : {};
      const critCount = Object.keys(critObj).length;
      const completed = asBool(adv.completed, false);
      return {
        id: key,
        title: formatDisplayStatKey(segments[segments.length - 1] || key),
        description: null,
        category: cat,
        completed,
        completedAtIso: asStrOrNull(adv.completedAt, 64),
        criteriaCompleted: critCount > 0 ? critCount : completed ? 1 : 0,
        criteriaTotal: completed ? Math.max(1, critCount) : null,
        source: asStrOrNull(adv.source, 32),
      };
    })
    .filter((a) => a.id.length > 0);

  const recObj =
    isRecord(parts.records) && isRecord(parts.records.records)
      ? parts.records.records
      : {};
  const records: VerifiedPersonalRecord[] = [];
  if (asNumOrNull(recObj.totalActivePlaytimeMs) !== null) {
    records.push({
      id: 'active_playtime',
      label: 'Total Active Playtime',
      valueFormatted: formatPlaytimeSeconds(
        msToSeconds(recObj.totalActivePlaytimeMs),
      ),
      achievedAtIso: asStrOrNull(raw.lastSeenAt, 64),
      category: 'activity',
    });
  }
  if (asNumOrNull(recObj.peakElo) !== null) {
    records.push({
      id: 'peak_elo',
      label: 'Peak Player ELO',
      valueFormatted: String(recObj.peakElo),
      achievedAtIso: null,
      category: 'competitive',
    });
  }
  if (asNumOrNull(recObj.highestRank) !== null) {
    records.push({
      id: 'highest_rank',
      label: 'Highest Ranked SMP Position',
      valueFormatted: `#${recObj.highestRank}`,
      achievedAtIso: asStrOrNull(recObj.highestRankAt, 64),
      category: 'ranked',
    });
  }

  const combatEncRaw =
    isRecord(parts.combat) && Array.isArray(parts.combat.encounters)
      ? parts.combat.encounters
      : [];
  const recentEncounters = combatEncRaw
    .map(validateEncounterSummary)
    .filter((e): e is CombatEncounterSummary => e !== null);

  const rankHistArr =
    isRecord(parts.rankHistory) && Array.isArray(parts.rankHistory.history)
      ? parts.rankHistory.history
      : [];
  const rankHistory = rankHistArr.filter(isRecord).map((rh) => ({
    timestampIso: sanitizeDisplayText(rh.occurredAt ?? rh.timestampIso, '', 64),
    fromRank: asNumOrNull(rh.fromRank),
    toRank: asNumOrNull(rh.toRank) ?? 0,
    reason: asStrOrNull(rh.reason, 96),
  }));

  const teamHistoryRaw = Array.isArray(parts.teamHistory)
    ? parts.teamHistory
    : isRecord(parts.teamHistory) && Array.isArray(parts.teamHistory.history)
      ? parts.teamHistory.history
      : isRecord(parts.teamHistory) && Array.isArray(parts.teamHistory.entries)
        ? parts.teamHistory.entries
        : isRecord(parts.teamHistory) && Array.isArray(parts.teamHistory.items)
          ? parts.teamHistory.items
          : [];
  const teamHistory: PlayerTeamHistoryRecord[] = teamHistoryRaw
    .filter(isRecord)
    .map((th) => {
      const tid = sanitizeIdentifier(th.teamId ?? th.id);
      const tname = sanitizeDisplayText(th.teamName ?? th.name, tid || 'Team', 40);
      return {
        teamId: tid,
        teamName: tname,
        teamTag: asStrOrNull(th.teamTag ?? th.tag, 10),
        role: asStrOrNull(th.role, 24),
        action: sanitizeDisplayText(th.action ?? th.eventType, 'joined', 24).toLowerCase(),
        joinedAtIso: asStrOrNull(th.joinedAt ?? th.joinedAtIso ?? th.occurredAt, 64),
        leftAtIso: asStrOrNull(th.leftAt ?? th.leftAtIso, 64),
        reason: asStrOrNull(th.reason, 96),
      };
    })
    .filter((th) => th.teamId.length > 0 || th.teamName.length > 0);

  const compDivRaw = isRecord(compRaw.division) ? compRaw.division : null;
  const division = compDivRaw
    ? validateDivision({
        id: compDivRaw.currentDivision,
        name: compDivRaw.currentDisplayName,
        colorHex: compDivRaw.colorHex,
        icon: compDivRaw.icon,
        order: compDivRaw.order,
        minRating: 0,
      })
    : null;
  const nextDivision =
    compDivRaw && compDivRaw.nextDivision
      ? validateDivision({
          id: compDivRaw.nextDivision,
          name: compDivRaw.nextDivisionDisplayName,
          minRating: compDivRaw.nextDivisionThreshold ?? 1000,
          order: (asNumOrNull(compDivRaw.order) ?? 0) + 1,
        })
      : null;

  const accountInitialized = asBool(eloSummary.accountInitialized, false);
  const currentRank = rankedRaw ? asNumOrNull(rankedRaw.currentRank) : null;
  const backendPerks =
    rankedRaw && isRecord(rankedRaw.perks) ? rankedRaw.perks : null;
  const verifiedRankDefault =
    currentRank !== null ? getRankSpec(currentRank) : null;
  const perkHearts =
    asNumOrNull(backendPerks?.hearts) ??
    (verifiedRankDefault?.perksAvailable ? verifiedRankDefault.hearts : null);
  const perkXp =
    asNumOrNull(backendPerks?.xpMultiplier) ??
    (verifiedRankDefault?.perksAvailable ? verifiedRankDefault.xpMultiplier : null);
  const perkPotion =
    asNumOrNull(backendPerks?.potionMultiplier) ??
    (verifiedRankDefault?.perksAvailable
      ? verifiedRankDefault.potionMultiplier
      : null);
  const perkSlots =
    asNumOrNull(backendPerks?.extraSlots ?? backendPerks?.extraInventorySlots) ??
    (verifiedRankDefault?.perksAvailable
      ? verifiedRankDefault.extraInventorySlots
      : null);
  const perkList = Array.isArray(backendPerks?.list)
    ? backendPerks.list.map((p) => sanitizeDisplayText(p, '', 64)).filter(Boolean)
    : [];
  const perksAvailable =
    perkHearts !== null ||
    perkXp !== null ||
    perkPotion !== null ||
    perkSlots !== null ||
    perkList.length > 0;
  const specialItems =
    currentRank === 1
      ? [{ id: 'hierarchy_hammer', name: 'Hierarchy Hammer', verified: true }]
      : currentRank !== null && currentRank >= 1 && currentRank <= 5
        ? [{ id: 'diamond_spear', name: 'Diamond Spear Eligible', verified: true }]
        : [];

  return {
    uuid,
    uuidKind: asStrOrNull(raw.uuidKind, 24),
    username,
    previousUsernames: Array.isArray(raw.previousUsernames)
      ? raw.previousUsernames
          .map((n) => sanitizeDisplayText(n, '', 24))
          .filter(Boolean)
      : [],
    skin,
    online: asBool(raw.online, false),
    lastRecordedActivityIso: asStrOrNull(
      ptTotals.lastActivityAt ?? raw.lastSeenAt,
      64,
    ),
    trackingStartedAtIso: asStrOrNull(raw.firstJoinedAt, 64),
    competitiveEngineEnabled: parts.competitiveEngineEnabled,
    accountInitialized,
    corruptionAvailability: corruptionRaw
      ? asStrOrNull(corruptionRaw.availability, 32)
      : 'UNAVAILABLE',
    team: teamRaw
      ? {
          id: sanitizeIdentifier(teamRaw.id ?? teamRaw.teamId),
          name: sanitizeDisplayText(teamRaw.name, 'Team', 40),
          tag: asStrOrNull(teamRaw.tag, 10),
          banner: validateBanner(teamRaw.banner),
          elo: asNumOrNull(teamRaw.rating ?? teamRaw.elo),
          division: validateDivision(teamRaw.division),
          archived: asBool(teamRaw.archived, false),
          role: asStrOrNull(teamRaw.role, 24),
          joinedAtIso: asStrOrNull(teamRaw.joinedAt, 64),
        }
      : null,
    teamHistory,
    corruptionId: null,
    ranked:
      currentRank !== null
        ? {
            position: currentRank,
            previousPosition: asNumOrNull(rankedRaw?.previousRank),
            highestPosition: asNumOrNull(rankedRaw?.highestRecordedRank),
            assignedAtIso: asStrOrNull(rankedRaw?.assignedAt, 64),
            perksAvailable,
            hearts: perkHearts,
            xpMultiplier: perkXp,
            potionMultiplier: perkPotion,
            extraInventorySlots: perkSlots,
            prefix: backendPerks
              ? stripMinecraftFormatting(backendPerks.prefix, 32) || null
              : verifiedRankDefault?.prefix ?? null,
            suffix: backendPerks
              ? stripMinecraftFormatting(backendPerks.suffix, 32) || null
              : null,
            perkList,
            specialItems,
          }
        : null,
    rankHistory,
    elo: {
      current: asNumOrNull(compRaw.currentElo ?? eloSummary.rating),
      highest: asNumOrNull(compRaw.highestElo ?? eloSummary.peakRating),
      lowest: asNumOrNull(compRaw.lowestRecordedElo),
      division,
      nextDivision,
      divisionProgressPct: compDivRaw
        ? asNumOrNull(compDivRaw.progressPercent)
        : null,
      totalGained: asNumOrNull(compRaw.totalEloGained),
      totalLost: asNumOrNull(compRaw.totalEloLost),
      biggestGain: asNumOrNull(compRaw.biggestRatingGain),
      promotionsCount: null,
      demotionsCount: null,
      strongestDefeated: isRecord(compRaw.strongestDefeatedOpponent)
        ? {
            uuid: sanitizeIdentifier(compRaw.strongestDefeatedOpponent.uuid),
            username: sanitizeDisplayText(
              compRaw.strongestDefeatedOpponent.username,
              'Opponent',
              24,
            ),
            eloAtMatch: asNumOrNull(compRaw.strongestDefeatedOpponent.elo),
            occurredAtIso: asStrOrNull(
              compRaw.strongestDefeatedOpponent.occurredAt,
              64,
            ),
          }
        : null,
      history: parseEloHistoryArray(parts.eloHistory),
    },
    combat: {
      ordinaryKills: asNumOrNull(
        combatAnalytics.pvpKills ?? vanillaRaw.vanillaPlayerKills,
      ),
      ordinaryDeaths: asNumOrNull(
        combatAnalytics.pvpDeaths ?? vanillaRaw.vanillaDeaths,
      ),
      ordinaryKd: asNumOrNull(combatAnalytics.kdRatio),
      ratedVictories: asNumOrNull(
        compRaw.ratedVictories ?? combatAnalytics.ratedVictories ?? eloSummary.wins,
      ),
      ratedDefeats: asNumOrNull(
        compRaw.ratedDefeats ?? combatAnalytics.ratedDefeats ?? eloSummary.losses,
      ),
      ratedWinRatePct: asNumOrNull(combatAnalytics.combatWinRate),
      damageDealt: asNumOrNull(combatAnalytics.totalDamageDealt),
      damageReceived: asNumOrNull(combatAnalytics.totalDamageReceived),
      currentStreak: asNumOrNull(compRaw.currentWinStreak),
      bestWinStreak: asNumOrNull(compRaw.longestWinStreak),
      worstLossStreak: asNumOrNull(compRaw.currentLossStreak),
      recentForm: Array.isArray(compRaw.recentForm)
        ? compRaw.recentForm.filter(
            (f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D',
          )
        : [],
      mostUsedWeapons: Array.isArray(combatAnalytics.mostUsedWeapons)
        ? combatAnalytics.mostUsedWeapons.filter(isRecord).map((w) => ({
            weaponId: sanitizeDisplayText(w.weaponId, '', 64),
            weaponName: sanitizeDisplayText(w.weaponName, 'Weapon', 48),
            uses: asNumOrNull(w.uses) ?? 0,
            kills: asNumOrNull(w.kills),
            damageDealt: asNumOrNull(w.damageDealt),
          }))
        : [],
      strongestDefeatedOpponents: [],
      trends: [],
      recentEncounters,
    },
    vanillaHighlights:
      Object.keys(vanillaRaw).length > 0
        ? {
            blocksMinedTotal: asNumOrNull(vanillaRaw.blocksMinedTotal),
            itemsCraftedTotal: asNumOrNull(vanillaRaw.itemsCraftedTotal),
            itemsUsedTotal: asNumOrNull(vanillaRaw.itemsUsedTotal),
            itemsBrokenTotal: asNumOrNull(vanillaRaw.itemsBrokenTotal),
            mobsKilledTotal: asNumOrNull(vanillaRaw.mobsKilledTotal),
            vanillaPlayerKills: asNumOrNull(vanillaRaw.vanillaPlayerKills),
            vanillaDeaths: asNumOrNull(vanillaRaw.vanillaDeaths),
            earliestHistoricalBaselineAt: asStrOrNull(
              vanillaRaw.earliestHistoricalBaselineAt,
              64,
            ),
          }
        : undefined,
    activity: {
      activePlaytimeSeconds:
        msToSeconds(
          ptTotals.activeMs ??
            playtimeAnalytics.activeMs ??
            playtimeSummary.activeMs,
        ) ?? 0,
      totalPlaytimeSeconds:
        msToSeconds(
          ptTotals.totalOnlineMs ??
            playtimeAnalytics.totalOnlineMs ??
            playtimeSummary.totalOnlineMs,
        ) ?? 0,
      afkPlaytimeSeconds:
        msToSeconds(
          ptTotals.afkMs ?? playtimeAnalytics.afkMs ?? playtimeSummary.afkMs,
        ) ?? 0,
      longestSessionSeconds: msToSeconds(playtimeAnalytics.longestSessionMs),
      dailySeconds,
      weeklySeconds,
      monthlySeconds,
      heatmap,
      sessions,
    },
    worldStats,
    itemStats,
    advancements,
    records,
    rivalries: parseRivalriesArray(parts.rivalries, 'player'),
  };
}

function validatePlayerProfileCanonical(
  raw: Record<string, unknown>,
): PlayerProfileFull | null {
  const uuid = sanitizeIdentifier(raw.uuid);
  const username = sanitizeDisplayText(raw.username, '', 24);
  if (!uuid || !username) return null;
  const eloRaw = isRecord(raw.elo) ? raw.elo : {};
  const combatRaw = isRecord(raw.combat) ? raw.combat : {};
  const actRaw = isRecord(raw.activity) ? raw.activity : {};
  const teamRaw = isRecord(raw.team) ? raw.team : null;
  const rankedRaw = isRecord(raw.ranked) ? raw.ranked : null;

  return {
    uuid,
    username,
    previousUsernames: Array.isArray(raw.previousUsernames)
      ? raw.previousUsernames
          .map((n) => sanitizeDisplayText(n, '', 24))
          .filter(Boolean)
      : [],
    skin: validateSkinContract(raw.skin, uuid, username),
    online: asBool(raw.online, false),
    lastRecordedActivityIso: asStrOrNull(raw.lastRecordedActivityIso, 64),
    trackingStartedAtIso: asStrOrNull(raw.trackingStartedAtIso, 64),
    team: teamRaw
      ? {
          id: sanitizeIdentifier(teamRaw.id),
          name: sanitizeDisplayText(teamRaw.name, 'Team', 40),
          tag: asStrOrNull(teamRaw.tag, 10),
          banner: validateBanner(teamRaw.banner),
          elo: asNumOrNull(teamRaw.elo),
          division: validateDivision(teamRaw.division),
          archived: asBool(teamRaw.archived, false),
          role: asStrOrNull(teamRaw.role, 24),
          joinedAtIso: asStrOrNull(teamRaw.joinedAtIso, 64),
        }
      : null,
    teamHistory: Array.isArray(raw.teamHistory)
      ? raw.teamHistory.filter(isRecord).map((th) => ({
          teamId: sanitizeIdentifier(th.teamId),
          teamName: sanitizeDisplayText(th.teamName, 'Team', 40),
          teamTag: asStrOrNull(th.teamTag, 10),
          role: asStrOrNull(th.role, 24),
          action: sanitizeDisplayText(th.action, 'joined', 24),
          joinedAtIso: asStrOrNull(th.joinedAtIso, 64),
          leftAtIso: asStrOrNull(th.leftAtIso, 64),
          reason: asStrOrNull(th.reason, 96),
        }))
      : [],
    corruptionId: asStrOrNull(raw.corruptionId, 32),
    ranked: rankedRaw
      ? {
          position: asNumOrNull(rankedRaw.position) ?? 0,
          previousPosition: asNumOrNull(rankedRaw.previousPosition),
          highestPosition: asNumOrNull(rankedRaw.highestPosition),
          assignedAtIso: asStrOrNull(rankedRaw.assignedAtIso, 64),
          perksAvailable: asBool(rankedRaw.perksAvailable, false),
          hearts: asNumOrNull(rankedRaw.hearts),
          xpMultiplier: asNumOrNull(rankedRaw.xpMultiplier),
          potionMultiplier: asNumOrNull(rankedRaw.potionMultiplier),
          extraInventorySlots: asNumOrNull(rankedRaw.extraInventorySlots),
          specialItems: [],
        }
      : null,
    rankHistory: [],
    elo: {
      current: asNumOrNull(eloRaw.current),
      highest: asNumOrNull(eloRaw.highest),
      lowest: asNumOrNull(eloRaw.lowest),
      division: validateDivision(eloRaw.division),
      nextDivision: validateDivision(eloRaw.nextDivision),
      divisionProgressPct: asNumOrNull(eloRaw.divisionProgressPct),
      totalGained: asNumOrNull(eloRaw.totalGained),
      totalLost: asNumOrNull(eloRaw.totalLost),
      biggestGain: asNumOrNull(eloRaw.biggestGain),
      promotionsCount: asNumOrNull(eloRaw.promotionsCount),
      demotionsCount: asNumOrNull(eloRaw.demotionsCount),
      strongestDefeated: null,
      history: parseEloHistoryArray(eloRaw.history),
    },
    combat: {
      ordinaryKills: asNumOrNull(combatRaw.ordinaryKills),
      ordinaryDeaths: asNumOrNull(combatRaw.ordinaryDeaths),
      ordinaryKd: asNumOrNull(combatRaw.ordinaryKd),
      ratedVictories: asNumOrNull(combatRaw.ratedVictories),
      ratedDefeats: asNumOrNull(combatRaw.ratedDefeats),
      ratedWinRatePct: asNumOrNull(combatRaw.ratedWinRatePct),
      damageDealt: asNumOrNull(combatRaw.damageDealt),
      damageReceived: asNumOrNull(combatRaw.damageReceived),
      currentStreak: asNumOrNull(combatRaw.currentStreak),
      bestWinStreak: asNumOrNull(combatRaw.bestWinStreak),
      worstLossStreak: asNumOrNull(combatRaw.worstLossStreak),
      recentForm: [],
      mostUsedWeapons: [],
      strongestDefeatedOpponents: [],
      trends: [],
      recentEncounters: [],
    },
    activity: {
      activePlaytimeSeconds: asNumOrNull(actRaw.activePlaytimeSeconds),
      totalPlaytimeSeconds: asNumOrNull(actRaw.totalPlaytimeSeconds),
      afkPlaytimeSeconds: asNumOrNull(actRaw.afkPlaytimeSeconds),
      longestSessionSeconds: asNumOrNull(actRaw.longestSessionSeconds),
      dailySeconds: [],
      weeklySeconds: [],
      monthlySeconds: [],
      heatmap: [],
      sessions: [],
    },
    worldStats: [],
    itemStats: [],
    advancements: [],
    records: [],
    rivalries: [],
  };
}

export function assembleTeamProfileFromEndpoints(parts: {
  core: unknown;
  members?: unknown;
  statistics?: unknown;
  combat?: unknown;
  eloHistory?: unknown;
  membershipHistory?: unknown;
  rivalries?: unknown;
  analytics?: unknown;
  competitive?: unknown;
}): TeamProfileFull | null {
  if (!isRecord(parts.core)) return null;
  const raw = parts.core;
  const id = sanitizeIdentifier(raw.id ?? raw.teamId);
  const name = sanitizeDisplayText(raw.name, '', 40);
  if (!id || !name) return null;

  const colorHex = asValidHexColor(raw.colorHex);
  const leaderRaw = isRecord(raw.leader) ? raw.leader : {};
  const leaderUuid = sanitizeIdentifier(leaderRaw.uuid ?? raw.leaderUuid);

  const compRaw = isRecord(parts.competitive) ? parts.competitive : {};
  const analyticsRaw = isRecord(parts.analytics) ? parts.analytics : {};
  const analyticsComp = isRecord(analyticsRaw.competitive)
    ? analyticsRaw.competitive
    : {};
  const statsRaw = isRecord(parts.statistics) ? parts.statistics : {};
  const accumStats = isRecord(statsRaw.accumulatedDuringMembership)
    ? statsRaw.accumulatedDuringMembership
    : {};
  const rosterLifetime = isRecord(statsRaw.combinedCurrentRosterLifetime)
    ? statsRaw.combinedCurrentRosterLifetime
    : {};

  const combatRaw = isRecord(raw.combat)
    ? raw.combat
    : isRecord(analyticsRaw.combatAndStatsDuringMembership)
      ? analyticsRaw.combatAndStatsDuringMembership
      : isRecord(analyticsRaw.combatAnalytics)
        ? analyticsRaw.combatAnalytics
        : accumStats;
  const actRaw = isRecord(raw.activity) ? raw.activity : {};

  // Per-member contribution index from /api/v1/teams/:teamId/statistics
  const contribList = Array.isArray(statsRaw.memberContributionsDuringMembership)
    ? statsRaw.memberContributionsDuringMembership
    : [];
  const contribByUuid = new Map<string, Record<string, unknown>>();
  for (const item of contribList) {
    if (!isRecord(item)) continue;
    const pu = sanitizeIdentifier(item.playerUuid ?? item.uuid);
    if (pu) contribByUuid.set(pu, item);
  }

  const membersList = Array.isArray(raw.roster)
    ? raw.roster
    : isRecord(parts.members) && Array.isArray(parts.members.members)
      ? parts.members.members
      : [];

  const roster = membersList.filter(isRecord).map((m) => {
    const mu = sanitizeIdentifier(m.uuid);
    const mn = sanitizeDisplayText(m.username, 'Member', 24);
    const contrib = contribByUuid.get(mu);
    const kills = asNumOrNull(m.contributionKills ?? contrib?.kills);
    const deaths = asNumOrNull(m.contributionDeaths ?? contrib?.deaths);
    const activeSec =
      msToSeconds(m.activeMs ?? contrib?.activePlaytimeMs) ??
      asNumOrNull(m.contributionActiveSeconds);
    return {
      uuid: mu,
      username: mn,
      role: sanitizeDisplayText(m.role, 'Member', 24),
      title: asStrOrNull(m.title, 32),
      online: asBool(m.online, false),
      skin: isRecord(m.skin)
        ? validateSkinContract(m.skin, mu, mn)
        : buildSkinFromFlatFields(mu, mn, m.skinModel, m.skinTextureUrl),
      joinedAtIso: asStrOrNull(m.joinedAt ?? m.joinedAtIso, 64),
      playerElo: asNumOrNull(m.rating ?? m.playerElo),
      rankedPosition: asNumOrNull(m.currentRank ?? m.rankedPosition),
      contributionKills: kills,
      contributionDeaths: deaths,
      contributionEloDelta: asNumOrNull(m.contributionEloDelta),
      contributionActiveSeconds: activeSec,
      contributionEncounters: asNumOrNull(contrib?.encounters),
      contributionVictories: asNumOrNull(contrib?.victories),
      contributionDefeats: asNumOrNull(contrib?.defeats),
      contributionDamageDealt: asNumOrNull(contrib?.damageDealt),
      contributionBlocksMined: asNumOrNull(contrib?.blocksMined),
    };
  });

  const leaderMember =
    roster.find((m) => leaderUuid && m.uuid === leaderUuid) ??
    roster.find((m) => {
      const role = m.role.toUpperCase();
      return role === 'OWNER' || role === 'LEADER';
    }) ??
    roster[0] ??
    null;

  const resolvedLeaderUuid = leaderUuid || leaderMember?.uuid || '';
  const leaderName = sanitizeDisplayText(
    leaderRaw.username ?? raw.leaderUsername ?? leaderMember?.username,
    'Team Leader',
    24,
  );
  const leaderSkin = isRecord(leaderRaw.skin)
    ? validateSkinContract(leaderRaw.skin, resolvedLeaderUuid, leaderName)
    : leaderMember
      ? leaderMember.skin
      : buildSkinFromFlatFields(resolvedLeaderUuid, leaderName, 'UNKNOWN', null);

  const mhRaw = Array.isArray(raw.membershipHistory)
    ? raw.membershipHistory
    : isRecord(parts.membershipHistory) &&
        Array.isArray(parts.membershipHistory.history)
      ? parts.membershipHistory.history
      : [];

  const combatEnc =
    isRecord(parts.combat) && Array.isArray(parts.combat.encounters)
      ? parts.combat.encounters
      : Array.isArray(raw.recentEncounters)
        ? raw.recentEncounters
        : [];

  const parsedEloHistory = parseEloHistoryArray(
    parts.eloHistory ?? raw.eloHistory,
  );
  const parsedEncounters = combatEnc
    .map(validateEncounterSummary)
    .filter((e): e is CombatEncounterSummary => e !== null);

  const ratedVictories = asNumOrNull(
    compRaw.ratedVictories ??
      analyticsComp.ratedVictories ??
      combatRaw.ratedVictories ??
      raw.wins,
  );
  const ratedDefeats = asNumOrNull(
    compRaw.ratedDefeats ??
      analyticsComp.ratedDefeats ??
      combatRaw.ratedDefeats ??
      raw.losses,
  );

  const formFromEncounters: Array<'W' | 'L' | 'D'> = parsedEncounters
    .slice(0, 6)
    .map((e) =>
      e.outcome === 'victory' ? 'W' : e.outcome === 'defeat' ? 'L' : 'D',
    );
  const formFromElo: Array<'W' | 'L' | 'D'> =
    formFromEncounters.length > 0
      ? formFromEncounters
      : parsedEloHistory
          .filter((h) => h.delta !== null && h.delta !== 0)
          .slice(-6)
          .map((h) => ((h.delta ?? 0) > 0 ? 'W' : 'L'));

  const latestDeltaPoint =
    [...parsedEloHistory].reverse().find((h) => h.delta !== null) ?? null;

  const archived =
    asBool(raw.archived, false) ||
    raw.status === 'DISBANDED' ||
    Boolean(raw.disbandedAt);

  return {
    id,
    name,
    tag: asStrOrNull(raw.tag, 10),
    colorHex,
    archived,
    createdAtIso: asStrOrNull(raw.createdAt ?? raw.createdAtIso, 64),
    trackingStartedAtIso: asStrOrNull(raw.trackingStartedAtIso, 64),
    banner: validateBanner(raw.banner, colorHex),
    leader: {
      uuid: resolvedLeaderUuid,
      username: leaderName,
      skin: leaderSkin,
    },
    teamElo: asNumOrNull(
      compRaw.currentElo ??
        compRaw.currentTeamElo ??
        analyticsComp.currentTeamElo ??
        raw.rating ??
        raw.teamElo,
    ),
    highestTeamElo: asNumOrNull(
      compRaw.highestElo ??
        compRaw.highestTeamElo ??
        analyticsComp.highestTeamElo ??
        raw.peakRating ??
        raw.highestTeamElo,
    ),
    lowestTeamElo: asNumOrNull(
      compRaw.lowestRecordedElo ??
        analyticsComp.lowestRecordedTeamElo ??
        raw.lowestTeamElo,
    ),
    division: validateDivision(
      compRaw.division ?? analyticsComp.division ?? raw.division,
    ),
    onlineMemberCount:
      asNumOrNull(analyticsRaw.activeMemberCount) ??
      roster.filter((m) => m.online).length,
    roster,
    membershipHistory: mhRaw.filter(isRecord).map((mh) => ({
      uuid: sanitizeIdentifier(mh.uuid),
      username: sanitizeDisplayText(mh.username, 'Player', 24),
      action:
        mh.action === 'joined' ||
        mh.action === 'left' ||
        mh.action === 'promoted' ||
        mh.action === 'demoted' ||
        mh.action === 'kicked' ||
        mh.action === 'created'
          ? mh.action
          : 'joined',
      role: asStrOrNull(mh.role, 24),
      occurredAtIso: sanitizeDisplayText(
        mh.occurredAt ?? mh.occurredAtIso,
        '',
        64,
      ),
    })),
    combat: {
      lifetimeKills: asNumOrNull(
        combatRaw.lifetimeKills ?? combatRaw.kills ?? combatRaw.pvpKills,
      ),
      lifetimeDeaths: asNumOrNull(
        combatRaw.lifetimeDeaths ?? combatRaw.deaths ?? combatRaw.pvpDeaths,
      ),
      lifetimeKd: asNumOrNull(combatRaw.lifetimeKd ?? combatRaw.kdRatio),
      currentRosterKills: asNumOrNull(
        combatRaw.currentRosterKills ?? accumStats.kills,
      ),
      currentRosterDeaths: asNumOrNull(
        combatRaw.currentRosterDeaths ?? accumStats.deaths,
      ),
      ratedVictories,
      ratedDefeats,
      ratedWinRatePct: asNumOrNull(
        analyticsComp.ratedWinRate ??
          combatRaw.ratedWinRatePct ??
          combatRaw.combatWinRate,
      ),
    },
    eloHistory: parsedEloHistory,
    recentEncounters: parsedEncounters,
    recentPerformanceSummary: {
      matchesPlayed:
        asNumOrNull(
          compRaw.matchesPlayed ??
            analyticsComp.matchesPlayed ??
            raw.matchesPlayed ??
            accumStats.encounters,
        ) ??
        (ratedVictories !== null || ratedDefeats !== null
          ? (ratedVictories ?? 0) + (ratedDefeats ?? 0)
          : null),
      recentForm: formFromElo,
      latestDelta: latestDeltaPoint?.delta ?? null,
    },
    activity: {
      combinedActiveSeconds:
        msToSeconds(
          actRaw.combinedActiveMs ??
            combatRaw.activePlaytimeMs ??
            rosterLifetime.activePlaytimeMs ??
            accumStats.activePlaytimeMs,
        ) ?? asNumOrNull(actRaw.combinedActiveSeconds),
      dailySeconds: (Array.isArray(actRaw.dailySeconds)
        ? actRaw.dailySeconds
        : Array.isArray(analyticsRaw.dailyActivity)
          ? analyticsRaw.dailyActivity
          : Array.isArray(statsRaw.dailySeconds)
            ? statsRaw.dailySeconds
            : []
      )
        .filter(isRecord)
        .map((d) => ({
          dateIso: sanitizeDisplayText(d.dateIso ?? d.date ?? d.bucketStart, '', 32).slice(0, 10),
          activeSeconds:
            asNumOrNull(d.activeSeconds) ?? msToSeconds(d.activeMs) ?? 0,
        }))
        .filter((d) => d.dateIso.length > 0),
    },
    rivalries: parseRivalriesArray(parts.rivalries ?? raw.rivalries, 'team'),
    records: (Array.isArray(raw.records)
      ? raw.records
      : Array.isArray(analyticsRaw.records)
        ? analyticsRaw.records
        : Array.isArray(statsRaw.records)
          ? statsRaw.records
          : []
    )
      .filter(isRecord)
      .map((rec, idx) => ({
        id: sanitizeIdentifier(rec.id) || `team-rec-${idx}`,
        label: sanitizeDisplayText(rec.label ?? rec.title, 'Team Record', 64),
        valueFormatted: sanitizeDisplayText(rec.valueFormatted ?? rec.value, '—', 40),
        achievedAtIso: asStrOrNull(rec.achievedAtIso ?? rec.achievedAt, 64),
        category: sanitizeDisplayText(rec.category, 'competitive', 32),
      })),
  };
}

export function validateHallOfFameBundle(raw: unknown): HallOfFameBundle | null {
  if (Array.isArray(raw)) {
    const entries: HallOfFameEntry[] = raw.filter(isRecord).map((item) => {
      const holderKind = item.holderKind === 'team' ? 'team' : 'player';
      const holderId = sanitizeIdentifier(item.holderId);
      const holderName = sanitizeDisplayText(item.holderName, 'Holder', 40);
      return {
        categoryKey: sanitizeDisplayText(item.categoryKey, 'record', 40),
        title: sanitizeDisplayText(item.title, 'Record', 64),
        metricLabel: sanitizeDisplayText(item.metricLabel, 'Value', 32),
        metricValueFormatted: sanitizeDisplayText(item.metricValueFormatted, '—', 40),
        achievedAtIso: asStrOrNull(item.achievedAtIso, 64),
        holderKind,
        holderId,
        holderName,
        skin:
          holderKind === 'player'
            ? validateSkinContract(item.skin, holderId, holderName)
            : null,
        banner: holderKind === 'team' ? validateBanner(item.banner) : null,
        seasonLabel: asStrOrNull(item.seasonLabel, 32),
      };
    });
    return { entries, emptyCategories: [] };
  }

  if (!isRecord(raw)) return null;

  const categories: Array<{
    key: string;
    title: string;
    metricLabel: string;
    kind: 'player' | 'team';
    formatValue: (item: Record<string, unknown>) => string;
  }> = [
    {
      key: 'longestActivePlaytime',
      title: 'Longest Active Playtime',
      metricLabel: 'Active Time',
      kind: 'player',
      formatValue: (item) =>
        formatPlaytimeSeconds(msToSeconds(item.activePlaytimeMs) ?? 0),
    },
    {
      key: 'highestPlayerElo',
      title: 'Highest Player ELO',
      metricLabel: 'Peak ELO',
      kind: 'player',
      formatValue: (item) => String(item.rating ?? item.elo ?? '—'),
    },
    {
      key: 'highestTeamElo',
      title: 'Highest Team ELO',
      metricLabel: 'Peak Team ELO',
      kind: 'team',
      formatValue: (item) => String(item.rating ?? item.teamElo ?? '—'),
    },
    {
      key: 'longestWinningStreak',
      title: 'Longest Winning Streak',
      metricLabel: 'Win Streak',
      kind: 'player',
      formatValue: (item) => `${item.streak ?? item.wins ?? 0} Wins`,
    },
    {
      key: 'mostRecordedKills',
      title: 'Most Recorded Kills',
      metricLabel: 'Kills',
      kind: 'player',
      formatValue: (item) => `${item.kills ?? 0} Kills`,
    },
    {
      key: 'historicalRankOneHolders',
      title: 'Historical #1 Holders',
      metricLabel: 'Ranked Peak',
      kind: 'player',
      formatValue: () => '#1 Holder',
    },
  ];

  const entries: HallOfFameEntry[] = [];
  const emptyCategories: Array<{ key: string; title: string }> = [];

  for (const cat of categories) {
    const arr = Array.isArray(raw[cat.key]) ? (raw[cat.key] as unknown[]) : [];
    const validItems = arr.filter(isRecord);
    if (validItems.length === 0) {
      emptyCategories.push({ key: cat.key, title: cat.title });
      continue;
    }
    for (const item of validItems) {
      const holderId = sanitizeIdentifier(
        item.uuid ?? item.teamId ?? item.holderId,
      );
      const holderName = sanitizeDisplayText(
        item.username ?? item.teamName ?? item.holderName,
        'Holder',
        40,
      );
      if (!holderId) continue;
      entries.push({
        categoryKey: cat.key,
        title: cat.title,
        metricLabel: cat.metricLabel,
        metricValueFormatted: cat.formatValue(item),
        achievedAtIso: asStrOrNull(item.recordedAt ?? item.achievedAt, 64),
        holderKind: cat.kind,
        holderId,
        holderName,
        skin:
          cat.kind === 'player'
            ? buildSkinFromFlatFields(
                holderId,
                holderName,
                item.skinModel,
                item.skinTextureUrl,
              )
            : null,
        banner: null,
        seasonLabel: null,
        source: asStrOrNull(item.source, 48),
      });
    }
  }

  return { entries, emptyCategories };
}

export function validateSearchResultsFromPages(
  query: string,
  playersPage: RegisteredPlayersPage | null,
  teamsPage: RegisteredTeamsPage | null,
): GlobalSearchResults {
  const players = (playersPage?.items ?? []).map((p) => ({
    uuid: p.uuid,
    username: p.username,
    matchedPreviousName: null,
    online: p.online,
    skin: p.skin,
    rankedPosition: p.currentRank,
    playerElo: p.rating,
    activePlaytimeSeconds: p.activePlaytimeSeconds,
    teamName: p.currentTeamId,
  }));

  const teams = (teamsPage?.items ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    tag: t.tag,
    teamElo: t.teamElo,
    memberCount: t.memberCount,
    banner: t.banner,
    archived: t.archived,
  }));

  return { query, players, teams };
}

export function validateWsEvent(raw: unknown): RivalzWsEvent | null {
  if (!isRecord(raw) || typeof raw.type !== 'string') return null;
  const type = raw.type.trim();
  const rev = asNumOrNull(raw.revision);

  if (type === 'WELCOME') {
    const revsRaw = isRecord(raw.revisions) ? raw.revisions : {};
    const revisions: Record<string, number> = {};
    for (const [ch, val] of Object.entries(revsRaw).slice(0, 16)) {
      const cleanCh = sanitizeIdentifier(ch);
      if (cleanCh && typeof val === 'number' && Number.isFinite(val)) {
        revisions[cleanCh] = val;
      }
    }
    return {
      type: 'WELCOME',
      streamId: asStrOrNull(raw.streamId, 64) ?? undefined,
      reconcileViaRest: typeof raw.reconcileViaRest === 'boolean' ? raw.reconcileViaRest : undefined,
      clientId: asStrOrNull(raw.clientId, 64) ?? undefined,
      defaultChannels: Array.isArray(raw.defaultChannels)
        ? raw.defaultChannels
            .slice(0, 16)
            .map((c) => sanitizeDisplayText(c, '', 32))
            .filter(Boolean)
        : undefined,
      revisions,
      timestamp: asStrOrNull(raw.timestamp, 64) ?? undefined,
      revision: rev ?? undefined,
    };
  }

  if (rev === null) return null;

  if (type === 'hello') {
    return {
      type: 'hello',
      revision: rev,
      serverTimeIso: sanitizeDisplayText(raw.serverTimeIso, new Date().toISOString(), 64),
    };
  }

  if (!isRecord(raw.payload)) return null;
  const p = raw.payload;

  switch (type) {
    case 'server_status': {
      const telemetry = validateServerTelemetry(p);
      return telemetry ? { type: 'server_status', revision: rev, payload: telemetry } : null;
    }
    case 'player_presence': {
      const uuid = sanitizeIdentifier(p.uuid);
      const username = sanitizeDisplayText(p.username, '', 24);
      if (!uuid || !username) return null;
      return {
        type: 'player_presence',
        revision: rev,
        payload: {
          uuid,
          username,
          online: asBool(p.online, false),
          lastSeenIso: sanitizeDisplayText(p.lastSeenIso ?? p.timestamp, '', 64),
        },
      };
    }
    case 'ranked_update': {
      const uuid = sanitizeIdentifier(p.uuid);
      const username = sanitizeDisplayText(p.username, '', 24);
      const toPosition = asNumOrNull(p.toPosition);
      if (!uuid || !username || toPosition === null) return null;
      return {
        type: 'ranked_update',
        revision: rev,
        payload: {
          uuid,
          username,
          fromPosition: asNumOrNull(p.fromPosition),
          toPosition,
        },
      };
    }
    case 'elo_update': {
      const uuid = sanitizeIdentifier(p.uuid);
      const newElo = asNumOrNull(p.newElo);
      const delta = asNumOrNull(p.delta);
      if (!uuid || newElo === null || delta === null) return null;
      return {
        type: 'elo_update',
        revision: rev,
        payload: {
          uuid,
          newElo,
          delta,
          division: validateDivision(p.division),
        },
      };
    }
    case 'team_elo_update': {
      const teamId = sanitizeIdentifier(p.teamId);
      const newTeamElo = asNumOrNull(p.newTeamElo);
      const delta = asNumOrNull(p.delta);
      if (!teamId || newTeamElo === null || delta === null) return null;
      return {
        type: 'team_elo_update',
        revision: rev,
        payload: {
          teamId,
          newTeamElo,
          delta,
          division: validateDivision(p.division),
        },
      };
    }
    case 'team_membership': {
      const teamId = sanitizeIdentifier(p.teamId);
      const uuid = sanitizeIdentifier(p.uuid);
      const action = sanitizeDisplayText(p.action, '', 24);
      if (!teamId || !uuid || !action) return null;
      return {
        type: 'team_membership',
        revision: rev,
        payload: { teamId, uuid, action },
      };
    }
    case 'encounter_recorded': {
      const summary = validateEncounterSummary(p);
      return summary ? { type: 'encounter_recorded', revision: rev, payload: summary } : null;
    }
    case 'stats_update': {
      const uuid = sanitizeIdentifier(p.uuid);
      if (!uuid) return null;
      const statKeys = Array.isArray(p.statKeys)
        ? p.statKeys
            .slice(0, 32)
            .map((k) => sanitizeDisplayText(k, '', 96))
            .filter(Boolean)
        : [];
      return {
        type: 'stats_update',
        revision: rev,
        payload: { uuid, statKeys },
      };
    }
    case 'discord_message_created': {
      const msg = validateDiscordMessage(p);
      return msg ? { type: 'discord_message_created', revision: rev, payload: msg } : null;
    }
    case 'discord_message_updated': {
      const msg = validateDiscordMessage(p);
      return msg ? { type: 'discord_message_updated', revision: rev, payload: msg } : null;
    }
    case 'discord_message_deleted': {
      const channelId = sanitizeDiscordSnowflake(p.channelId);
      const messageId = sanitizeDiscordSnowflake(p.messageId);
      if (!channelId || !messageId) return null;
      return {
        type: 'discord_message_deleted',
        revision: rev,
        payload: { channelId, messageId },
      };
    }
    case 'discord_channel_updated': {
      const ch = validateDiscordChannelSummary(p);
      return ch ? { type: 'discord_channel_updated', revision: rev, payload: ch } : null;
    }
    case 'discord_pins_updated': {
      const channelId = sanitizeDiscordSnowflake(p.channelId);
      if (!channelId) return null;
      return {
        type: 'discord_pins_updated',
        revision: rev,
        payload: { channelId },
      };
    }
    case 'event_created': {
      const evt = validateEventSummary(p);
      return evt ? { type: 'event_created', revision: rev, payload: evt } : null;
    }
    case 'event_updated': {
      const evt = validateEventSummary(p);
      return evt ? { type: 'event_updated', revision: rev, payload: evt } : null;
    }
    default:
      return null;
  }
}

function normalizeEventStatus(raw: unknown): RivalzEventStatus {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    s === 'upcoming' ||
    s === 'live' ||
    s === 'completed' ||
    s === 'cancelled' ||
    s === 'archived'
  ) {
    return s;
  }
  if (s === 'scheduled') return 'upcoming';
  if (s === 'active' || s === 'ongoing') return 'live';
  if (s === 'finished' || s === 'ended') return 'completed';
  return 'upcoming';
}

export function validateEventSummary(raw: unknown): RivalzEventSummary | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id ?? raw.eventId);
  const title = sanitizeDisplayText(raw.title ?? raw.name, '', 96);
  if (!id || !title) return null;
  return {
    id,
    slug: asStrOrNull(raw.slug, 80),
    title,
    summary: asStrOrNull(raw.summary ?? raw.shortDescription, 280),
    category: sanitizeDisplayText(raw.category ?? raw.type, 'Tournament', 32),
    status: normalizeEventStatus(raw.status),
    startsAtIso: asStrOrNull(raw.startsAtIso ?? raw.startsAt ?? raw.scheduledAt, 64),
    endsAtIso: asStrOrNull(raw.endsAtIso ?? raw.endsAt, 64),
    timezoneLabel: asStrOrNull(raw.timezoneLabel ?? raw.timezone, 32),
    formatLabel: asStrOrNull(raw.formatLabel ?? raw.format, 48),
    locationOrArena: asStrOrNull(raw.locationOrArena ?? raw.arena ?? raw.location, 64),
    prizeSummary: asStrOrNull(raw.prizeSummary ?? raw.prizePool, 96),
    participantCount: asNumOrNull(raw.participantCount),
    maxParticipants: asNumOrNull(raw.maxParticipants),
    featured: asBool(raw.featured, false),
    bannerImageUrl: sanitizeSafeMediaUrl(
      raw.bannerImageUrl ?? raw.bannerUrl,
      RIVALZ_CORE_CONFIG.apiBaseUrl,
    ),
    discordAnnouncementUrl: sanitizeSafeExternalUrl(
      raw.discordAnnouncementUrl ?? raw.discordUrl,
    ),
    rulesUrl: sanitizeSafeExternalUrl(raw.rulesUrl),
    updatedAtIso: asStrOrNull(raw.updatedAtIso ?? raw.updatedAt, 64),
  };
}

export function validateEventsPage(raw: unknown): RivalzEventsPage | null {
  const arr = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : isRecord(raw) && Array.isArray(raw.events)
        ? raw.events
        : null;
  if (!arr) return null;
  const items = arr
    .map(validateEventSummary)
    .filter((e): e is RivalzEventSummary => e !== null);
  return {
    availability:
      isRecord(raw) && typeof raw.availability === 'string'
        ? sanitizeDisplayText(raw.availability, 'AVAILABLE', 24)
        : 'AVAILABLE',
    total:
      isRecord(raw) && typeof raw.total === 'number'
        ? raw.total
        : items.length,
    items,
    freshnessAt:
      isRecord(raw) && typeof raw.freshnessAt === 'string'
        ? raw.freshnessAt
        : null,
  };
}

export function validateEventDetail(raw: unknown): RivalzEventDetail | null {
  const base = validateEventSummary(raw);
  if (!base || !isRecord(raw)) return null;
  const rulesRaw = Array.isArray(raw.rules) ? raw.rules : [];
  const rules = rulesRaw
    .map((r) => sanitizeDisplayText(r, '', 240))
    .filter(Boolean);

  const phasesRaw = Array.isArray(raw.bracketsOrPhases)
    ? raw.bracketsOrPhases
    : Array.isArray(raw.phases)
      ? raw.phases
      : [];
  const bracketsOrPhases = phasesRaw.filter(isRecord).map((ph) => ({
    label: sanitizeDisplayText(ph.label ?? ph.name, 'Stage', 64),
    timeIso: asStrOrNull(ph.timeIso ?? ph.startsAt, 64),
    note: asStrOrNull(ph.note ?? ph.description, 160),
  }));

  const partsRaw = Array.isArray(raw.participants) ? raw.participants : [];
  const participants = partsRaw
    .filter(isRecord)
    .map((p) => {
      const id = sanitizeIdentifier(p.id ?? p.uuid ?? p.teamId);
      const name = sanitizeDisplayText(p.name ?? p.username, '', 40);
      if (!id || !name) return null;
      return {
        id,
        name,
        kind: p.kind === 'team' ? ('team' as const) : ('player' as const),
        seed: asNumOrNull(p.seed),
        result: asStrOrNull(p.result, 48),
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  return {
    ...base,
    description: raw.description
      ? sanitizeRichBodyText(raw.description, '', 4000) || null
      : base.summary,
    rules,
    bracketsOrPhases,
    participants,
    resultsSummary: asStrOrNull(raw.resultsSummary, 320),
  };
}

export function validateDiscordAuthor(raw: unknown): DiscordAuthor {
  const r = isRecord(raw) ? raw : {};
  const id = sanitizeDiscordSnowflake(r.id) || sanitizeIdentifier(r.id) || '0';
  const username = sanitizeDisplayText(r.username, 'member', 48);
  const displayName = sanitizeDisplayText(
    r.displayName ?? r.globalName ?? r.nick ?? r.username,
    username,
    48,
  );
  return {
    id,
    username,
    displayName,
    avatarUrl: sanitizeSafeMediaUrl(r.avatarUrl, RIVALZ_CORE_CONFIG.apiBaseUrl),
    roleColorHex: asValidHexColor(r.roleColorHex ?? r.colorHex),
    roleLabel: asStrOrNull(r.roleLabel, 32),
    isBot: asBool(r.isBot ?? r.bot, false),
    isSystem: asBool(r.isSystem ?? r.system, false),
  };
}

export function validateDiscordAttachment(raw: unknown): DiscordAttachment | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id) || `att-${Math.random().toString(36).slice(2, 8)}`;
  const filename = sanitizeDisplayText(raw.filename ?? raw.name, 'attachment', 120);
  const contentType = asStrOrNull(raw.contentType, 64);
  const url = sanitizeSafeMediaUrl(raw.url, RIVALZ_CORE_CONFIG.apiBaseUrl);
  const proxyUrl = sanitizeSafeMediaUrl(
    raw.proxyUrl ?? raw.proxy_url,
    RIVALZ_CORE_CONFIG.apiBaseUrl,
  );
  if (!url && !proxyUrl) return null;
  const lowerName = filename.toLowerCase();
  const isImage =
    Boolean(contentType?.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif)$/i.test(lowerName);
  const isVideo =
    Boolean(contentType?.startsWith('video/')) ||
    /\.(mp4|webm|mov)$/i.test(lowerName);
  return {
    id,
    filename,
    contentType,
    sizeBytes: asNumOrNull(raw.sizeBytes ?? raw.size),
    url,
    proxyUrl,
    width: asNumOrNull(raw.width),
    height: asNumOrNull(raw.height),
    isImage,
    isVideo,
  };
}

export function validateDiscordEmbed(raw: unknown): DiscordEmbed | null {
  if (!isRecord(raw)) return null;
  const title = raw.title ? sanitizeRichBodyText(raw.title, '', 256) || null : null;
  const description = raw.description
    ? sanitizeRichBodyText(raw.description, '', 4000) || null
    : null;
  const fieldsRaw = Array.isArray(raw.fields) ? raw.fields : [];
  const fields = fieldsRaw
    .filter(isRecord)
    .slice(0, 25)
    .map((f) => ({
      name: sanitizeRichBodyText(f.name, '', 256),
      value: sanitizeRichBodyText(f.value, '', 1024),
      inline: asBool(f.inline, false),
    }))
    .filter((f) => f.name || f.value);
  const authorObj = isRecord(raw.author) ? raw.author : null;
  const footerObj = isRecord(raw.footer) ? raw.footer : null;
  const thumbObj = isRecord(raw.thumbnail) ? raw.thumbnail : null;
  const imageObj = isRecord(raw.image) ? raw.image : null;

  const thumbnailUrl = sanitizeSafeMediaUrl(
    thumbObj?.url ?? raw.thumbnailUrl,
    RIVALZ_CORE_CONFIG.apiBaseUrl,
  );
  const imageUrl = sanitizeSafeMediaUrl(
    imageObj?.url ?? raw.imageUrl,
    RIVALZ_CORE_CONFIG.apiBaseUrl,
  );
  if (!title && !description && fields.length === 0 && !imageUrl && !thumbnailUrl) {
    return null;
  }

  let colorHex = asValidHexColor(raw.colorHex);
  if (!colorHex && typeof raw.color === 'number' && Number.isFinite(raw.color)) {
    colorHex = `#${Math.max(0, Math.min(0xffffff, Math.floor(raw.color)))
      .toString(16)
      .padStart(6, '0')}`;
  }

  return {
    title,
    description,
    url: sanitizeSafeExternalUrl(raw.url),
    colorHex,
    timestampIso: asStrOrNull(raw.timestampIso ?? raw.timestamp, 64),
    authorName: authorObj
      ? asStrOrNull(authorObj.name, 96)
      : asStrOrNull(raw.authorName, 96),
    authorIconUrl: sanitizeSafeMediaUrl(
      authorObj?.iconUrl ?? authorObj?.icon_url ?? raw.authorIconUrl,
      RIVALZ_CORE_CONFIG.apiBaseUrl,
    ),
    thumbnailUrl,
    imageUrl,
    footerText: footerObj
      ? asStrOrNull(footerObj.text, 160)
      : asStrOrNull(raw.footerText, 160),
    fields,
  };
}

export function validateDiscordMessage(raw: unknown): DiscordMessage | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeDiscordSnowflake(raw.id ?? raw.messageId) || sanitizeIdentifier(raw.id);
  const channelId =
    sanitizeDiscordSnowflake(raw.channelId) ||
    OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId;
  const guildId =
    sanitizeDiscordSnowflake(raw.guildId) || OFFICIAL_RIVALZ_CONFIG.discord.guildId;
  if (!id) return null;

  // Enforce authorized Discord guild identity boundary on all rendered messages
  if (guildId !== OFFICIAL_RIVALZ_CONFIG.discord.guildId) {
    return null;
  }

  const attachments = (Array.isArray(raw.attachments) ? raw.attachments : [])
    .map(validateDiscordAttachment)
    .filter((a): a is DiscordAttachment => a !== null);

  const embeds = (Array.isArray(raw.embeds) ? raw.embeds : [])
    .map(validateDiscordEmbed)
    .filter((e): e is DiscordEmbed => e !== null);

  const reactions: DiscordReactionCount[] = (
    Array.isArray(raw.reactions) ? raw.reactions : []
  )
    .filter(isRecord)
    .slice(0, 24)
    .map((rx) => ({
      emoji: sanitizeDisplayText(rx.emoji ?? rx.name, '•', 24),
      emojiUrl: sanitizeSafeMediaUrl(rx.emojiUrl, RIVALZ_CORE_CONFIG.apiBaseUrl),
      count: Math.max(0, asNumOrNull(rx.count) ?? 0),
    }))
    .filter((rx) => rx.count > 0);

  const replyRaw = isRecord(raw.replyPreview) ? raw.replyPreview : null;

  return {
    id,
    channelId,
    guildId,
    author: validateDiscordAuthor(raw.author),
    content: sanitizeRichBodyText(raw.content, '', 4000),
    createdAtIso: sanitizeDisplayText(
      raw.createdAtIso ?? raw.createdAt ?? raw.timestamp,
      new Date().toISOString(),
      64,
    ),
    editedAtIso: asStrOrNull(raw.editedAtIso ?? raw.editedTimestamp, 64),
    pinned: asBool(raw.pinned, false),
    type: sanitizeDisplayText(raw.type, 'default', 24).toLowerCase(),
    replyToMessageId: sanitizeDiscordSnowflake(raw.replyToMessageId) || null,
    replyPreview: replyRaw
      ? {
          authorName: sanitizeDisplayText(replyRaw.authorName, 'Member', 48),
          excerpt: sanitizeDisplayText(replyRaw.excerpt, '', 140),
        }
      : null,
    attachments,
    embeds,
    reactions,
    discordJumpUrl: sanitizeSafeExternalUrl(raw.discordJumpUrl ?? raw.jumpUrl),
  };
}

export function validateDiscordChannelSummary(
  raw: unknown,
): DiscordChannelSummary | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeDiscordSnowflake(raw.id ?? raw.channelId);
  const guildId =
    sanitizeDiscordSnowflake(raw.guildId) || OFFICIAL_RIVALZ_CONFIG.discord.guildId;
  if (!id || guildId !== OFFICIAL_RIVALZ_CONFIG.discord.guildId) return null;
  const authorized = asBool(raw.authorized, true);
  if (!authorized) return null;

  const publicLinks = (Array.isArray(raw.publicLinks) ? raw.publicLinks : [])
    .filter(isRecord)
    .map((l) => {
      const url = sanitizeSafeExternalUrl(l.url);
      const label = sanitizeDisplayText(l.label, '', 48);
      return url && label ? { label, url } : null;
    })
    .filter((l): l is { label: string; url: string } => l !== null);

  return {
    id,
    guildId,
    name: sanitizeDisplayText(raw.name, 'announcements', 64),
    topic: raw.topic ? sanitizeRichBodyText(raw.topic, '', 1024) || null : null,
    categoryName: asStrOrNull(raw.categoryName ?? raw.category, 48),
    type: sanitizeDisplayText(raw.type, 'announcement', 24).toLowerCase(),
    authorized: true,
    readOnly: true,
    pinnedCount: asNumOrNull(raw.pinnedCount),
    lastMessageAtIso: asStrOrNull(raw.lastMessageAtIso ?? raw.lastMessageAt, 64),
    discordUrl:
      sanitizeSafeExternalUrl(raw.discordUrl) ||
      `https://discord.com/channels/${OFFICIAL_RIVALZ_CONFIG.discord.guildId}/${id}`,
    description: asStrOrNull(raw.description, 320),
    publicLinks,
  };
}

export function validateDiscordChannelsList(
  raw: unknown,
): DiscordChannelSummary[] | null {
  const arr = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.channels)
      ? raw.channels
      : isRecord(raw) && Array.isArray(raw.items)
        ? raw.items
        : null;
  if (!arr) return null;
  return arr
    .map(validateDiscordChannelSummary)
    .filter((c): c is DiscordChannelSummary => c !== null);
}

export function validateDiscordMessagePage(
  raw: unknown,
): DiscordMessagePage | null {
  if (!isRecord(raw)) return null;
  const arr = Array.isArray(raw.messages)
    ? raw.messages
    : Array.isArray(raw.items)
      ? raw.items
      : null;
  if (!arr) return null;
  const messages = arr
    .map(validateDiscordMessage)
    .filter((m): m is DiscordMessage => m !== null);
  return {
    channel: raw.channel ? validateDiscordChannelSummary(raw.channel) : null,
    messages,
    hasMoreBefore: asBool(raw.hasMoreBefore ?? raw.hasMore, false),
    oldestCursor: sanitizeDiscordSnowflake(raw.oldestCursor) || null,
    newestCursor: sanitizeDiscordSnowflake(raw.newestCursor) || null,
    syncedAtIso: asStrOrNull(raw.syncedAtIso ?? raw.syncedAt, 64),
  };
}

export function validateDiscordSyncStatus(raw: unknown): DiscordSyncStatus | null {
  if (!isRecord(raw)) return null;
  const guildId =
    sanitizeDiscordSnowflake(raw.guildId) || OFFICIAL_RIVALZ_CONFIG.discord.guildId;
  const authorizedChannelIds = Array.isArray(raw.authorizedChannelIds)
    ? raw.authorizedChannelIds
        .map((id) => sanitizeDiscordSnowflake(id))
        .filter(Boolean)
    : [];
  return {
    available: asBool(raw.available, false),
    state: sanitizeDisplayText(raw.state, 'UNAVAILABLE', 24).toUpperCase(),
    guildId,
    authorizedChannelIds,
    lastSyncAtIso: asStrOrNull(raw.lastSyncAtIso ?? raw.lastSyncAt, 64),
    wsConnected: asBool(raw.wsConnected, false),
  };
}

export function validateServerHistoryPoints(
  raw: unknown,
): ServerHistoryPoint[] | null {
  const arr = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.points)
      ? raw.points
      : isRecord(raw) && Array.isArray(raw.history)
        ? raw.history
        : null;
  if (!arr) return null;
  return arr
    .filter(isRecord)
    .map((pt) => {
      const ts = asStrOrNull(pt.timestampIso ?? pt.timestamp ?? pt.recordedAt, 64);
      if (!ts) return null;
      return {
        timestampIso: ts,
        online: asBool(pt.online, true),
        playersOnline: asNumOrNull(pt.playersOnline ?? pt.currentPlayers) ?? 0,
        playersMax: asNumOrNull(pt.playersMax ?? pt.maxPlayers),
        tps: asNumOrNull(pt.tps ?? pt.tps1m),
        mspt: asNumOrNull(pt.mspt),
      };
    })
    .filter((pt): pt is ServerHistoryPoint => pt !== null);
}

export function validateGlobalActivityItems(
  raw: unknown,
): GlobalActivityItem[] | null {
  const arr = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.items)
      ? raw.items
      : null;
  if (!arr) return null;
  return arr
    .filter(isRecord)
    .map((item, idx) => {
      const id = sanitizeIdentifier(item.id) || `act-${idx}`;
      const title = sanitizeDisplayText(item.title, '', 140);
      if (!title) return null;
      const catRaw = typeof item.category === 'string' ? item.category.toLowerCase() : 'server';
      const category =
        catRaw === 'combat' ||
        catRaw === 'elo' ||
        catRaw === 'players' ||
        catRaw === 'teams'
          ? catRaw
          : 'server';
      return {
        id,
        revision: asNumOrNull(item.revision) ?? 0,
        category,
        eventType: sanitizeDisplayText(item.eventType ?? item.type, 'event', 32),
        title,
        detail: sanitizeDisplayText(item.detail ?? item.summary, '', 200),
        accentHex: asValidHexColor(item.accentHex) ?? '#8429E8',
        timestampIso:
          asStrOrNull(item.timestampIso ?? item.occurredAt, 64) ||
          new Date().toISOString(),
        actorUuid: sanitizeIdentifier(item.actorUuid ?? item.uuid) || null,
        actorUsername: asStrOrNull(item.actorUsername ?? item.username, 24),
        targetPath:
          typeof item.targetPath === 'string' && item.targetPath.startsWith('/')
            ? item.targetPath
            : null,
        targetLabel: asStrOrNull(item.targetLabel, 32),
      };
    })
    .filter((i): i is GlobalActivityItem => i !== null);
}

