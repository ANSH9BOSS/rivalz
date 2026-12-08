export const RIVALZ_COLORS = {
  nearBlack: '#08070B',
  obsidian: '#121017',
  primaryText: '#F4F2F7',
  secondaryText: '#A4A0AC',
  mutedGray: '#726E7C',
  brandPurple: '#8429E8',
  deepViolet: '#35105E',
  emissiveAccent: '#A855F7',
} as const;

export type RivalzColorKey = keyof typeof RIVALZ_COLORS;
