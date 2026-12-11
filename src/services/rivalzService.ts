import { BRAND_CONFIG } from '../config/brand';
import type {
  DiscordCommunityInfo,
  LeaderboardEntry,
  MinecraftServerStatus,
  ModerationRecord,
  PlayerStatistic,
  RivalzDataService,
  SecurityIncidentRecord,
  ServerAnnouncement,
  ServiceResponse,
  StaffApplicationSummary,
  SupportTicketSummary,
} from '../types/services';
import { rivalzApiClient } from './rivalzApiClient';

function notConnectedResponse<T>(message: string): ServiceResponse<T> {
  return {
    status: 'not_connected',
    data: null,
    message,
    checkedAt: null,
  };
}

class LiveBackedRivalzService implements RivalzDataService {
  async getServerStatus(): Promise<ServiceResponse<MinecraftServerStatus>> {
    const res = await rivalzApiClient.getServerStatus();
    if (!res.ok || !res.data) {
      return notConnectedResponse(
        res.errorMessage ??
          `Live status telemetry for ${BRAND_CONFIG.serverAddress} is currently unavailable.`,
      );
    }
    return {
      status: res.data.online ? 'ready' : 'offline',
      data: {
        online: res.data.online,
        address: res.data.address,
        playersOnline: res.data.playersOnline,
        playersMax: res.data.playersMax,
        version: res.data.version,
        motd: res.data.motd,
        latencyMs: res.data.mspt,
      },
      message: res.data.online ? 'Connected to Rivalz Core.' : 'Server offline.',
      checkedAt: res.meta.syncedAtIso,
    };
  }

  async getDiscordInfo(): Promise<ServiceResponse<DiscordCommunityInfo>> {
    return notConnectedResponse('Discord guild service is not connected yet.');
  }

  async getPlayerStats(
    username: string,
  ): Promise<ServiceResponse<PlayerStatistic>> {
    const res = await rivalzApiClient.getPlayerProfile(username);
    if (!res.ok || !res.data) {
      return notConnectedResponse(
        res.errorMessage ?? 'Player profile not found.',
      );
    }
    return {
      status: 'ready',
      data: {
        uuid: res.data.uuid,
        username: res.data.username,
        kills: res.data.combat.ordinaryKills ?? 0,
        deaths: res.data.combat.ordinaryDeaths ?? 0,
        elo: res.data.elo.current,
        playtimeHours: Math.round(
          (res.data.activity.activePlaytimeSeconds ?? 0) / 3600,
        ),
        lastSeenIso: res.data.lastRecordedActivityIso,
      },
      message: 'Loaded live player profile.',
      checkedAt: res.meta.syncedAtIso,
    };
  }

  async getLeaderboard(
    category: string,
  ): Promise<ServiceResponse<LeaderboardEntry[]>> {
    const cat =
      category === 'elo' || category === 'playtime' ? category : 'ranked';
    const res = await rivalzApiClient.getPlayerLeaderboard(cat);
    if (!res.ok || !res.data) {
      return notConnectedResponse(
        res.errorMessage ?? 'Competitive leaderboard feed is currently unavailable.',
      );
    }
    return {
      status: 'ready',
      data: res.data.map((e) => ({
        rank: e.position,
        uuid: e.uuid,
        username: e.username,
        metricLabel: cat,
        value: e.playerElo ?? e.activePlaytimeSeconds ?? e.position,
      })),
      message: 'Loaded live leaderboard.',
      checkedAt: res.meta.syncedAtIso,
    };
  }

  async getAnnouncements(): Promise<ServiceResponse<ServerAnnouncement[]>> {
    return notConnectedResponse(
      'Announcement feed is awaiting Discord bot bridge connection.',
    );
  }

  async getSupportTickets(): Promise<ServiceResponse<SupportTicketSummary[]>> {
    return notConnectedResponse(
      'Support ticket API requires authenticated backend integration.',
    );
  }

  async getStaffApplications(): Promise<
    ServiceResponse<StaffApplicationSummary[]>
  > {
    return notConnectedResponse(
      'Staff applications require Discord OAuth2 and backend integration.',
    );
  }

  async getSecurityIncidents(): Promise<
    ServiceResponse<SecurityIncidentRecord[]>
  > {
    return notConnectedResponse(
      'Security incident stream is disabled in public client.',
    );
  }

  async getModerationRecords(): Promise<ServiceResponse<ModerationRecord[]>> {
    return notConnectedResponse(
      'Moderation ledger requires authenticated Discord bot backend.',
    );
  }
}

export const rivalzService: RivalzDataService = new LiveBackedRivalzService();
