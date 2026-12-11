import type {
  CombatEncounterDetail,
  CombatEncounterSummary,
  CompetitiveConfigSnapshot,
  DivisionDefinition,
  GlobalSearchResults,
  HallOfFameEntry,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  LiveServerTelemetry,
  MinecraftStatRegistryEntry,
  PlayerProfileFull,
  PlayerSkinContract,
  TeamBannerSpec,
  TeamProfileFull,
} from '../types/rivalzCore';
import {
  sanitizeDisplayText,
  sanitizeIdentifier,
  sanitizeSafeAssetUrl,
} from '../utils/security';
import { RIVALZ_CORE_CONFIG } from './rivalzContractConfig';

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

export function validateSkinContract(
  raw: unknown,
  fallbackUuid = '',
  fallbackUsername = 'Player',
): PlayerSkinContract {
  const r = isRecord(raw) ? raw : {};
  const uuid = sanitizeIdentifier(r.uuid) || sanitizeIdentifier(fallbackUuid);
  const username = sanitizeDisplayText(r.username, fallbackUsername, 24);
  const model = r.model === 'alex' ? 'alex' : 'steve';
  const skinUrl = sanitizeSafeAssetUrl(r.skinUrl, RIVALZ_CORE_CONFIG.apiBaseUrl);
  const capeUrl = sanitizeSafeAssetUrl(r.capeUrl, RIVALZ_CORE_CONFIG.apiBaseUrl);
  return {
    uuid,
    username,
    model,
    skinUrl,
    capeUrl,
    updatedAt: asStrOrNull(r.updatedAt, 64),
  };
}

export function validateDivision(raw: unknown): DivisionDefinition | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id);
  const name = sanitizeDisplayText(raw.name, '', 40);
  if (!id || !name) return null;
  return {
    id,
    name,
    shortName: sanitizeDisplayText(raw.shortName, name.slice(0, 6), 12),
    minElo: asNumOrNull(raw.minElo) ?? 0,
    maxElo: asNumOrNull(raw.maxElo),
    colorHex:
      typeof raw.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.colorHex)
        ? raw.colorHex
        : '#A4A0AC',
    accentHex:
      typeof raw.accentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accentHex)
        ? raw.accentHex
        : '#8429E8',
    tierOrder: asNumOrNull(raw.tierOrder) ?? 0,
  };
}

export function validateBanner(raw: unknown): TeamBannerSpec | null {
  if (!isRecord(raw)) return null;
  const baseColor = sanitizeDisplayText(raw.baseColor, 'black', 24);
  const layersRaw = Array.isArray(raw.layers) ? raw.layers : [];
  const layers = layersRaw
    .filter(isRecord)
    .slice(0, 12)
    .map((l) => ({
      pattern: sanitizeDisplayText(l.pattern, 'stripe_center', 32),
      color: sanitizeDisplayText(l.color, 'purple', 24),
    }));
  return { baseColor, layers };
}

export function validateServerTelemetry(raw: unknown): LiveServerTelemetry | null {
  if (!isRecord(raw)) return null;
  return {
    online: asBool(raw.online, false),
    address: sanitizeDisplayText(raw.address, 'play.rivalzsmp.fun', 64),
    playersOnline: asNumOrNull(raw.playersOnline),
    playersMax: asNumOrNull(raw.playersMax),
    version: asStrOrNull(raw.version, 32),
    tps: asNumOrNull(raw.tps),
    mspt: asNumOrNull(raw.mspt),
    lastSyncIso: asStrOrNull(raw.lastSyncIso, 64),
    motd: asStrOrNull(raw.motd, 160),
  };
}

export function validateCompetitiveConfig(
  raw: unknown,
): CompetitiveConfigSnapshot | null {
  if (!isRecord(raw)) return null;
  const divRaw = Array.isArray(raw.divisions) ? raw.divisions : [];
  const divisions = divRaw
    .map(validateDivision)
    .filter((d): d is DivisionDefinition => d !== null)
    .sort((a, b) => a.tierOrder - b.tierOrder);
  return {
    divisions,
    rankedSeasonName: asStrOrNull(raw.rankedSeasonName, 48),
    rankedTotalPositions: asNumOrNull(raw.rankedTotalPositions) ?? 30,
    eloTrackingStartIso: asStrOrNull(raw.eloTrackingStartIso, 64),
    activityTrackingStartIso: asStrOrNull(raw.activityTrackingStartIso, 64),
    contractVersion: asStrOrNull(raw.contractVersion, 32),
  };
}

