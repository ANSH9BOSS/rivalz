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

function notConnectedResponse<T>(message: string): ServiceResponse<T> {
  return {
    status: 'not_connected',
    data: null,
    message,
    checkedAt: null,
  };
}

class UnconnectedRivalzService implements RivalzDataService {
  async getServerStatus(): Promise<ServiceResponse<MinecraftServerStatus>> {
    return notConnectedResponse(
      `Live status telemetry for ${BRAND_CONFIG.serverAddress} is not connected to a backend query endpoint yet.`,
    );
  }

  async getDiscordInfo(): Promise<ServiceResponse<DiscordCommunityInfo>> {
    return notConnectedResponse(
      'Discord guild service is not connected yet.',
    );
  }

  async getPlayerStats(
    _username: string,
  ): Promise<ServiceResponse<PlayerStatistic>> {
    return notConnectedResponse(
      'Player statistics endpoint is awaiting RivalzSmp backend integration.',
    );
  }

  async getLeaderboard(
    _category: string,
  ): Promise<ServiceResponse<LeaderboardEntry[]>> {
    return notConnectedResponse(
      'Competitive leaderboard feed is not connected yet.',
    );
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
      'Security incident stream is disabled in non-operational preview mode.',
    );
  }

  async getModerationRecords(): Promise<ServiceResponse<ModerationRecord[]>> {
    return notConnectedResponse(
      'Moderation ledger requires authenticated Discord bot backend.',
    );
  }
}

export const rivalzService: RivalzDataService = new UnconnectedRivalzService();
