import type { ServiceResponse } from '../types/services';

/**
 * Read-only contract for RankedSMPX v3.0.1 Java API:
 *   dev.mukulx.rankedsmpx.api.RankedSMP.get()
 */
export interface RankedSmpJavaApiReadMethods {
  getRank: 'getRank(UUID): int';
  hasRank: 'hasRank(UUID): boolean';
  getPlayerWithRank: 'getPlayerWithRank(int rank): UUID | null';
  getTotalRanks: 'getTotalRanks(): int';
  getRanks: 'getRanks(): Map<Integer, RankSettings>';
  getLeaderboard: 'getLeaderboard(int limit): List<RankLeaderboardRow>';
  getRankSettings: 'getRankSettings(int rank): RankSettings';
  isBlacklisted: 'isBlacklisted(UUID): boolean';
  isSeasonActive: 'isSeasonActive(): boolean';
}

export const RANKED_JAVA_API_CONTRACT: RankedSmpJavaApiReadMethods = {
  getRank: 'getRank(UUID): int',
  hasRank: 'hasRank(UUID): boolean',
  getPlayerWithRank: 'getPlayerWithRank(int rank): UUID | null',
  getTotalRanks: 'getTotalRanks(): int',
  getRanks: 'getRanks(): Map<Integer, RankSettings>',
  getLeaderboard: 'getLeaderboard(int limit): List<RankLeaderboardRow>',
  getRankSettings: 'getRankSettings(int rank): RankSettings',
  isBlacklisted: 'isBlacklisted(UUID): boolean',
  isSeasonActive: 'isSeasonActive(): boolean',
};

export interface PublicLegendEntry {
  rank: number;
  playerName: string;
  uuid?: string;
  online: boolean | null;
  hasHierarchyHammer: boolean;
  skinUrl?: string;
}

export interface RankedServerConfigSnapshot {
  totalRanks: number;
  seasonActive: boolean | null;
  experimentalRankDropEnabled: boolean;
  hidePlayersInEggLocator: boolean;
  source: 'plugin-defaults' | 'live-adapter';
}

export interface RankedPublicReadAdapter {
  getServerSnapshot(): Promise<ServiceResponse<RankedServerConfigSnapshot>>;
  getHallOfLegends(limit: number): Promise<ServiceResponse<PublicLegendEntry[]>>;
}

class UnconnectedRankedReadAdapter implements RankedPublicReadAdapter {
  async getServerSnapshot(): Promise<ServiceResponse<RankedServerConfigSnapshot>> {
    return {
      status: 'not_connected',
      data: {
        totalRanks: 30,
        seasonActive: null,
        experimentalRankDropEnabled: false,
        hidePlayersInEggLocator: false,
        source: 'plugin-defaults',
      },
      message: 'Live server connection unavailable.',
      checkedAt: null,
    };
  }

  async getHallOfLegends(
    _limit: number,
  ): Promise<ServiceResponse<PublicLegendEntry[]>> {
    return {
      status: 'not_connected',
      data: null,
      message: 'Live server leaderboard unavailable.',
      checkedAt: null,
    };
  }
}

export const rankedPublicAdapter: RankedPublicReadAdapter =
  new UnconnectedRankedReadAdapter();
