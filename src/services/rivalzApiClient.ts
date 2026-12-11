import type {
  ApiResult,
  CombatEncounterDetail,
  CombatEncounterSummary,
  CompetitiveConfigSnapshot,
  CompetitivePolicySnapshot,
  DiscordChannelSummary,
  DiscordMessage,
  DiscordMessagePage,
  DiscordSyncStatus,
  GlobalActivityItem,
  GlobalSearchResults,
  HallOfFameBundle,
  HallOfFameEntry,
  IntegrationCapabilitiesSnapshot,
  LeaderboardCategory,
  LeaderboardMetaEnvelope,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  LiveServerTelemetry,
  MinecraftStatRegistryEntry,
  PlayerComparisonBundle,
  PlayerProfileFull,
  PlayerSkinContract,
  RankedLeaderboardBundle,
  RegisteredPlayersPage,
  RegisteredTeamsPage,
  RivalzEventDetail,
  RivalzEventsPage,
  ServerHistoryPoint,
  TeamComparisonBundle,
  TeamMemberProfileRef,
  TeamProfileFull,
} from '../types/rivalzCore';
import {
  clampPagination,
  sanitizeDiscordSnowflake,
  sanitizeIdentifier,
} from '../utils/security';
import {
  RIVALZ_API_PATHS,
  RIVALZ_CORE_CONFIG,
  isDevFixturesAllowed,
} from './rivalzContractConfig';
import {
  assemblePlayerProfileFromEndpoints,
  assembleTeamProfileFromEndpoints,
  validateCompetitiveConfig,
  validateCompetitivePolicy,
  validateDiscordChannelSummary,
  validateDiscordChannelsList,
  validateDiscordMessage,
  validateDiscordMessagePage,
  validateDiscordSyncStatus,
  validateEncounterSummary,
  validateEventDetail,
  validateEventsPage,
  validateGlobalActivityItems,
  validateHallOfFameBundle,
  validateIntegrationCapabilities,
  validateLeaderboardPlayersEnvelope,
  validateLeaderboardTeamsEnvelope,
  validateRankedLeaderboardBundle,
  validateRegisteredPlayersPage,
  validateRegisteredTeamsPage,
  validateSearchResultsFromPages,
  validateServerHistoryPoints,
  validateServerTelemetry,
  validateSkinContract,
  validateStatisticsRegistry,
} from './rivalzValidators';
import { OFFICIAL_RIVALZ_CONFIG } from '../config/officialConfig';

interface CacheEntry<T> {
  value: T;
  fetchedAtMs: number;
  revision: number;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const numeric = Number(headerValue);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.min(4000, Math.max(250, numeric * 1000));
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(4000, delta);
  }
  return null;
}

class RivalzApiClient {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<ApiResult<unknown>>>();
  private lastKnownRevision = 0;
  private rateLimitedUntilMs = 0;

  public getLastRevision(): number {
    return this.lastKnownRevision;
  }

  public invalidateCache(prefix?: string): void {
    if (!prefix) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  private raceWithAbortSignal<T>(
    sharedPromise: Promise<ApiResult<T>>,
    signal?: AbortSignal,
  ): Promise<ApiResult<T>> {
    if (!signal) return sharedPromise;
    if (signal.aborted) {
      return Promise.resolve({
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage: 'Aborted',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      });
    }
    return new Promise<ApiResult<T>>((resolve, reject) => {
      const onAbort = () => {
        resolve({
          ok: false,
          status: 'unavailable',
          data: null,
          errorMessage: 'Aborted',
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'unavailable',
          ),
        });
      };
      signal.addEventListener('abort', onAbort, { once: true });
      sharedPromise.then(
        (res) => {
          signal.removeEventListener('abort', onAbort);
          resolve(res);
        },
        (err) => {
          signal.removeEventListener('abort', onAbort);
          reject(err);
        },
      );
    });
  }

  private async getDevFixturesModule() {
    if (!import.meta.env.DEV || !isDevFixturesAllowed()) return null;
    return import('../dev/isolatedFixtures');
  }

  private makeMeta(
    revision: number,
    syncedAtIso: string,
    stale: boolean,
    source: 'live-api' | 'isolated-dev-fixture' | 'unavailable',
  ) {
    return {
      revision,
      syncedAtIso,
      stale,
      source,
      contractPendingVerification: !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
    };
  }

