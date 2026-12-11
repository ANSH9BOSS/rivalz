/**
 * Authoritative Rivalz Core Production Endpoint & Environment Configuration.
 *
 * Exclusively connects to https://api.rivalzsmp.fun and wss://api.rivalzsmp.fun/ws
 * per OpenAPI 3.0.3 contract (/api/v1/*). Never references internal/ingest/bridge routes.
 */

import { clampPagination, sanitizeIdentifier } from '../utils/security';

const rawApiBase =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_RIVALZ_API_BASE_URL === 'string'
    ? import.meta.env.VITE_RIVALZ_API_BASE_URL.trim().replace(/\/+$/, '')
    : '';

const rawWsBase =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_RIVALZ_WS_URL === 'string'
    ? import.meta.env.VITE_RIVALZ_WS_URL.trim()
    : '';

export const DEV_FIXTURES_STORAGE_KEY = 'rivalz.dev.isolated_fixtures';

export const RIVALZ_CORE_CONFIG = {
  apiBaseUrl: rawApiBase || 'https://api.rivalzsmp.fun',
  hasExplicitApiBaseUrl: rawApiBase.length > 0,
  wsUrl:
    rawWsBase ||
    (rawApiBase
      ? `${rawApiBase.replace(/^http/, 'ws')}/ws`
      : 'wss://api.rivalzsmp.fun/ws'),
  contractVerifiedFromExport: true,
  requestTimeoutMs: 7500,
  cacheTtlMs: 15_000,
  staleThresholdMs: 90_000,
  maxRetries: 2,
};

