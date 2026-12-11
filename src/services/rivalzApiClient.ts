import type {
  ApiResult,
  CombatEncounterDetail,
  CompetitiveConfigSnapshot,
  GlobalSearchResults,
  HallOfFameEntry,
  LeaderboardCategory,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  LiveServerTelemetry,
  MinecraftStatRegistryEntry,
  PlayerComparisonBundle,
  PlayerProfileFull,
  TeamComparisonBundle,
  TeamProfileFull,
} from '../types/rivalzCore';
import {
  RIVALZ_API_PATHS,
  RIVALZ_CORE_CONFIG,
  isDevFixturesAllowed,
} from './rivalzContractConfig';
import {
  validateCompetitiveConfig,
  validateEncounterDetail,
  validateHallOfFame,
  validateLeaderboardPlayers,
  validateLeaderboardTeams,
  validatePlayerProfile,
  validateSearchResults,
  validateServerTelemetry,
  validateStatisticsRegistry,
  validateTeamProfile,
} from './rivalzValidators';

interface CacheEntry<T> {
  value: T;
  fetchedAtMs: number;
  revision: number;
}

class RivalzApiClient {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<ApiResult<unknown>>>();
  private lastKnownRevision = 0;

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

  private async getDevFixturesModule() {
    if (!import.meta.env.DEV || !isDevFixturesAllowed()) return null;
    return import('../dev/isolatedFixtures');
  }

  private async fetchWithRetry<T>(
    cacheKey: string,
    path: string,
    validator: (raw: unknown) => T | null,
    options?: {
      signal?: AbortSignal;
      bypassCache?: boolean;
      devFixtureResolver?: () => Promise<T | null>;
    },
  ): Promise<ApiResult<T>> {
    // Explicit isolated development fixture mode (completely stripped from production bundles)
    if (import.meta.env.DEV && isDevFixturesAllowed() && options?.devFixtureResolver) {
      const fixture = await options.devFixtureResolver();
      if (fixture !== null) {
        this.lastKnownRevision = Math.max(this.lastKnownRevision, 100);
        return {
          ok: true,
          status: 'ready',
          data: fixture,
          errorMessage: null,
          meta: {
            revision: this.lastKnownRevision,
            syncedAtIso: new Date().toISOString(),
            stale: false,
            source: 'isolated-dev-fixture',
            contractPendingVerification: !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
          },
        };
      }
      return {
        ok: false,
        status: 'not_found',
        data: null,
        errorMessage: 'Record not found in isolated development fixtures.',
        meta: {
          revision: this.lastKnownRevision,
          syncedAtIso: new Date().toISOString(),
          stale: false,
          source: 'isolated-dev-fixture',
          contractPendingVerification: !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
        },
      };
    }

    const now = Date.now();
    const cached = this.cache.get(cacheKey) as CacheEntry<T> | undefined;
    if (
      !options?.bypassCache &&
      cached &&
      now - cached.fetchedAtMs < RIVALZ_CORE_CONFIG.cacheTtlMs
    ) {
      return {
        ok: true,
        status: 'ready',
        data: cached.value,
        errorMessage: null,
        meta: {
          revision: cached.revision,
          syncedAtIso: new Date(cached.fetchedAtMs).toISOString(),
          stale: false,
          source: 'live-api',
          contractPendingVerification: !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
        },
      };
    }

    // Deduplicate concurrent identical requests when no custom abort signal isolates them
    if (!options?.signal) {
      const existing = this.inFlight.get(cacheKey) as
        | Promise<ApiResult<T>>
        | undefined;
      if (existing) return existing;
    }

    const runRequest = async (): Promise<ApiResult<T>> => {
      const url = `${RIVALZ_CORE_CONFIG.apiBaseUrl}${path}`;
      let lastError = 'Rivalz Core API is currently unavailable.';

      for (let attempt = 0; attempt <= RIVALZ_CORE_CONFIG.maxRetries; attempt++) {
        if (options?.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const timeoutCtrl = new AbortController();
        const timer = window.setTimeout(
          () => timeoutCtrl.abort(),
          RIVALZ_CORE_CONFIG.requestTimeoutMs,
        );

        const onExternalAbort = () => timeoutCtrl.abort();
        options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

        try {
          const response = await fetch(url, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
            },
            signal: timeoutCtrl.signal,
          });
          window.clearTimeout(timer);
          options?.signal?.removeEventListener('abort', onExternalAbort);

          if (response.status === 404) {
            return {
              ok: false,
              status: 'not_found',
              data: null,
              errorMessage: 'Requested record was not found.',
              meta: {
                revision: this.lastKnownRevision,
                syncedAtIso: new Date().toISOString(),
                stale: false,
                source: 'unavailable',
                contractPendingVerification:
                  !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
              },
            };
          }

          if (!response.ok) {
            lastError = `Backend responded with HTTP ${response.status}.`;
            if (response.status >= 400 && response.status < 500) {
              break;
            }
          } else {
            const json: unknown = await response.json();
            const envelope =
              json &&
              typeof json === 'object' &&
              'data' in json &&
              'revision' in json
                ? (json as { data: unknown; revision?: number; syncedAtIso?: string })
                : { data: json };

            const validated = validator(envelope.data);
            if (validated === null) {
              lastError = 'Backend payload failed runtime schema validation.';
              break;
            }

            const rev =
              typeof envelope.revision === 'number' &&
              Number.isFinite(envelope.revision)
                ? envelope.revision
                : this.lastKnownRevision + 1;
            this.lastKnownRevision = Math.max(this.lastKnownRevision, rev);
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
              meta: {
                revision: rev,
                syncedAtIso:
                  typeof envelope.syncedAtIso === 'string'
                    ? envelope.syncedAtIso
                    : new Date(fetchedAtMs).toISOString(),
                stale: false,
                source: 'live-api',
                contractPendingVerification:
                  !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
              },
            };
          }
        } catch (err) {
          window.clearTimeout(timer);
          options?.signal?.removeEventListener('abort', onExternalAbort);
          if (err instanceof DOMException && err.name === 'AbortError') {
            if (options?.signal?.aborted) throw err;
            lastError = 'Request timed out contacting Rivalz Core API.';
          } else {
            lastError =
              'Live Rivalz Core backend is unreachable or awaiting deployment.';
          }
        }

        if (attempt < RIVALZ_CORE_CONFIG.maxRetries) {
          const delayMs = 280 * Math.pow(2, attempt);
          await new Promise<void>((r) => window.setTimeout(r, delayMs));
        }
      }