  private async fetchRawJson(
    path: string,
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    status: number;
    data: unknown;
    errorMessage: string | null;
  }> {
    const cooldownRemaining = this.rateLimitedUntilMs - Date.now();
    if (cooldownRemaining > 0) {
      return {
        ok: false,
        status: 429,
        data: null,
        errorMessage: `Rate limited by Rivalz Core API. Retry in ${Math.ceil(cooldownRemaining / 1000)}s.`,
      };
    }

    const url = `${RIVALZ_CORE_CONFIG.apiBaseUrl}${path}`;
    let lastError = 'Rivalz Core API is currently unavailable.';
    let lastStatus = 0;

    for (let attempt = 0; attempt <= RIVALZ_CORE_CONFIG.maxRetries; attempt++) {
      if (signal?.aborted) {
        return { ok: false, status: 0, data: null, errorMessage: 'Aborted' };
      }

      const timeoutCtrl = new AbortController();
      const timer = window.setTimeout(
        () => timeoutCtrl.abort(),
        RIVALZ_CORE_CONFIG.requestTimeoutMs,
      );
      const onExternalAbort = () => timeoutCtrl.abort();
      signal?.addEventListener('abort', onExternalAbort, { once: true });

      let retryDelayMs: number | null = null;

      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: timeoutCtrl.signal,
        });
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onExternalAbort);
        lastStatus = response.status;

        if (response.status === 404) {
          return {
            ok: false,
            status: 404,
            data: null,
            errorMessage: 'Requested record was not found.',
          };
        }

        if (response.status === 429) {
          const retryMs =
            parseRetryAfterMs(response.headers.get('Retry-After')) ??
            700 * Math.pow(2, attempt);
          this.rateLimitedUntilMs = Math.max(
            this.rateLimitedUntilMs,
            Date.now() + retryMs,
          );
          lastError = 'Rate limited by Rivalz Core API. Retrying shortly.';
          retryDelayMs = retryMs;
        } else if (!response.ok) {
          lastError = `Backend responded with HTTP ${response.status}.`;
          if (
            (response.status >= 400 && response.status < 500) ||
            response.status === 501
          ) {
            return {
              ok: false,
              status: response.status,
              data: null,
              errorMessage: lastError,
            };
          }
        } else {
          const json: unknown = await response.json();
          return { ok: true, status: response.status, data: json, errorMessage: null };
        }
      } catch (err) {
        window.clearTimeout(timer);
        signal?.removeEventListener('abort', onExternalAbort);
        if (err instanceof DOMException && err.name === 'AbortError') {
          if (signal?.aborted) {
            return { ok: false, status: 0, data: null, errorMessage: 'Aborted' };
          }
          lastError = 'Request timed out contacting Rivalz Core API.';
        } else {
          lastError =
            'Live Rivalz Core backend is unreachable from this origin or network.';
        }
      }

      if (signal?.aborted) {
        return { ok: false, status: 0, data: null, errorMessage: 'Aborted' };
      }

      if (attempt < RIVALZ_CORE_CONFIG.maxRetries) {
        const delay = retryDelayMs ?? 300 * Math.pow(2, attempt);
        await new Promise<void>((resolve) => {
          if (signal?.aborted) {
            resolve();
            return;
          }
          const onAbortSleep = () => {
            window.clearTimeout(sleepTimer);
            resolve();
          };
          const sleepTimer = window.setTimeout(() => {
            signal?.removeEventListener('abort', onAbortSleep);
            resolve();
          }, delay);
          signal?.addEventListener('abort', onAbortSleep, { once: true });
        });
      }
    }

    return { ok: false, status: lastStatus, data: null, errorMessage: lastError };
  }

  private async fetchWithRetry<T>(
    cacheKey: string,
    path: string,
    validator: (raw: unknown) => T | null,
    options?: {
      signal?: AbortSignal;
      bypassCache?: boolean;
      ttlMs?: number;
      devFixtureResolver?: () => Promise<T | null>;
    },
  ): Promise<ApiResult<T>> {
    if (
      import.meta.env.DEV &&
      isDevFixturesAllowed() &&
      options?.devFixtureResolver
    ) {
      const fixture = await options.devFixtureResolver();
      if (fixture !== null) {
        this.lastKnownRevision = Math.max(this.lastKnownRevision, 100);
        return {
          ok: true,
          status: 'ready',
          data: fixture,
          errorMessage: null,
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'isolated-dev-fixture',
          ),
        };
      }
      return {
        ok: false,
        status: 'not_found',
        data: null,
        errorMessage: 'Record not found in isolated development fixtures.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'isolated-dev-fixture',
        ),
      };
    }

    const ttl = options?.ttlMs ?? RIVALZ_CORE_CONFIG.cacheTtlMs;
    const now = Date.now();
    const cached = this.cache.get(cacheKey) as CacheEntry<T> | undefined;
    if (!options?.bypassCache && cached && now - cached.fetchedAtMs < ttl) {
      return {
        ok: true,
        status: 'ready',
        data: cached.value,
        errorMessage: null,
        meta: this.makeMeta(
          cached.revision,
          new Date(cached.fetchedAtMs).toISOString(),
          false,
          'live-api',
        ),
      };
    }

    if (options?.signal?.aborted) {
      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage: 'Aborted',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    const existing = this.inFlight.get(cacheKey) as
      | Promise<ApiResult<T>>
      | undefined;
    if (existing) {
      return this.raceWithAbortSignal(existing, options?.signal);
    }

    const runRequest = async (): Promise<ApiResult<T>> => {
      const res = await this.fetchRawJson(path);

      if (res.status === 404) {
        return {
          ok: false,
          status: 'not_found',
          data: null,
          errorMessage: res.errorMessage,
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'unavailable',
          ),
        };
      }

      if (res.ok) {
        const validated = validator(res.data);
        if (validated !== null) {
          const rev = this.lastKnownRevision + 1;
          this.lastKnownRevision = rev;
          const fetchedAtMs = Date.now();
          this.cache.set(cacheKey, {
            value: validated,
            fetchedAtMs,
            revision: rev,
          });
          return {
            ok: true,
            status: 'ready',
            data: validated,
            errorMessage: null,
            meta: this.makeMeta(
              rev,
              new Date(fetchedAtMs).toISOString(),
              false,
              'live-api',
            ),
          };
        }
        res.errorMessage = 'Backend payload failed runtime schema validation.';
      }

      if (cached) {
        return {
          ok: true,
          status: 'stale',
          data: cached.value,
          errorMessage: res.errorMessage,
          meta: this.makeMeta(
            cached.revision,
            new Date(cached.fetchedAtMs).toISOString(),
            true,
            'live-api',
          ),
        };
      }

      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage:
          res.errorMessage ?? 'Live Rivalz Core backend is unreachable.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    };

    const sharedPromise = runRequest().finally(() => {
      this.inFlight.delete(cacheKey);
    });

    this.inFlight.set(cacheKey, sharedPromise as Promise<ApiResult<unknown>>);
    return this.raceWithAbortSignal(sharedPromise, options?.signal);
  }

  public async getServerStatus(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LiveServerTelemetry>> {
    return this.fetchWithRetry(
      'status',
      RIVALZ_API_PATHS.serverStatus,
      validateServerTelemetry,
      {
        signal,
        bypassCache,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.FIXTURE_SERVER_STATUS : null;
        },
      },
    );
  }

  public async getIntegrationCapabilities(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<IntegrationCapabilitiesSnapshot>> {
    const res = await this.fetchWithRetry(
      'integrations:capabilities',
      RIVALZ_API_PATHS.integrationCapabilities,
      validateIntegrationCapabilities,
      {
        signal,
        bypassCache,
        ttlMs: 30_000,
      },
    );
    if (res.ok) return res;
    return this.fetchWithRetry(
      'integrations:fallback',
      RIVALZ_API_PATHS.integrations,
      validateIntegrationCapabilities,
      {
        signal,
        bypassCache,
        ttlMs: 30_000,
      },
    );
  }

  public async getCompetitivePolicy(
    signal?: AbortSignal,
  ): Promise<ApiResult<CompetitivePolicySnapshot>> {
    return this.fetchWithRetry(
      'competitive:policy',
      RIVALZ_API_PATHS.competitivePolicy,
      validateCompetitivePolicy,
      { signal, ttlMs: 60_000 },
    );
  }

  public async getCompetitiveConfig(
    signal?: AbortSignal,
  ): Promise<ApiResult<CompetitiveConfigSnapshot>> {
    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        return {
          ok: true,
          status: 'ready',
          data: m.FIXTURE_COMPETITIVE_CONFIG,
          errorMessage: null,
          meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
        };
      }
    }

    const cached = this.cache.get('competitive:config') as
      | CacheEntry<CompetitiveConfigSnapshot>
      | undefined;
    if (cached && Date.now() - cached.fetchedAtMs < 60_000) {
      return {
        ok: true,
        status: 'ready',
        data: cached.value,
        errorMessage: null,
        meta: this.makeMeta(
          cached.revision,
          new Date(cached.fetchedAtMs).toISOString(),
          false,
          'live-api',
        ),
      };
    }

    const [divRes, polRes] = await Promise.allSettled([
      this.fetchRawJson(RIVALZ_API_PATHS.competitiveDivisions, signal),
      this.fetchRawJson(RIVALZ_API_PATHS.competitivePolicy, signal),
    ]);

    const divRaw =
      divRes.status === 'fulfilled' && divRes.value.ok ? divRes.value.data : null;
    const polRaw =
      polRes.status === 'fulfilled' && polRes.value.ok ? polRes.value.data : null;

    if (divRaw) {
      const snapshot = validateCompetitiveConfig(divRaw, polRaw);
      if (snapshot) {
        const rev = ++this.lastKnownRevision;
        const now = Date.now();
        this.cache.set('competitive:config', {
          value: snapshot,
          fetchedAtMs: now,
          revision: rev,
        });
        return {
          ok: true,
          status: 'ready',
          data: snapshot,
          errorMessage: null,
          meta: this.makeMeta(rev, new Date(now).toISOString(), false, 'live-api'),
        };
      }
    }

    return {
      ok: false,
      status: 'unavailable',
      data: null,
      errorMessage: 'Unable to load competitive division configuration.',
      meta: this.makeMeta(
        this.lastKnownRevision,
        new Date().toISOString(),
        false,
        'unavailable',
      ),
    };
  }

  public async getStatisticsRegistry(
    signal?: AbortSignal,
  ): Promise<ApiResult<MinecraftStatRegistryEntry[]>> {
    return this.fetchWithRetry(
      'stats-registry',
      RIVALZ_API_PATHS.statisticsRegistry(100, 0),
      validateStatisticsRegistry,
      {
        signal,
        ttlMs: 60_000,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.FIXTURE_STATS_REGISTRY : null;
        },
      },
    );
  }

  public async getRankedBoardSnapshot(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<RankedLeaderboardBundle>> {
    return this.fetchWithRetry(
      'lb:ranked:bundle',
      RIVALZ_API_PATHS.leaderboards.ranked,
      validateRankedLeaderboardBundle,
      { signal, bypassCache },
    );
  }

  public async getEloLeaderboardBundle(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LeaderboardMetaEnvelope<LeaderboardPlayerEntry>>> {
    return this.fetchWithRetry(
      'lb:elo:bundle',
      RIVALZ_API_PATHS.leaderboards.elo,
      (raw) => validateLeaderboardPlayersEnvelope(raw, 'elo'),
      { signal, bypassCache },
    );
  }

  public async getPlaytimeLeaderboardBundle(
    signal?: AbortSignal,
    bypassCache = false,
    period = 'all',
  ): Promise<ApiResult<LeaderboardMetaEnvelope<LeaderboardPlayerEntry>>> {
    return this.fetchWithRetry(
      `lb:playtime:bundle:${period}`,
      RIVALZ_API_PATHS.leaderboards.playtime(period),
      (raw) => validateLeaderboardPlayersEnvelope(raw, 'playtime'),
      { signal, bypassCache },
    );
  }

  public async getTeamLeaderboardBundle(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LeaderboardMetaEnvelope<LeaderboardTeamEntry>>> {
    return this.fetchWithRetry(
      'lb:team_elo:bundle',
      RIVALZ_API_PATHS.leaderboards.teams,
      validateLeaderboardTeamsEnvelope,
      { signal, bypassCache },
    );
  }

  public async getPlayerLeaderboard(
    category: Exclude<LeaderboardCategory, 'team_elo'>,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LeaderboardPlayerEntry[]>> {
    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        return {
          ok: true,
          status: 'ready',
          data: m.getFixturePlayerLeaderboard(category),
          errorMessage: null,
          meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
        };
      }
    }

    if (category === 'ranked') {
      const res = await this.getRankedBoardSnapshot(signal, bypassCache);
      return {
        ...res,
        data: res.data ? res.data.entries : null,
      };
    }
    if (category === 'elo') {
      const res = await this.getEloLeaderboardBundle(signal, bypassCache);
      return {
        ...res,
        data: res.data ? res.data.entries : null,
      };
    }
    const res = await this.getPlaytimeLeaderboardBundle(signal, bypassCache, 'all');
    return {
      ...res,
      data: res.data ? res.data.entries : null,
    };
  }

  public async getTeamLeaderboard(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LeaderboardTeamEntry[]>> {
    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        return {
          ok: true,
          status: 'ready',
          data: m.FIXTURE_TEAM_LEADERBOARD,
          errorMessage: null,
          meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
        };
      }
    }
    const res = await this.getTeamLeaderboardBundle(signal, bypassCache);
    return {
      ...res,
      data: res.data ? res.data.entries : null,
    };
  }

  public async getPlayersList(
    search = '',
    limit = 50,
    offset = 0,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<RegisteredPlayersPage>> {
    const p = clampPagination(limit, offset, 100, 50);
    return this.fetchWithRetry(
      `players:${search.trim().toLowerCase()}:${p.limit}:${p.offset}`,
      RIVALZ_API_PATHS.players(search, p.limit, p.offset),
      validateRegisteredPlayersPage,
      { signal, bypassCache },
    );
  }

  public async getTeamsList(
    search = '',
    includeArchived = true,
    limit = 50,
    offset = 0,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<RegisteredTeamsPage>> {
    const p = clampPagination(limit, offset, 100, 50);
    return this.fetchWithRetry(
      `teams:${search.trim().toLowerCase()}:${Boolean(includeArchived)}:${p.limit}:${p.offset}`,
      RIVALZ_API_PATHS.teams(search, includeArchived, p.limit, p.offset),
      validateRegisteredTeamsPage,
      { signal, bypassCache },
    );
  }

  public async getPlayerSkin(
    uuid: string,
    fallbackUsername = 'Player',
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<PlayerSkinContract>> {
    return this.fetchWithRetry(
      `player:skin:${uuid.toLowerCase()}`,
      RIVALZ_API_PATHS.playerSkin(uuid),
      (raw) => validateSkinContract(raw, uuid, fallbackUsername),
      {
        signal,
        bypassCache,
        ttlMs: 60_000,
      },
    );
  }

  public async getTeamMembers(
    teamId: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<TeamMemberProfileRef[]>> {
    return this.fetchWithRetry(
      `team:members:${teamId.toLowerCase()}`,
      RIVALZ_API_PATHS.teamMembers(teamId),
      (raw) => {
        const assembled = assembleTeamProfileFromEndpoints({
          core: { id: teamId, name: 'Team' },
          members: raw,
        });
        return assembled ? assembled.roster : null;
      },
      { signal, bypassCache, ttlMs: 15_000 },
    );
  }

  public async resolvePlayerUuid(
    identifier: string,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const clean = identifier.trim();
    if (!clean) return null;
    if (UUID_REGEX.test(clean)) return clean;

    const listRes = await this.getPlayersList(clean, 10, 0, signal);
    const items = listRes.data?.items ?? [];
    const exact = items.find(
      (p) => p.username.toLowerCase() === clean.toLowerCase(),
    );
    return exact?.uuid ?? items[0]?.uuid ?? null;
  }

  public async getPlayerProfile(
    identifier: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<PlayerProfileFull>> {
    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        const fixture = m.getFixturePlayerProfile(identifier);
        if (fixture) {
          return {
            ok: true,
            status: 'ready',
            data: fixture,
            errorMessage: null,
            meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
          };
        }
        return {
          ok: false,
          status: 'not_found',
          data: null,
          errorMessage: 'Record not found in isolated development fixtures.',
          meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
        };
      }
    }

    const cacheKey = `player-full:${identifier.toLowerCase()}`;
    const cached = this.cache.get(cacheKey) as
      | CacheEntry<PlayerProfileFull>
      | undefined;
    if (
      !bypassCache &&
      cached &&
      Date.now() - cached.fetchedAtMs < RIVALZ_CORE_CONFIG.cacheTtlMs
    ) {
      return {
        ok: true,
        status: 'ready',
        data: cached.value,
        errorMessage: null,
        meta: this.makeMeta(
          cached.revision,
          new Date(cached.fetchedAtMs).toISOString(),
          false,
          'live-api',
        ),
      };
    }

    const existingFlight = this.inFlight.get(cacheKey) as
      | Promise<ApiResult<PlayerProfileFull>>
      | undefined;
    if (existingFlight) {
      return this.raceWithAbortSignal(existingFlight, signal);
    }

    const runProfileFetch = async (): Promise<ApiResult<PlayerProfileFull>> => {
      const uuid = await this.resolvePlayerUuid(identifier);
      if (!uuid) {
        return {
          ok: false,
          status: 'not_found',
          data: null,
          errorMessage: `Player "${identifier}" was not found on Rivalz Core.`,
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'live-api',
          ),
        };
      }

      const coreRes = await this.fetchRawJson(RIVALZ_API_PATHS.playerProfile(uuid));
    if (coreRes.status === 404) {
      return {
        ok: false,
        status: 'not_found',
        data: null,
        errorMessage: 'Player profile was not found.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }
    if (!coreRes.ok) {
      if (cached) {
        return {
          ok: true,
          status: 'stale',
          data: cached.value,
          errorMessage: coreRes.errorMessage,
          meta: this.makeMeta(
            cached.revision,
            new Date(cached.fetchedAtMs).toISOString(),
            true,
            'live-api',
          ),
        };
      }
      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage:
          coreRes.errorMessage ?? 'Unable to load player profile from Rivalz Core.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    const [
      statsRes,
      combatRes,
      playtimeRes,
      advRes,
      rankHistRes,
      eloHistRes,
      teamHistRes,
      recordsRes,
      analyticsRes,
      compRes,
      rivalriesRes,
      policyRes,
    ] = await Promise.allSettled([
      this.fetchRawJson(RIVALZ_API_PATHS.playerStatistics(uuid, 500, 0)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerCombat(uuid, 25, 0)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerPlaytime(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerAdvancements(uuid, 200, 0)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerRankHistory(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerEloHistory(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerTeamHistory(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerRecords(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerAnalytics(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerCompetitive(uuid)),
      this.fetchRawJson(RIVALZ_API_PATHS.playerRivalries(uuid)),
      this.getCompetitivePolicy(),
    ]);

    const unwrap = (r: PromiseSettledResult<{ ok: boolean; data: unknown }>) =>
      r.status === 'fulfilled' && r.value.ok ? r.value.data : undefined;

    const competitiveEngineEnabled =
      policyRes.status === 'fulfilled' && policyRes.value.ok
        ? policyRes.value.data?.competitiveEngineEnabled
        : false;

    const assembled = assemblePlayerProfileFromEndpoints({
      core: coreRes.data,
      statistics: unwrap(statsRes),
      combat: unwrap(combatRes),
      playtime: unwrap(playtimeRes),
      advancements: unwrap(advRes),
      rankHistory: unwrap(rankHistRes),
      eloHistory: unwrap(eloHistRes),
      teamHistory: unwrap(teamHistRes),
      records: unwrap(recordsRes),
      analytics: unwrap(analyticsRes),
      competitive: unwrap(compRes),
      rivalries: unwrap(rivalriesRes),
      competitiveEngineEnabled,
    });

    if (!assembled) {
      return {
        ok: false,
        status: 'error',
        data: null,
        errorMessage: 'Player payload could not be parsed cleanly.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    const rev = ++this.lastKnownRevision;
    const now = Date.now();
    this.cache.set(cacheKey, {
      value: assembled,
      fetchedAtMs: now,
      revision: rev,
    });
    this.cache.set(`player-full:${uuid.toLowerCase()}`, {
      value: assembled,
      fetchedAtMs: now,
      revision: rev,
    });

      return {
        ok: true,
        status: 'ready',
        data: assembled,
        errorMessage: null,
        meta: this.makeMeta(rev, new Date(now).toISOString(), false, 'live-api'),
      };
    };

    const sharedPromise = runProfileFetch().finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, sharedPromise);
    return this.raceWithAbortSignal(sharedPromise, signal);
  }

  public async getEncounterDetail(
    encounterId: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<CombatEncounterDetail>> {
    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        const fixture = m.getFixtureEncounterDetail(encounterId);
        if (fixture) {
          return {
            ok: true,
            status: 'ready',
            data: fixture,
            errorMessage: null,
            meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
          };
        }
      }
    }

    void signal;
    return {
      ok: false,
      status: 'not_found',
      data: null,
      errorMessage:
        'Individual encounter inspection requires an encounter recorded inside player or team combat history.',
      meta: this.makeMeta(
        this.lastKnownRevision,
        new Date().toISOString(),
        false,
        'live-api',
      ),
    };
  }

  public async getTeamProfile(
    teamId: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<TeamProfileFull>> {
    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        const fixture = m.getFixtureTeamProfile(teamId);
        if (fixture) {
          return {
            ok: true,
            status: 'ready',
            data: fixture,
            errorMessage: null,
            meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
          };
        }
        return {
          ok: false,
          status: 'not_found',
          data: null,
          errorMessage: 'Team not found in isolated development fixtures.',
          meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
        };
      }
    }

    const cacheKey = `team-full:${teamId.toLowerCase()}`;
    const cached = this.cache.get(cacheKey) as
      | CacheEntry<TeamProfileFull>
      | undefined;
    if (
      !bypassCache &&
      cached &&
      Date.now() - cached.fetchedAtMs < RIVALZ_CORE_CONFIG.cacheTtlMs
    ) {
      return {
        ok: true,
        status: 'ready',
        data: cached.value,
        errorMessage: null,
        meta: this.makeMeta(
          cached.revision,
          new Date(cached.fetchedAtMs).toISOString(),
          false,
          'live-api',
        ),
      };
    }

    const existingTeamFlight = this.inFlight.get(cacheKey) as
      | Promise<ApiResult<TeamProfileFull>>
      | undefined;
    if (existingTeamFlight) {
      return this.raceWithAbortSignal(existingTeamFlight, signal);
    }

    const runTeamFetch = async (): Promise<ApiResult<TeamProfileFull>> => {
      const coreRes = await this.fetchRawJson(RIVALZ_API_PATHS.teamProfile(teamId));
      if (coreRes.status === 404) {
        return {
          ok: false,
          status: 'not_found',
          data: null,
          errorMessage: `Team "${teamId}" was not found.`,
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'live-api',
          ),
        };
      }
      if (!coreRes.ok) {
        if (cached) {
          return {
            ok: true,
            status: 'stale',
            data: cached.value,
            errorMessage: coreRes.errorMessage,
            meta: this.makeMeta(
              cached.revision,
              new Date(cached.fetchedAtMs).toISOString(),
              true,
              'live-api',
            ),
          };
        }
        return {
          ok: false,
          status: 'unavailable',
          data: null,
          errorMessage: coreRes.errorMessage ?? 'Unable to load team profile.',
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'unavailable',
          ),
        };
      }

      const [
        membersRes,
        statsRes,
        combatRes,
        eloHistRes,
        mhRes,
        rivalriesRes,
        analyticsRes,
        compRes,
      ] = await Promise.allSettled([
        this.fetchRawJson(RIVALZ_API_PATHS.teamMembers(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamStatistics(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamCombat(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamEloHistory(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamMembershipHistory(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamRivalries(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamAnalytics(teamId)),
        this.fetchRawJson(RIVALZ_API_PATHS.teamCompetitive(teamId)),
      ]);

      const unwrap = (r: PromiseSettledResult<{ ok: boolean; data: unknown }>) =>
        r.status === 'fulfilled' && r.value.ok ? r.value.data : undefined;

      const assembled = assembleTeamProfileFromEndpoints({
        core: coreRes.data,
        members: unwrap(membersRes),
        statistics: unwrap(statsRes),
        combat: unwrap(combatRes),
        eloHistory: unwrap(eloHistRes),
        membershipHistory: unwrap(mhRes),
        rivalries: unwrap(rivalriesRes),
        analytics: unwrap(analyticsRes),
        competitive: unwrap(compRes),
      });

      if (!assembled) {
        return {
          ok: false,
          status: 'error',
          data: null,
          errorMessage: 'Team payload failed validation.',
          meta: this.makeMeta(
            this.lastKnownRevision,
            new Date().toISOString(),
            false,
            'unavailable',
          ),
        };
      }

      const rev = ++this.lastKnownRevision;
      const now = Date.now();
      this.cache.set(cacheKey, {
        value: assembled,
        fetchedAtMs: now,
        revision: rev,
      });

      return {
        ok: true,
        status: 'ready',
        data: assembled,
        errorMessage: null,
        meta: this.makeMeta(rev, new Date(now).toISOString(), false, 'live-api'),
      };
    };

    const sharedTeamPromise = runTeamFetch().finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, sharedTeamPromise);
    return this.raceWithAbortSignal(sharedTeamPromise, signal);
  }

  /**
   * Hydrates member skin contracts (/api/v1/players/:uuid/skin) and missing
   * ELO/Ranked summary metrics with bounded concurrency so full rosters
   * (of any size) display accurate skins, capes, and tooltips cleanly.
   */
  public async enrichTeamShowcaseMembers(
    roster: TeamMemberProfileRef[],
    signal?: AbortSignal,
    maxPlayersToHydrateRatings = 24,
  ): Promise<TeamMemberProfileRef[]> {
    if (roster.length === 0) return roster;

    // Fetch up to 100 players once if multiple members lack ELO/ranked data
    const ratingIndex = new Map<
      string,
      { rating: number | null; currentRank: number | null; online: boolean }
    >();
    const needsAnyRating = roster.some(
      (m) => m.playerElo === null || m.rankedPosition === null,
    );
    if (needsAnyRating) {
      try {
        const pageRes = await this.getPlayersList('', 100, 0, signal);
        if (signal?.aborted) return roster;
        if (pageRes.ok && pageRes.data) {
          for (const item of pageRes.data.items) {
            ratingIndex.set(item.uuid.toLowerCase(), {
              rating: item.rating,
              currentRank: item.currentRank,
              online: item.online,
            });
          }
        }
      } catch {
        if (signal?.aborted) return roster;
      }
    }

    const results: TeamMemberProfileRef[] = [...roster];
    const concurrency = 4;
    let cursor = 0;

    const worker = async () => {
      while (cursor < roster.length) {
        if (signal?.aborted) return;
        const idx = cursor++;
        const member = roster[idx];
        const summary = ratingIndex.get(member.uuid.toLowerCase());
        let nextSkin = member.skin;

        try {
          const skinRes = await this.getPlayerSkin(
            member.uuid,
            member.username,
            signal,
          );
          if (signal?.aborted) return;
          if (skinRes.ok && skinRes.data) {
            nextSkin = {
              ...skinRes.data,
              username: member.username || skinRes.data.username,
            };
          }
        } catch {
          if (signal?.aborted) return;
        }

        let nextElo = member.playerElo ?? summary?.rating ?? null;
        let nextRank = member.rankedPosition ?? summary?.currentRank ?? null;

        // If player was outside first 100 directory page and still missing stats,
        // inspect individual profile core cleanly within budget.
        if (
          idx < maxPlayersToHydrateRatings &&
          !summary &&
          nextElo === null &&
          nextRank === null &&
          member.uuid
        ) {
          try {
            const core = await this.fetchRawJson(
              RIVALZ_API_PATHS.playerProfile(member.uuid),
              signal,
            );
            if (signal?.aborted) return;
            if (core.ok && core.data && typeof core.data === 'object') {
              const obj = core.data as Record<string, unknown>;
              const eloObj =
                obj.elo && typeof obj.elo === 'object'
                  ? (obj.elo as Record<string, unknown>)
                  : null;
              const rankedObj =
                obj.rankedSmp && typeof obj.rankedSmp === 'object'
                  ? (obj.rankedSmp as Record<string, unknown>)
                  : null;
              if (eloObj && typeof eloObj.rating === 'number') {
                nextElo = eloObj.rating;
              }
              if (rankedObj && typeof rankedObj.currentRank === 'number') {
                nextRank = rankedObj.currentRank;
              }
            }
          } catch {
            if (signal?.aborted) return;
          }
        }

        results[idx] = {
          ...member,
          skin: nextSkin,
          playerElo: nextElo,
          rankedPosition: nextRank,
        };
      }
    };

    const workers = Array.from(
      { length: Math.min(concurrency, roster.length) },
      () => worker(),
    );
    await Promise.all(workers);
    return results;
  }

  public async comparePlayers(
    leftId: string,
    rightId: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<PlayerComparisonBundle>> {
    const cleanLeft = sanitizeIdentifier(leftId);
    const cleanRight = sanitizeIdentifier(rightId);
    if (!cleanLeft || !cleanRight || cleanLeft.toLowerCase() === cleanRight.toLowerCase()) {
      return {
        ok: false,
        status: 'error',
        data: null,
        errorMessage: 'Select two distinct valid players to compare.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }

    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        const fixture = m.getFixturePlayerComparison(cleanLeft, cleanRight);
        if (fixture) {
          return {
            ok: true,
            status: 'ready',
            data: fixture,
            errorMessage: null,
            meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
          };
        }
      }
    }

    const [uuidA, uuidB] = await Promise.all([
      this.resolvePlayerUuid(cleanLeft, signal),
      this.resolvePlayerUuid(cleanRight, signal),
    ]);

    if (!uuidA || !uuidB) {
      return {
        ok: false,
        status: 'not_found',
        data: null,
        errorMessage: 'One or both selected players could not be found.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }

    if (uuidA.toLowerCase() === uuidB.toLowerCase()) {
      return {
        ok: false,
        status: 'error',
        data: null,
        errorMessage: 'Cannot compare a player against themselves.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }

    const [cmpRaw, leftProf, rightProf] = await Promise.all([
      this.fetchRawJson(RIVALZ_API_PATHS.comparePlayers(uuidA, uuidB), signal),
      this.getPlayerProfile(uuidA, signal),
      this.getPlayerProfile(uuidB, signal),
    ]);

    if (signal?.aborted) {
      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage: 'Aborted',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    if (!leftProf.data || !rightProf.data) {
      return {
        ok: false,
        status: leftProf.status === 'not_found' || rightProf.status === 'not_found'
          ? 'not_found'
          : 'unavailable',
        data: null,
        errorMessage:
          leftProf.errorMessage ||
          rightProf.errorMessage ||
          'Unable to load player profiles for comparison.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    const r =
      cmpRaw.ok && cmpRaw.data && typeof cmpRaw.data === 'object'
        ? (cmpRaw.data as Record<string, unknown>)
        : {};
    const playerAObj = (r.playerA as Record<string, unknown>) || {};
    const playerBObj = (r.playerB as Record<string, unknown>) || {};

    // Collect verified shared encounters returned either directly by /comparisons/players
    // or present in both verified combat histories matching opponentUuid.
    const rawSharedEnc = Array.isArray(r.recentEncounters)
      ? r.recentEncounters
      : Array.isArray(r.sharedEncounters)
        ? r.sharedEncounters
        : [];
    const parsedFromCmp = rawSharedEnc
      .map(validateEncounterSummary)
      .filter((e): e is CombatEncounterSummary => e !== null);

    const encMap = new Map<string, CombatEncounterSummary>();
    for (const enc of parsedFromCmp) {
      encMap.set(enc.id, enc);
    }
    for (const enc of leftProf.data.combat.recentEncounters) {
      if (
        enc.opponentUuid &&
        enc.opponentUuid.toLowerCase() === uuidB.toLowerCase() &&
        !encMap.has(enc.id)
      ) {
        encMap.set(enc.id, enc);
      }
    }
    for (const enc of rightProf.data.combat.recentEncounters) {
      if (
        enc.opponentUuid &&
        enc.opponentUuid.toLowerCase() === uuidA.toLowerCase() &&
        !encMap.has(enc.id)
      ) {
        // Flip outcome perspective so left=win/loss matches left player consistently
        const flippedOutcome =
          enc.outcome === 'victory'
            ? 'defeat'
            : enc.outcome === 'defeat'
              ? 'victory'
              : 'draw';
        encMap.set(enc.id, {
          ...enc,
          outcome: flippedOutcome,
          opponentUuid: rightProf.data.uuid,
          opponentUsername: rightProf.data.username,
          opponentSkin: rightProf.data.skin,
        });
      }
    }

    const recentEncounters = Array.from(encMap.values()).sort(
      (a, b) => Date.parse(b.occurredAtIso) - Date.parse(a.occurredAtIso),
    );

    const rivalryFromLeft = leftProf.data.rivalries.find(
      (riv) => riv.opponentId.toLowerCase() === uuidB.toLowerCase(),
    );

    const totalEncounters = Number.isFinite(Number(r.totalSharedEncounters))
      ? Math.max(0, Number(r.totalSharedEncounters))
      : rivalryFromLeft?.totalEncounters ?? recentEncounters.length;
    const leftVictories = Number.isFinite(Number(playerAObj.headToHeadWins))
      ? Math.max(0, Number(playerAObj.headToHeadWins))
      : rivalryFromLeft?.victories ??
        recentEncounters.filter((e) => e.outcome === 'victory').length;
    const rightVictories = Number.isFinite(Number(playerBObj.headToHeadWins))
      ? Math.max(0, Number(playerBObj.headToHeadWins))
      : rivalryFromLeft?.defeats ??
        recentEncounters.filter((e) => e.outcome === 'defeat').length;
    const lastEncounterIso =
      (typeof r.lastEncounterIso === 'string' && r.lastEncounterIso) ||
      (typeof r.lastEncounterAt === 'string' && r.lastEncounterAt) ||
      recentEncounters[0]?.occurredAtIso ||
      rivalryFromLeft?.lastEncounterIso ||
      null;

    return {
      ok: true,
      status: 'ready',
      data: {
        left: leftProf.data,
        right: rightProf.data,
        headToHead: {
          totalEncounters,
          leftVictories,
          rightVictories,
          draws: Math.max(0, totalEncounters - leftVictories - rightVictories),
          lastEncounterIso,
          recentEncounters,
        },
      },
      errorMessage: null,
      meta: this.makeMeta(
        ++this.lastKnownRevision,
        new Date().toISOString(),
        false,
        'live-api',
      ),
    };
  }

  public async compareTeams(
    leftId: string,
    rightId: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<TeamComparisonBundle>> {
    const cleanLeft = sanitizeIdentifier(leftId);
    const cleanRight = sanitizeIdentifier(rightId);
    if (!cleanLeft || !cleanRight || cleanLeft.toLowerCase() === cleanRight.toLowerCase()) {
      return {
        ok: false,
        status: 'error',
        data: null,
        errorMessage: 'Select two distinct valid teams to compare.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }

    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        const fixture = m.getFixtureTeamComparison(cleanLeft, cleanRight);
        if (fixture) {
          return {
            ok: true,
            status: 'ready',
            data: fixture,
            errorMessage: null,
            meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
          };
        }
      }
    }

    const [cmpRaw, leftTeam, rightTeam] = await Promise.all([
      this.fetchRawJson(RIVALZ_API_PATHS.compareTeams(cleanLeft, cleanRight), signal),
      this.getTeamProfile(cleanLeft, signal),
      this.getTeamProfile(cleanRight, signal),
    ]);

    if (signal?.aborted) {
      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage: 'Aborted',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    if (!leftTeam.data || !rightTeam.data) {
      return {
        ok: false,
        status: 'not_found',
        data: null,
        errorMessage:
          leftTeam.errorMessage ||
          rightTeam.errorMessage ||
          'One or both selected teams were not found.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }

    const r =
      cmpRaw.ok && cmpRaw.data && typeof cmpRaw.data === 'object'
        ? (cmpRaw.data as Record<string, unknown>)
        : {};
    const teamAObj = (r.teamA as Record<string, unknown>) || {};
    const teamBObj = (r.teamB as Record<string, unknown>) || {};

    const rawSharedEnc = Array.isArray(r.recentEncounters)
      ? r.recentEncounters
      : Array.isArray(r.sharedEncounters)
        ? r.sharedEncounters
        : [];
    const parsedFromCmp = rawSharedEnc
      .map(validateEncounterSummary)
      .filter((e): e is CombatEncounterSummary => e !== null);

    // Also inspect any shared encounters across both teams' verified recentEncounters lists by ID
    const rightEncById = new Map(
      rightTeam.data.recentEncounters.map((enc) => [enc.id, enc] as const),
    );
    const encMap = new Map<string, CombatEncounterSummary>(
      parsedFromCmp.map((e) => [e.id, e]),
    );
    for (const enc of leftTeam.data.recentEncounters) {
      if (rightEncById.has(enc.id) && !encMap.has(enc.id)) {
        encMap.set(enc.id, enc);
      }
    }

    const recentEncounters = Array.from(encMap.values()).sort(
      (a, b) => Date.parse(b.occurredAtIso) - Date.parse(a.occurredAtIso),
    );

    const rivalryFromLeft = leftTeam.data.rivalries.find(
      (riv) => riv.opponentId.toLowerCase() === rightTeam.data!.id.toLowerCase(),
    );

    const totalEncounters = Number.isFinite(Number(r.totalSharedEncounters))
      ? Math.max(0, Number(r.totalSharedEncounters))
      : rivalryFromLeft?.totalEncounters ?? recentEncounters.length;
    const leftVictories = Number.isFinite(Number(teamAObj.headToHeadWins))
      ? Math.max(0, Number(teamAObj.headToHeadWins))
      : rivalryFromLeft?.victories ??
        recentEncounters.filter((e) => e.outcome === 'victory').length;
    const rightVictories = Number.isFinite(Number(teamBObj.headToHeadWins))
      ? Math.max(0, Number(teamBObj.headToHeadWins))
      : rivalryFromLeft?.defeats ??
        recentEncounters.filter((e) => e.outcome === 'defeat').length;
    const lastEncounterIso =
      (typeof r.lastEncounterIso === 'string' && r.lastEncounterIso) ||
      (typeof r.lastEncounterAt === 'string' && r.lastEncounterAt) ||
      recentEncounters[0]?.occurredAtIso ||
      rivalryFromLeft?.lastEncounterIso ||
      null;

    return {
      ok: true,
      status: 'ready',
      data: {
        left: leftTeam.data,
        right: rightTeam.data,
        headToHead: {
          totalEncounters,
          leftVictories,
          rightVictories,
          draws: Math.max(0, totalEncounters - leftVictories - rightVictories),
          lastEncounterIso,
          recentEncounters,
        },
      },
      errorMessage: null,
      meta: this.makeMeta(
        ++this.lastKnownRevision,
        new Date().toISOString(),
        false,
        'live-api',
      ),
    };
  }

  public async getHallOfFameBundle(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<HallOfFameBundle>> {
    return this.fetchWithRetry(
      'hall-of-fame:bundle',
      RIVALZ_API_PATHS.hallOfFame,
      validateHallOfFameBundle,
      {
        signal,
        bypassCache,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m
            ? { entries: m.FIXTURE_HALL_OF_FAME, emptyCategories: [] }
            : null;
        },
      },
    );
  }

  public async getHallOfFame(
    signal?: AbortSignal,
  ): Promise<ApiResult<HallOfFameEntry[]>> {
    const res = await this.getHallOfFameBundle(signal);
    return {
      ...res,
      data: res.data ? res.data.entries : null,
    };
  }

  public async searchGlobal(
    query: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<GlobalSearchResults>> {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        ok: true,
        status: 'ready',
        data: { query: '', players: [], teams: [] },
        errorMessage: null,
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          isDevFixturesAllowed() ? 'isolated-dev-fixture' : 'live-api',
        ),
      };
    }

    if (import.meta.env.DEV && isDevFixturesAllowed()) {
      const m = await this.getDevFixturesModule();
      if (m) {
        return {
          ok: true,
          status: 'ready',
          data: m.searchFixtureEntities(trimmed),
          errorMessage: null,
          meta: this.makeMeta(100, new Date().toISOString(), false, 'isolated-dev-fixture'),
        };
      }
    }

    const [playersRes, teamsRes] = await Promise.allSettled([
      this.getPlayersList(trimmed, 12, 0, signal),
      this.getTeamsList(trimmed, true, 12, 0, signal),
    ]);

    const playersData =
      playersRes.status === 'fulfilled' && playersRes.value.ok
        ? playersRes.value.data
        : null;
    const teamsData =
      teamsRes.status === 'fulfilled' && teamsRes.value.ok
        ? teamsRes.value.data
        : null;

    if (!playersData && !teamsData) {
      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage: 'Search is unavailable while Rivalz Core API is offline.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }

    return {
      ok: true,
      status: 'ready',
      data: validateSearchResultsFromPages(trimmed, playersData, teamsData),
      errorMessage: null,
      meta: this.makeMeta(
        ++this.lastKnownRevision,
        new Date().toISOString(),
        false,
        'live-api',
      ),
    };
  }

  public async getServerHistory(
    hours = 24,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<ServerHistoryPoint[]>> {
    return this.fetchWithRetry(
      `server:history:${hours}`,
      RIVALZ_API_PATHS.serverHistory(hours),
      validateServerHistoryPoints,
      { signal, bypassCache, ttlMs: 30_000 },
    );
  }

  public async getGlobalActivity(
    category = 'all',
    limit = 50,
    offset = 0,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<GlobalActivityItem[]>> {
    return this.fetchWithRetry(
      `activity:${category}:${limit}:${offset}`,
      RIVALZ_API_PATHS.activityFeed(category, limit, offset),
      validateGlobalActivityItems,
      { signal, bypassCache, ttlMs: 12_000 },
    );
  }

  public async getEvents(
    status?: string,
    limit = 40,
    offset = 0,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<RivalzEventsPage>> {
    return this.fetchWithRetry(
      `events:list:${status || 'all'}:${limit}:${offset}`,
      RIVALZ_API_PATHS.events(status, limit, offset),
      validateEventsPage,
      { signal, bypassCache, ttlMs: 15_000 },
    );
  }

  public async getEventDetail(
    eventId: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<RivalzEventDetail>> {
    const cleanId = sanitizeIdentifier(eventId);
    if (!cleanId) {
      return {
        ok: false,
        status: 'not_found',
        data: null,
        errorMessage: 'Invalid event identifier.',
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'unavailable',
        ),
      };
    }
    return this.fetchWithRetry(
      `events:detail:${cleanId}`,
      RIVALZ_API_PATHS.eventDetail(cleanId),
      validateEventDetail,
      { signal, bypassCache, ttlMs: 15_000 },
    );
  }

  public invalidateDiscordCaches(channelId?: string): void {
    if (!channelId) {
      this.invalidateCache('discord:');
      return;
    }
    this.invalidateCache(`discord:messages:${channelId}`);
    this.invalidateCache(`discord:pins:${channelId}`);
    this.invalidateCache(`discord:channel:${channelId}`);
    this.invalidateCache('discord:search:');
  }

  public async getDiscordStatus(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<DiscordSyncStatus>> {
    return this.fetchWithRetry(
      'discord:status',
      RIVALZ_API_PATHS.discord.status,
      validateDiscordSyncStatus,
      { signal, bypassCache, ttlMs: 15_000 },
    );
  }

  public async getDiscordChannels(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<DiscordChannelSummary[]>> {
    return this.fetchWithRetry(
      'discord:channels',
      RIVALZ_API_PATHS.discord.channels,
      validateDiscordChannelsList,
      { signal, bypassCache, ttlMs: 20_000 },
    );
  }

  public async getDiscordChannel(
    channelId: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<DiscordChannelSummary>> {
    const cleanId =
      sanitizeDiscordSnowflake(channelId) ||
      OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId;
    return this.fetchWithRetry(
      `discord:channel:${cleanId}`,
      RIVALZ_API_PATHS.discord.channel(cleanId),
      validateDiscordChannelSummary,
      { signal, bypassCache, ttlMs: 20_000 },
    );
  }

  public async getDiscordChannelMessages(
    channelId: string,
    before?: string | null,
    limit = 50,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<DiscordMessagePage>> {
    const cleanId =
      sanitizeDiscordSnowflake(channelId) ||
      OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId;
    const cleanBefore = before ? sanitizeDiscordSnowflake(before) || null : null;
    return this.fetchWithRetry(
      `discord:messages:${cleanId}:${cleanBefore ?? 'latest'}:${limit}`,
      RIVALZ_API_PATHS.discord.channelMessages(cleanId, cleanBefore, limit),
      validateDiscordMessagePage,
      { signal, bypassCache, ttlMs: 10_000 },
    );
  }

  public async getDiscordChannelPins(
    channelId: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<DiscordMessage[]>> {
    const cleanId =
      sanitizeDiscordSnowflake(channelId) ||
      OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId;
    return this.fetchWithRetry(
      `discord:pins:${cleanId}`,
      RIVALZ_API_PATHS.discord.channelPins(cleanId),
      (raw) => {
        const page = validateDiscordMessagePage(
          Array.isArray(raw) ? { messages: raw } : raw,
        );
        return page ? page.messages : null;
      },
      { signal, bypassCache, ttlMs: 15_000 },
    );
  }

  public async searchDiscordMessages(
    query: string,
    channelId?: string | null,
    limit = 30,
    signal?: AbortSignal,
  ): Promise<ApiResult<DiscordMessage[]>> {
    const cleaned = query.trim();
    if (!cleaned) {
      return {
        ok: true,
        status: 'ready',
        data: [],
        errorMessage: null,
        meta: this.makeMeta(
          this.lastKnownRevision,
          new Date().toISOString(),
          false,
          'live-api',
        ),
      };
    }
    const cleanChannel = channelId ? sanitizeDiscordSnowflake(channelId) || null : null;
    return this.fetchWithRetry(
      `discord:search:${cleanChannel ?? 'all'}:${cleaned.toLowerCase()}:${limit}`,
      RIVALZ_API_PATHS.discord.search(cleaned, cleanChannel, limit),
      (raw) => {
        if (Array.isArray(raw)) {
          return raw
            .map(validateDiscordMessage)
            .filter((m): m is DiscordMessage => m !== null);
        }
        const page = validateDiscordMessagePage(raw);
        return page ? page.messages : null;
      },
      { signal, ttlMs: 10_000 },
    );
  }
}

export const rivalzApiClient = new RivalzApiClient();