export function isDevFixturesAllowed(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env?.PROD) {
    return false;
  }
  const envFlag =
    typeof import.meta !== 'undefined' &&
    import.meta.env?.VITE_ENABLE_DEV_FIXTURES === 'true';
  if (envFlag) return true;
  if (typeof window !== 'undefined') {
    try {
      return window.localStorage.getItem(DEV_FIXTURES_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }
  return false;
}

export function setDevFixturesPreference(enabled: boolean): void {
  if (typeof import.meta !== 'undefined' && import.meta.env?.PROD) return;
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      window.localStorage.setItem(DEV_FIXTURES_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(DEV_FIXTURES_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export const RIVALZ_API_PATHS = {
  serverStatus: '/api/v1/server/status',
  integrations: '/api/v1/integrations',
  integrationCapabilities: '/api/v1/integrations/capabilities',
  competitiveDivisions: '/api/v1/competitive/divisions',
  competitivePolicy: '/api/v1/competitive/policy',
  statisticsRegistry: (limit = 100, offset = 0) => {
    const p = clampPagination(limit, offset, 250, 100);
    return `/api/v1/statistics/registry?limit=${p.limit}&offset=${p.offset}`;
  },

  leaderboards: {
    ranked: '/api/v1/leaderboards/ranked',
    elo: '/api/v1/leaderboards/elo',
    playtime: (period = 'all') =>
      `/api/v1/leaderboards/playtime?period=${encodeURIComponent(period)}`,
    teams: '/api/v1/leaderboards/teams',
  },

  players: (search = '', limit = 50, offset = 0) => {
    const p = clampPagination(limit, offset, 100, 50);
    const params = new URLSearchParams();
    const cleanedSearch = search.trim().slice(0, 32);
    if (cleanedSearch) params.set('search', cleanedSearch);
    params.set('limit', String(p.limit));
    params.set('offset', String(p.offset));
    return `/api/v1/players?${params.toString()}`;
  },
  playerProfile: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}`,
  playerStatistics: (uuid: string, limit = 500, offset = 0) => {
    const p = clampPagination(limit, offset, 500, 500);
    return `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/statistics?limit=${p.limit}&offset=${p.offset}`;
  },
  playerCombat: (uuid: string, limit = 25, offset = 0) => {
    const p = clampPagination(limit, offset, 100, 25);
    return `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/combat?limit=${p.limit}&offset=${p.offset}`;
  },
  playerPlaytime: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/playtime`,
  playerAdvancements: (uuid: string, limit = 200, offset = 0) => {
    const p = clampPagination(limit, offset, 500, 200);
    return `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/advancements?limit=${p.limit}&offset=${p.offset}`;
  },
  playerRankHistory: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/rank-history`,
  playerEloHistory: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/elo-history`,
  playerTeamHistory: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/team-history`,
  playerRecords: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/records`,
  playerAnalytics: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/analytics`,
  playerCompetitive: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/competitive`,
  playerRivalries: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/rivalries`,
  playerSkin: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/skin`,
  playerSkinTexture: (uuid: string) =>
    `/api/v1/players/${encodeURIComponent(sanitizeIdentifier(uuid) || uuid)}/skin/texture.png`,

  teams: (search = '', includeArchived = true, limit = 50, offset = 0) => {
    const p = clampPagination(limit, offset, 100, 50);
    const params = new URLSearchParams();
    const cleanedSearch = search.trim().slice(0, 40);
    if (cleanedSearch) params.set('search', cleanedSearch);
    params.set('includeArchived', String(Boolean(includeArchived)));
    params.set('limit', String(p.limit));
    params.set('offset', String(p.offset));
    return `/api/v1/teams?${params.toString()}`;
  },
  teamProfile: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}`,
  teamMembers: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/members`,
  teamStatistics: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/statistics`,
  teamCombat: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/combat`,
  teamEloHistory: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/elo-history`,
  teamMembershipHistory: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/membership-history`,
  teamRivalries: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/rivalries`,
  teamAnalytics: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/analytics`,
  teamCompetitive: (teamId: string) =>
    `/api/v1/teams/${encodeURIComponent(teamId)}/competitive`,

  comparePlayers: (uuidA: string, uuidB: string) =>
    `/api/v1/comparisons/players?a=${encodeURIComponent(uuidA)}&b=${encodeURIComponent(uuidB)}`,
  compareTeams: (teamA: string, teamB: string) =>
    `/api/v1/comparisons/teams?a=${encodeURIComponent(teamA)}&b=${encodeURIComponent(teamB)}`,
  hallOfFame: '/api/v1/hall-of-fame',

  serverHistory: (hours = 24) => {
    const safeHours = Number.isFinite(hours)
      ? Math.max(1, Math.min(168, Math.floor(hours)))
      : 24;
    return `/api/v1/server/history?hours=${safeHours}`;
  },
  activityFeed: (category = 'all', limit = 50, offset = 0) => {
    const p = clampPagination(limit, offset, 100, 50);
    const params = new URLSearchParams();
    if (category && category !== 'all') params.set('category', category);
    params.set('limit', String(p.limit));
    params.set('offset', String(p.offset));
    return `/api/v1/activity?${params.toString()}`;
  },

  events: (status?: string, limit = 40, offset = 0) => {
    const p = clampPagination(limit, offset, 100, 40);
    const params = new URLSearchParams();
    if (status && status !== 'all') params.set('status', status);
    params.set('limit', String(p.limit));
    params.set('offset', String(p.offset));
    return `/api/v1/events?${params.toString()}`;
  },
  eventDetail: (eventId: string) =>
    `/api/v1/events/${encodeURIComponent(sanitizeIdentifier(eventId) || eventId)}`,

  discord: {
    status: '/api/v1/discord/status',
    channels: '/api/v1/discord/channels',
    channel: (channelId: string) =>
      `/api/v1/discord/channels/${encodeURIComponent(channelId)}`,
    channelMessages: (channelId: string, before?: string | null, limit = 50) => {
      const p = clampPagination(limit, 0, 100, 50);
      const params = new URLSearchParams();
      params.set('limit', String(p.limit));
      if (before) params.set('before', before);
      return `/api/v1/discord/channels/${encodeURIComponent(channelId)}/messages?${params.toString()}`;
    },
    channelPins: (channelId: string) =>
      `/api/v1/discord/channels/${encodeURIComponent(channelId)}/pins`,
    search: (query: string, channelId?: string | null, limit = 30) => {
      const p = clampPagination(limit, 0, 50, 30);
      const params = new URLSearchParams();
      params.set('q', query.trim().slice(0, 80));
      if (channelId) params.set('channelId', channelId);
      params.set('limit', String(p.limit));
      return `/api/v1/discord/search?${params.toString()}`;
    },
  },
};

