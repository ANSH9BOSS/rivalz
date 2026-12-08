export const RIVALZ_COLORS = {
  nearBlack: '#08080B',
  obsidian: '#111116',
  primaryText: '#F5F4F7',
  secondaryText: '#A3A0AA',
  mutedGray: '#76737D',
  brandPurple: '#8B32E8',
  deepViolet: '#39106B',
} as const;

export type RivalzColorKey = keyof typeof RIVALZ_COLORS;