export function validateStatisticsRegistry(
  raw: unknown,
): MinecraftStatRegistryEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const allowedCategories = new Set([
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
  return raw
    .filter(isRecord)
    .map((entry) => {
      const category = allowedCategories.has(String(entry.category))
        ? (entry.category as MinecraftStatRegistryEntry['category'])
        : 'custom';
      return {
        key: sanitizeDisplayText(entry.key, '', 96),
        category,
        namespace: sanitizeDisplayText(entry.namespace, 'minecraft', 32),
        itemId: sanitizeDisplayText(entry.itemId, '', 64),
        displayName: sanitizeDisplayText(entry.displayName, 'Unknown Statistic', 64),
        unit:
          entry.unit === 'cm' ||
          entry.unit === 'ticks' ||
          entry.unit === 'damage' ||
          entry.unit === 'raw'
            ? (entry.unit as MinecraftStatRegistryEntry['unit'])
            : ('count' as const),
        iconPath: sanitizeSafeAssetUrl(entry.iconPath, RIVALZ_CORE_CONFIG.apiBaseUrl),
        verifiedCustomAssetId: asStrOrNull(entry.verifiedCustomAssetId, 64),
      };
    })
    .filter((e) => e.key.length > 0);
}

export function validateLeaderboardPlayers(
  raw: unknown,
): LeaderboardPlayerEntry[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter(isRecord)
    .map((row, idx): LeaderboardPlayerEntry | null => {
      const uuid = sanitizeIdentifier(row.uuid);
      const username = sanitizeDisplayText(row.username, '', 24);
      if (!uuid || !username) return null;
      const formRaw = Array.isArray(row.recentForm) ? row.recentForm : [];
      const recentForm = formRaw
        .filter((f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D')
        .slice(0, 10);
      const teamRaw = isRecord(row.team) ? row.team : null;
      return {
        position: asNumOrNull(row.position) ?? idx + 1,
        uuid,
        username,
        skin: validateSkinContract(row.skin, uuid, username),
        online: asBool(row.online, false),
        team: teamRaw
          ? {
              id: sanitizeIdentifier(teamRaw.id),
              name: sanitizeDisplayText(teamRaw.name, 'Team', 40),
              tag: asStrOrNull(teamRaw.tag, 10),
              banner: validateBanner(teamRaw.banner),
              elo: asNumOrNull(teamRaw.elo),
              division: validateDivision(teamRaw.division),
              archived: asBool(teamRaw.archived, false),
            }
          : null,
        rankedPosition: asNumOrNull(row.rankedPosition),
        playerElo: asNumOrNull(row.playerElo),
        division: validateDivision(row.division),
        kills: asNumOrNull(row.kills),
        deaths: asNumOrNull(row.deaths),
        kdRatio: asNumOrNull(row.kdRatio),
        divisionProgressPct: asNumOrNull(row.divisionProgressPct),
        activePlaytimeSeconds: asNumOrNull(row.activePlaytimeSeconds),
        blocksMined: asNumOrNull(row.blocksMined),
        recentForm,
        corruptionId: asStrOrNull(row.corruptionId, 32),
      };
    })
    .filter((r): r is LeaderboardPlayerEntry => r !== null);
}

export function validateLeaderboardTeams(
  raw: unknown,
): LeaderboardTeamEntry[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter(isRecord)
    .map((row, idx): LeaderboardTeamEntry | null => {
      const teamId = sanitizeIdentifier(row.teamId || row.id);
      const name = sanitizeDisplayText(row.name, '', 40);
      if (!teamId || !name) return null;
      const leaderRaw = isRecord(row.leader) ? row.leader : {};
      const leaderUuid = sanitizeIdentifier(leaderRaw.uuid);
      const leaderUsername = sanitizeDisplayText(leaderRaw.username, 'Leader', 24);
      const membersRaw = Array.isArray(row.membersPreview) ? row.membersPreview : [];
      return {
        position: asNumOrNull(row.position) ?? idx + 1,
        teamId,
        name,
        tag: asStrOrNull(row.tag, 10),
        banner: validateBanner(row.banner),
        teamElo: asNumOrNull(row.teamElo) ?? 0,
        division: validateDivision(row.division),
        leader: {
          uuid: leaderUuid,
          username: leaderUsername,
          skin: validateSkinContract(leaderRaw.skin, leaderUuid, leaderUsername),
        },
        memberCount: asNumOrNull(row.memberCount) ?? membersRaw.length,
        membersPreview: membersRaw.filter(isRecord).map((m) => {
          const mu = sanitizeIdentifier(m.uuid);
          const mn = sanitizeDisplayText(m.username, 'Member', 24);
          return {
            uuid: mu,
            username: mn,
            role: sanitizeDisplayText(m.role, 'Member', 24),
            online: asBool(m.online, false),
            skin: validateSkinContract(m.skin, mu, mn),
          };
        }),
        kills: asNumOrNull(row.kills),
        deaths: asNumOrNull(row.deaths),
        kdRatio: asNumOrNull(row.kdRatio),
      };
    })
    .filter((t): t is LeaderboardTeamEntry => t !== null);
}

function validateEncounterSummary(raw: unknown): CombatEncounterSummary | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id);
  if (!id) return null;
  const oppUuid = asStrOrNull(raw.opponentUuid, 64);
  const oppName = asStrOrNull(raw.opponentUsername, 24);
  return {
    id,
    occurredAtIso: sanitizeDisplayText(raw.occurredAtIso, '', 64),
    durationSeconds: asNumOrNull(raw.durationSeconds),
    rated: asBool(raw.rated, false),
    arenaOrWorld: asStrOrNull(raw.arenaOrWorld, 48),
    outcome:
      raw.outcome === 'victory' || raw.outcome === 'defeat'
        ? raw.outcome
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

export function validatePlayerProfile(raw: unknown): PlayerProfileFull | null {
  if (!isRecord(raw)) return null;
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
          specialItems: Array.isArray(rankedRaw.specialItems)
            ? rankedRaw.specialItems.filter(isRecord).map((si) => ({
                id: sanitizeDisplayText(si.id, '', 48),
                name: sanitizeDisplayText(si.name, 'Item', 48),
                verified: asBool(si.verified, false),
              }))
            : [],
        }
      : null,
    rankHistory: Array.isArray(raw.rankHistory)
      ? raw.rankHistory.filter(isRecord).map((rh) => ({
          timestampIso: sanitizeDisplayText(rh.timestampIso, '', 64),
          fromRank: asNumOrNull(rh.fromRank),
          toRank: asNumOrNull(rh.toRank) ?? 0,
          reason: asStrOrNull(rh.reason, 96),
        }))
      : [],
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
      strongestDefeated: isRecord(eloRaw.strongestDefeated)
        ? {
            uuid: sanitizeIdentifier(eloRaw.strongestDefeated.uuid),
            username: sanitizeDisplayText(
              eloRaw.strongestDefeated.username,
              'Opponent',
              24,
            ),
            eloAtMatch: asNumOrNull(eloRaw.strongestDefeated.eloAtMatch),
            occurredAtIso: asStrOrNull(eloRaw.strongestDefeated.occurredAtIso, 64),
          }
        : null,
      history: Array.isArray(eloRaw.history)
        ? eloRaw.history
            .filter(isRecord)
            .map((h) => ({
              timestampIso: sanitizeDisplayText(h.timestampIso, '', 64),
              elo: asNumOrNull(h.elo) ?? 0,
              delta: asNumOrNull(h.delta),
              encounterId: asStrOrNull(h.encounterId, 64),
              eventType:
                h.eventType === 'promotion' ||
                h.eventType === 'demotion' ||
                h.eventType === 'adjustment'
                  ? (h.eventType as 'promotion' | 'demotion' | 'adjustment')
                  : ('match' as const),
              note: asStrOrNull(h.note, 96),
            }))
            .filter((h) => h.timestampIso.length > 0)
        : [],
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
      recentForm: Array.isArray(combatRaw.recentForm)
        ? combatRaw.recentForm.filter(
            (f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D',
          )
        : [],
      mostUsedWeapons: Array.isArray(combatRaw.mostUsedWeapons)
        ? combatRaw.mostUsedWeapons.filter(isRecord).map((w) => ({
            weaponId: sanitizeDisplayText(w.weaponId, '', 64),
            weaponName: sanitizeDisplayText(w.weaponName, 'Weapon', 48),
            uses: asNumOrNull(w.uses) ?? 0,
            kills: asNumOrNull(w.kills),
            damageDealt: asNumOrNull(w.damageDealt),
          }))
        : [],
      strongestDefeatedOpponents: Array.isArray(combatRaw.strongestDefeatedOpponents)
        ? combatRaw.strongestDefeatedOpponents.filter(isRecord).map((o) => ({
            uuid: sanitizeIdentifier(o.uuid),
            username: sanitizeDisplayText(o.username, 'Opponent', 24),
            elo: asNumOrNull(o.elo),
            defeatedCount: asNumOrNull(o.defeatedCount) ?? 1,
          }))
        : [],
      trends: Array.isArray(combatRaw.trends)
        ? combatRaw.trends.filter(isRecord).map((t) => ({
            periodLabel: sanitizeDisplayText(t.periodLabel, '', 32),
            victories: asNumOrNull(t.victories) ?? 0,
            defeats: asNumOrNull(t.defeats) ?? 0,
            eloDelta: asNumOrNull(t.eloDelta),
          }))
        : [],
      recentEncounters: Array.isArray(combatRaw.recentEncounters)
        ? combatRaw.recentEncounters
            .map(validateEncounterSummary)
            .filter((e): e is CombatEncounterSummary => e !== null)
        : [],
    },
    activity: {
      activePlaytimeSeconds: asNumOrNull(actRaw.activePlaytimeSeconds),
      totalPlaytimeSeconds: asNumOrNull(actRaw.totalPlaytimeSeconds),
      afkPlaytimeSeconds: asNumOrNull(actRaw.afkPlaytimeSeconds),
      longestSessionSeconds: asNumOrNull(actRaw.longestSessionSeconds),
      dailySeconds: Array.isArray(actRaw.dailySeconds)
        ? actRaw.dailySeconds.filter(isRecord).map((d) => ({
            dateIso: sanitizeDisplayText(d.dateIso, '', 32),
            activeSeconds: asNumOrNull(d.activeSeconds) ?? 0,
            afkSeconds: asNumOrNull(d.afkSeconds) ?? 0,
          }))
        : [],
      weeklySeconds: Array.isArray(actRaw.weeklySeconds)
        ? actRaw.weeklySeconds.filter(isRecord).map((w) => ({
            weekLabel: sanitizeDisplayText(w.weekLabel, '', 32),
            activeSeconds: asNumOrNull(w.activeSeconds) ?? 0,
          }))
        : [],
      monthlySeconds: Array.isArray(actRaw.monthlySeconds)
        ? actRaw.monthlySeconds.filter(isRecord).map((m) => ({
            monthLabel: sanitizeDisplayText(m.monthLabel, '', 32),
            activeSeconds: asNumOrNull(m.activeSeconds) ?? 0,
          }))
        : [],
      heatmap: Array.isArray(actRaw.heatmap)
        ? actRaw.heatmap.filter(isRecord).map((c) => ({
            dateIso: sanitizeDisplayText(c.dateIso, '', 32),
            activeSeconds: asNumOrNull(c.activeSeconds) ?? 0,
            sessionsCount: asNumOrNull(c.sessionsCount) ?? 0,
          }))
        : [],
      sessions: Array.isArray(actRaw.sessions)
        ? actRaw.sessions.filter(isRecord).map((s) => ({
            id: sanitizeIdentifier(s.id),
            startedAtIso: sanitizeDisplayText(s.startedAtIso, '', 64),
            endedAtIso: asStrOrNull(s.endedAtIso, 64),
            activeSeconds: asNumOrNull(s.activeSeconds) ?? 0,
            afkSeconds: asNumOrNull(s.afkSeconds) ?? 0,
          }))
        : [],
    },
    worldStats: Array.isArray(raw.worldStats)
      ? raw.worldStats.filter(isRecord).map((ws) => ({
          statKey: sanitizeDisplayText(ws.statKey, '', 96),
          category: (ws.category as PlayerProfileFull['worldStats'][number]['category']) || 'custom',
          itemId: sanitizeDisplayText(ws.itemId, '', 64),
          displayName: sanitizeDisplayText(ws.displayName, 'Statistic', 64),
          value: asNumOrNull(ws.value) ?? 0,
          unit: (ws.unit as PlayerProfileFull['worldStats'][number]['unit']) || 'count',
          iconPath: sanitizeSafeAssetUrl(ws.iconPath, RIVALZ_CORE_CONFIG.apiBaseUrl),
          verifiedCustomAssetId: asStrOrNull(ws.verifiedCustomAssetId, 64),
        }))
      : [],
    itemStats: Array.isArray(raw.itemStats)
      ? raw.itemStats.filter(isRecord).map((it) => ({
          itemId: sanitizeDisplayText(it.itemId, '', 64),
          displayName: sanitizeDisplayText(it.displayName, 'Item', 64),
          category: sanitizeDisplayText(it.category, 'item', 24),
          crafted: asNumOrNull(it.crafted),
          used: asNumOrNull(it.used),
          broken: asNumOrNull(it.broken),
          pickedUp: asNumOrNull(it.pickedUp),
          dropped: asNumOrNull(it.dropped),
          iconPath: sanitizeSafeAssetUrl(it.iconPath, RIVALZ_CORE_CONFIG.apiBaseUrl),
          verifiedCustomAssetId: asStrOrNull(it.verifiedCustomAssetId, 64),
        }))
      : [],
    advancements: Array.isArray(raw.advancements)
      ? raw.advancements.filter(isRecord).map((adv) => ({
          id: sanitizeDisplayText(adv.id, '', 96),
          title: sanitizeDisplayText(adv.title, 'Advancement', 64),
          description: asStrOrNull(adv.description, 160),
          category: sanitizeDisplayText(adv.category, 'general', 32),
          completedAtIso: asStrOrNull(adv.completedAtIso, 64),
          criteriaCompleted: asNumOrNull(adv.criteriaCompleted),
          criteriaTotal: asNumOrNull(adv.criteriaTotal),
        }))
      : [],
    records: Array.isArray(raw.records)
      ? raw.records.filter(isRecord).map((rec) => ({
          id: sanitizeDisplayText(rec.id, '', 64),
          label: sanitizeDisplayText(rec.label, 'Record', 64),
          valueFormatted: sanitizeDisplayText(rec.valueFormatted, '—', 48),
          achievedAtIso: asStrOrNull(rec.achievedAtIso, 64),
          category: sanitizeDisplayText(rec.category, 'general', 32),
        }))
      : [],
    rivalries: Array.isArray(raw.rivalries)
      ? raw.rivalries.filter(isRecord).map((riv) => ({
          opponentId: sanitizeIdentifier(riv.opponentId),
          opponentName: sanitizeDisplayText(riv.opponentName, 'Opponent', 40),
          opponentKind: riv.opponentKind === 'team' ? 'team' : 'player',
          opponentSkin: riv.opponentKind === 'team'
            ? null
            : validateSkinContract(
                riv.opponentSkin,
                sanitizeIdentifier(riv.opponentId),
                sanitizeDisplayText(riv.opponentName, 'Opponent', 24),
              ),
          opponentBanner:
            riv.opponentKind === 'team' ? validateBanner(riv.opponentBanner) : null,
          totalEncounters: asNumOrNull(riv.totalEncounters) ?? 0,
          victories: asNumOrNull(riv.victories) ?? 0,
          defeats: asNumOrNull(riv.defeats) ?? 0,
          ratingGained: asNumOrNull(riv.ratingGained),
          ratingLost: asNumOrNull(riv.ratingLost),
          recentForm: Array.isArray(riv.recentForm)
            ? riv.recentForm.filter(
                (f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D',
              )
            : [],
          lastEncounterIso: asStrOrNull(riv.lastEncounterIso, 64),
          damageDealt: asNumOrNull(riv.damageDealt),
          damageReceived: asNumOrNull(riv.damageReceived),
        }))
      : [],
  };
}

export function validateTeamProfile(raw: unknown): TeamProfileFull | null {
  if (!isRecord(raw)) return null;
  const id = sanitizeIdentifier(raw.id);
  const name = sanitizeDisplayText(raw.name, '', 40);
  if (!id || !name) return null;
  const leaderRaw = isRecord(raw.leader) ? raw.leader : {};
  const leaderUuid = sanitizeIdentifier(leaderRaw.uuid);
  const leaderName = sanitizeDisplayText(leaderRaw.username, 'Leader', 24);
  const combatRaw = isRecord(raw.combat) ? raw.combat : {};
  const actRaw = isRecord(raw.activity) ? raw.activity : {};

  return {
    id,
    name,
    tag: asStrOrNull(raw.tag, 10),
    archived: asBool(raw.archived, false),
    createdAtIso: asStrOrNull(raw.createdAtIso, 64),
    trackingStartedAtIso: asStrOrNull(raw.trackingStartedAtIso, 64),
    banner: validateBanner(raw.banner),
    leader: {
      uuid: leaderUuid,
      username: leaderName,
      skin: validateSkinContract(leaderRaw.skin, leaderUuid, leaderName),
    },
    teamElo: asNumOrNull(raw.teamElo),
    highestTeamElo: asNumOrNull(raw.highestTeamElo),
    lowestTeamElo: asNumOrNull(raw.lowestTeamElo),
    division: validateDivision(raw.division),
    roster: Array.isArray(raw.roster)
      ? raw.roster.filter(isRecord).map((m) => {
          const mu = sanitizeIdentifier(m.uuid);
          const mn = sanitizeDisplayText(m.username, 'Member', 24);
          return {
            uuid: mu,
            username: mn,
            role: sanitizeDisplayText(m.role, 'Member', 24),
            online: asBool(m.online, false),
            skin: validateSkinContract(m.skin, mu, mn),
            joinedAtIso: asStrOrNull(m.joinedAtIso, 64),
            playerElo: asNumOrNull(m.playerElo),
            contributionKills: asNumOrNull(m.contributionKills),
            contributionDeaths: asNumOrNull(m.contributionDeaths),
            contributionEloDelta: asNumOrNull(m.contributionEloDelta),
            contributionActiveSeconds: asNumOrNull(m.contributionActiveSeconds),
          };
        })
      : [],
    membershipHistory: Array.isArray(raw.membershipHistory)
      ? raw.membershipHistory.filter(isRecord).map((mh) => ({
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
          occurredAtIso: sanitizeDisplayText(mh.occurredAtIso, '', 64),
        }))
      : [],
    combat: {
      lifetimeKills: asNumOrNull(combatRaw.lifetimeKills),
      lifetimeDeaths: asNumOrNull(combatRaw.lifetimeDeaths),
      lifetimeKd: asNumOrNull(combatRaw.lifetimeKd),
      currentRosterKills: asNumOrNull(combatRaw.currentRosterKills),
      currentRosterDeaths: asNumOrNull(combatRaw.currentRosterDeaths),
      ratedVictories: asNumOrNull(combatRaw.ratedVictories),
      ratedDefeats: asNumOrNull(combatRaw.ratedDefeats),
      ratedWinRatePct: asNumOrNull(combatRaw.ratedWinRatePct),
    },
    eloHistory: Array.isArray(raw.eloHistory)
      ? raw.eloHistory.filter(isRecord).map((h) => ({
          timestampIso: sanitizeDisplayText(h.timestampIso, '', 64),
          elo: asNumOrNull(h.elo) ?? 0,
          delta: asNumOrNull(h.delta),
          encounterId: asStrOrNull(h.encounterId, 64),
          eventType:
            h.eventType === 'promotion' ||
            h.eventType === 'demotion' ||
            h.eventType === 'adjustment'
              ? (h.eventType as 'promotion' | 'demotion' | 'adjustment')
              : ('match' as const),
          note: asStrOrNull(h.note, 96),
        }))
      : [],
    recentEncounters: Array.isArray(raw.recentEncounters)
      ? raw.recentEncounters
          .map(validateEncounterSummary)
          .filter((e): e is CombatEncounterSummary => e !== null)
      : [],
    activity: {
      combinedActiveSeconds: asNumOrNull(actRaw.combinedActiveSeconds),
      dailySeconds: Array.isArray(actRaw.dailySeconds)
        ? actRaw.dailySeconds.filter(isRecord).map((d) => ({
            dateIso: sanitizeDisplayText(d.dateIso, '', 32),
            activeSeconds: asNumOrNull(d.activeSeconds) ?? 0,
          }))
        : [],
    },
    rivalries: Array.isArray(raw.rivalries)
      ? raw.rivalries.filter(isRecord).map((riv) => ({
          opponentId: sanitizeIdentifier(riv.opponentId),
          opponentName: sanitizeDisplayText(riv.opponentName, 'Opponent', 40),
          opponentKind: 'team' as const,
          opponentSkin: null,
          opponentBanner: validateBanner(riv.opponentBanner),
          totalEncounters: asNumOrNull(riv.totalEncounters) ?? 0,
          victories: asNumOrNull(riv.victories) ?? 0,
          defeats: asNumOrNull(riv.defeats) ?? 0,
          ratingGained: asNumOrNull(riv.ratingGained),
          ratingLost: asNumOrNull(riv.ratingLost),
          recentForm: Array.isArray(riv.recentForm)
            ? riv.recentForm.filter(
                (f): f is 'W' | 'L' | 'D' => f === 'W' || f === 'L' || f === 'D',
              )
            : [],
          lastEncounterIso: asStrOrNull(riv.lastEncounterIso, 64),
          damageDealt: asNumOrNull(riv.damageDealt),
          damageReceived: asNumOrNull(riv.damageReceived),
        }))
      : [],
    records: Array.isArray(raw.records)
      ? raw.records.filter(isRecord).map((rec) => ({
          id: sanitizeDisplayText(rec.id, '', 64),
          label: sanitizeDisplayText(rec.label, 'Record', 64),
          valueFormatted: sanitizeDisplayText(rec.valueFormatted, '—', 48),
          achievedAtIso: asStrOrNull(rec.achievedAtIso, 64),
          category: sanitizeDisplayText(rec.category, 'team', 32),
        }))
      : [],
  };
}

export function validateHallOfFame(raw: unknown): HallOfFameEntry[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter(isRecord).map((item) => {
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
}

export function validateSearchResults(
  raw: unknown,
  query: string,
): GlobalSearchResults | null {
  if (!isRecord(raw)) return null;
  const players = Array.isArray(raw.players)
    ? raw.players.filter(isRecord).map((p) => {
        const uuid = sanitizeIdentifier(p.uuid);
        const username = sanitizeDisplayText(p.username, 'Player', 24);
        return {
          uuid,
          username,
          matchedPreviousName: asStrOrNull(p.matchedPreviousName, 24),
          online: asBool(p.online, false),
          skin: validateSkinContract(p.skin, uuid, username),
          rankedPosition: asNumOrNull(p.rankedPosition),
          playerElo: asNumOrNull(p.playerElo),
          teamName: asStrOrNull(p.teamName, 40),
        };
      })
    : [];
  const teams = Array.isArray(raw.teams)
    ? raw.teams.filter(isRecord).map((t) => ({
        id: sanitizeIdentifier(t.id),
        name: sanitizeDisplayText(t.name, 'Team', 40),
        tag: asStrOrNull(t.tag, 10),
        teamElo: asNumOrNull(t.teamElo),
        memberCount: asNumOrNull(t.memberCount) ?? 0,
        banner: validateBanner(t.banner),
        archived: asBool(t.archived, false),
      }))
    : [];
  return { query, players, teams };
}
