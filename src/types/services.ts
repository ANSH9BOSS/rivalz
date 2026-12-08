export type ServiceConnectionStatus =
  | 'loading'
  | 'ready'
  | 'offline'
  | 'unavailable'
  | 'not_connected';

export interface ServiceResponse<T> {
  status: ServiceConnectionStatus;
  data: T | null;
  message: string;
  checkedAt: string | null;
}

export interface MinecraftServerStatus {
  online: boolean;
  address: string;
  version: string | null;
  playersOnline: number | null;
  playersMax: number | null;
  motd: string | null;
  latencyMs: number | null;
}

export interface DiscordCommunityInfo {
  guildName: string;
  memberCount: number | null;
  onlineCount: number | null;
  inviteUrl: string | null;
}

export interface PlayerStatistic {
  uuid: string;
  username: string;
  kills: number | null;
  deaths: number | null;
  elo: number | null;
  playtimeHours: number | null;
  lastSeenIso: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  uuid: string;
  username: string;
  metricLabel: string;
  value: number;
}

export interface SupportTicketSummary {
  id: string;
  authorTag: string;
  subject: string;
  category: string;
  status: 'open' | 'pending' | 'closed';
  updatedAt: string;
}

export interface StaffApplicationSummary {
  id: string;
  applicantTag: string;
  roleRequested: string;
  submittedAt: string;
  status: 'pending' | 'under_review' | 'decided';
}

export interface SecurityIncidentRecord {
  id: string;
  module: 'anti-nuke' | 'automod' | 'auth' | 'network';
  severity: 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  occurredAt: string;
  resolved: boolean;
}

export interface ModerationRecord {
  id: string;
  action: 'warn' | 'mute' | 'kick' | 'ban';
  targetIdentifier: string;
  reason: string;
  issuedAt: string;
  moderatorIdentifier: string;
}

export interface ServerAnnouncement {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
  author: string;
}

export interface RivalzDataService {
  getServerStatus(): Promise<ServiceResponse<MinecraftServerStatus>>;
  getDiscordInfo(): Promise<ServiceResponse<DiscordCommunityInfo>>;
  getPlayerStats(username: string): Promise<ServiceResponse<PlayerStatistic>>;
  getLeaderboard(category: string): Promise<ServiceResponse<LeaderboardEntry[]>>;
  getAnnouncements(): Promise<ServiceResponse<ServerAnnouncement[]>>;
  getSupportTickets(): Promise<ServiceResponse<SupportTicketSummary[]>>;
  getStaffApplications(): Promise<ServiceResponse<StaffApplicationSummary[]>>;
  getSecurityIncidents(): Promise<ServiceResponse<SecurityIncidentRecord[]>>;
  getModerationRecords(): Promise<ServiceResponse<ModerationRecord[]>>;
}
