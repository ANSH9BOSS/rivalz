/**
 * Configurable Rivalz Core Endpoint & Environment Contract Adapter.
 *
 * IMPORTANT: RIVALZ_WEBSITE_INTEGRATION_EXPORT was not provided in the workspace.
 * Endpoint paths below are isolated in one configuration module so that when the
 * authoritative OpenAPI / WebSocket specification is supplied, only this adapter
 * needs verification/alignment without touching UI or 3D components.
 */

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
  /**
   * Proposed production API: https://api.rivalzsmp.fun
   * Uses explicit VITE_RIVALZ_API_BASE_URL when supplied, or defaults to
   * https://api.rivalzsmp.fun in production.
   */
  apiBaseUrl: rawApiBase || 'https://api.rivalzsmp.fun',
  hasExplicitApiBaseUrl: rawApiBase.length > 0,
  wsUrl:
    rawWsBase ||
    (rawApiBase
      ? `${rawApiBase.replace(/^http/, 'ws')}/ws`
      : 'wss://api.rivalzsmp.fun/ws'),
  contractVerifiedFromExport: false,
  requestTimeoutMs: 6500,
  cacheTtlMs: 15_000,
  staleThresholdMs: 90_000,
  maxRetries: 2,
};

export function isDevFixturesAllowed(): boolean {
  // Strictly prohibited in production builds.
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
  healthAndStatus: '/v1/public/status',
  competitiveConfig: '/v1/public/config',
  statisticsRegistry: '/v1/public/statistics/registry',
  leaderboards: (category: string) =>
    `/v1/public/leaderboards/${encodeURIComponent(category)}`,
  playerProfile: (identifier: string) =>
    `/v1/public/players/${encodeURIComponent(identifier)}`,
  encounterDetail: (encounterId: string) =>
    `/v1/public/encounters/${encodeURIComponent(encounterId)}`,
  teamProfile: (teamId: string) =>
    `/v1/public/teams/${encodeURIComponent(teamId)}`,
  comparePlayers: (leftId: string, rightId: string) =>
    `/v1/public/compare/players?left=${encodeURIComponent(leftId)}&right=${encodeURIComponent(rightId)}`,
  compareTeams: (leftId: string, rightId: string) =>
    `/v1/public/compare/teams?left=${encodeURIComponent(leftId)}&right=${encodeURIComponent(rightId)}`,
  hallOfFame: '/v1/public/hall-of-fame',
  search: (query: string) =>
    `/v1/public/search?q=${encodeURIComponent(query)}`,
};
