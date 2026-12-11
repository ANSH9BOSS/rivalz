/**
 * Official Rivalz SMP Production Configuration Constants.
 * Identifiers preserved verbatim as authoritative string literals.
 */

export const OFFICIAL_RIVALZ_CONFIG = {
  websiteUrl: 'https://rivalzsmp.fun',
  altWebsiteUrl: 'https://www.rivalzsmp.fun',
  minecraftAddress: 'play.rivalzsmp.fun',
  apiBaseUrl: 'https://api.rivalzsmp.fun',
  wsUrl: 'wss://api.rivalzsmp.fun/ws',
  discord: {
    guildId: '1579428793762713640',
    initialAuthorizedChannelId: '1579454646777417759',
    initialChannelUrl:
      'https://discord.com/channels/1579428793762713640/1579454646777417759',
    guildUrl: 'https://discord.com/channels/1579428793762713640',
    inviteUrl: 'https://discord.gg/Jme8T9pGg',
    initialChannelSlug: 'announcements',
  },
} as const;
