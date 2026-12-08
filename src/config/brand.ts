import type { BrandConfig } from '../types/brand';

const configuredDiscordInvite =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_DISCORD_INVITE_URL === 'string' &&
  import.meta.env.VITE_DISCORD_INVITE_URL.trim().length > 0
    ? import.meta.env.VITE_DISCORD_INVITE_URL.trim()
    : null;

const configuredLogoOverride =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_RIVALZ_LOGO_URL === 'string' &&
  import.meta.env.VITE_RIVALZ_LOGO_URL.trim().length > 0
    ? import.meta.env.VITE_RIVALZ_LOGO_URL.trim()
    : null;

export const BRAND_CONFIG: BrandConfig = {
  name: 'RivalzSmp',
  wordmark: 'RIVALZ',
  tagline: 'BUILT FOR RIVALS.',
  serverType: 'Semi-private Minecraft SMP',
  communityFocus: 'Survival, competition and community.',
  teamLimit: 10,
  macePolicy: 'Unlimited, subject to existing approved kit rules.',
  developer: 'ANSH9BOSS',
  serverAddress: 'play.rivalzsmp.fun',
  discordInviteUrl: configuredDiscordInvite,
  assets: {
    logoWebp: configuredLogoOverride || '/assets/brand/rivalz-logo.webp',
    logoPng: configuredLogoOverride || '/assets/brand/rivalz-logo.png',
    logoOriginal: '/assets/aistudio/image_3926790b.png',
    logoAlt: 'Official RivalzSmp logo',
  },
};