      // Return stale cached response if available within safety bounds
      if (cached) {
        return {
          ok: true,
          status: 'stale',
          data: cached.value,
          errorMessage: lastError,
          meta: {
            revision: cached.revision,
            syncedAtIso: new Date(cached.fetchedAtMs).toISOString(),
            stale: true,
            source: 'live-api',
            contractPendingVerification:
              !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
          },
        };
      }

      return {
        ok: false,
        status: 'unavailable',
        data: null,
        errorMessage: lastError,
        meta: {
          revision: this.lastKnownRevision,
          syncedAtIso: new Date().toISOString(),
          stale: false,
          source: 'unavailable',
          contractPendingVerification:
            !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
        },
      };
    };

    const promise = runRequest().finally(() => {
      if (!options?.signal) {
        this.inFlight.delete(cacheKey);
      }
    });

    if (!options?.signal) {
      this.inFlight.set(cacheKey, promise as Promise<ApiResult<unknown>>);
    }

    return promise;
  }

  public async getServerStatus(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LiveServerTelemetry>> {
    return this.fetchWithRetry(
      'status',
      RIVALZ_API_PATHS.healthAndStatus,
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

  public async getCompetitiveConfig(
    signal?: AbortSignal,
  ): Promise<ApiResult<CompetitiveConfigSnapshot>> {
    return this.fetchWithRetry(
      'competitive-config',
      RIVALZ_API_PATHS.competitiveConfig,
      validateCompetitiveConfig,
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.FIXTURE_COMPETITIVE_CONFIG : null;
        },
      },
    );
  }

  public async getStatisticsRegistry(
    signal?: AbortSignal,
  ): Promise<ApiResult<MinecraftStatRegistryEntry[]>> {
    return this.fetchWithRetry(
      'stats-registry',
      RIVALZ_API_PATHS.statisticsRegistry,
      validateStatisticsRegistry,
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.FIXTURE_STATS_REGISTRY : null;
        },
      },
    );
  }

  public async getPlayerLeaderboard(
    category: Exclude<LeaderboardCategory, 'team_elo'>,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LeaderboardPlayerEntry[]>> {
    return this.fetchWithRetry(
      `lb:${category}`,
      RIVALZ_API_PATHS.leaderboards(category),
      validateLeaderboardPlayers,
      {
        signal,
        bypassCache,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.getFixturePlayerLeaderboard(category) : null;
        },
      },
    );
  }

  public async getTeamLeaderboard(
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<LeaderboardTeamEntry[]>> {
    return this.fetchWithRetry(
      'lb:team_elo',
      RIVALZ_API_PATHS.leaderboards('team_elo'),
      validateLeaderboardTeams,
      {
        signal,
        bypassCache,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.FIXTURE_TEAM_LEADERBOARD : null;
        },
      },
    );
  }

  public async getPlayerProfile(
    identifier: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<PlayerProfileFull>> {
    return this.fetchWithRetry(
      `player:${identifier.toLowerCase()}`,
      RIVALZ_API_PATHS.playerProfile(identifier),
      validatePlayerProfile,
      {
        signal,
        bypassCache,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.getFixturePlayerProfile(identifier) : null;
        },
      },
    );
  }

  public async getEncounterDetail(
    encounterId: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<CombatEncounterDetail>> {
    return this.fetchWithRetry(
      `encounter:${encounterId}`,
      RIVALZ_API_PATHS.encounterDetail(encounterId),
      validateEncounterDetail,
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.getFixtureEncounterDetail(encounterId) : null;
        },
      },
    );
  }

  public async getTeamProfile(
    teamId: string,
    signal?: AbortSignal,
    bypassCache = false,
  ): Promise<ApiResult<TeamProfileFull>> {
    return this.fetchWithRetry(
      `team:${teamId.toLowerCase()}`,
      RIVALZ_API_PATHS.teamProfile(teamId),
      validateTeamProfile,
      {
        signal,
        bypassCache,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.getFixtureTeamProfile(teamId) : null;
        },
      },
    );
  }

  public async comparePlayers(
    leftId: string,
    rightId: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<PlayerComparisonBundle>> {
    return this.fetchWithRetry(
      `cmp-p:${leftId.toLowerCase()}:${rightId.toLowerCase()}`,
      RIVALZ_API_PATHS.comparePlayers(leftId, rightId),
      (raw): PlayerComparisonBundle | null => {
        if (!raw || typeof raw !== 'object') return null;
        const r = raw as Record<string, unknown>;
        const left = validatePlayerProfile(r.left);
        const right = validatePlayerProfile(r.right);
        if (!left || !right) return null;
        const h2h = (r.headToHead as Record<string, unknown>) || {};
        return {
          left,
          right,
          headToHead: {
            totalEncounters: Number(h2h.totalEncounters ?? 0),
            leftVictories: Number(h2h.leftVictories ?? 0),
            rightVictories: Number(h2h.rightVictories ?? 0),
            draws: Number(h2h.draws ?? 0),
            lastEncounterIso:
              typeof h2h.lastEncounterIso === 'string'
                ? h2h.lastEncounterIso
                : null,
            recentEncounters: [],
          },
        };
      },
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.getFixturePlayerComparison(leftId, rightId) : null;
        },
      },
    );
  }

  public async compareTeams(
    leftId: string,
    rightId: string,
    signal?: AbortSignal,
  ): Promise<ApiResult<TeamComparisonBundle>> {
    return this.fetchWithRetry(
      `cmp-t:${leftId.toLowerCase()}:${rightId.toLowerCase()}`,
      RIVALZ_API_PATHS.compareTeams(leftId, rightId),
      (raw): TeamComparisonBundle | null => {
        if (!raw || typeof raw !== 'object') return null;
        const r = raw as Record<string, unknown>;
        const left = validateTeamProfile(r.left);
        const right = validateTeamProfile(r.right);
        if (!left || !right) return null;
        const h2h = (r.headToHead as Record<string, unknown>) || {};
        return {
          left,
          right,
          headToHead: {
            totalEncounters: Number(h2h.totalEncounters ?? 0),
            leftVictories: Number(h2h.leftVictories ?? 0),
            rightVictories: Number(h2h.rightVictories ?? 0),
            draws: Number(h2h.draws ?? 0),
            lastEncounterIso:
              typeof h2h.lastEncounterIso === 'string'
                ? h2h.lastEncounterIso
                : null,
            recentEncounters: [],
          },
        };
      },
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.getFixtureTeamComparison(leftId, rightId) : null;
        },
      },
    );
  }

  public async getHallOfFame(
    signal?: AbortSignal,
  ): Promise<ApiResult<HallOfFameEntry[]>> {
    return this.fetchWithRetry(
      'hall-of-fame',
      RIVALZ_API_PATHS.hallOfFame,
      validateHallOfFame,
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.FIXTURE_HALL_OF_FAME : null;
        },
      },
    );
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
        meta: {
          revision: this.lastKnownRevision,
          syncedAtIso: new Date().toISOString(),
          stale: false,
          source: isDevFixturesAllowed() ? 'isolated-dev-fixture' : 'live-api',
          contractPendingVerification:
            !RIVALZ_CORE_CONFIG.contractVerifiedFromExport,
        },
      };
    }

    return this.fetchWithRetry(
      `search:${trimmed.toLowerCase()}`,
      RIVALZ_API_PATHS.search(trimmed),
      (raw) => validateSearchResults(raw, trimmed),
      {
        signal,
        devFixtureResolver: async () => {
          const m = await this.getDevFixturesModule();
          return m ? m.searchFixtureEntities(trimmed) : null;
        },
      },
    );
  }
}

export const rivalzApiClient = new RivalzApiClient();
