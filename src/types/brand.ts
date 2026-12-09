export type QualityLevel =
  | 'ultra'
  | 'high'
  | 'balanced'
  | 'low'
  | 'minimal'
  | 'static';

export type MotionPersonality = 'luxury' | 'competitive' | 'experimental';

export type ConceptId = 'corrupted' | 'ranked' | 'weapons';

export type CursorState =
  | 'default'
  | 'navigation'
  | 'explore'
  | 'drag'
  | 'inspect'
  | 'copy'
  | 'close'
  // Legacy aliases supported seamlessly
  | 'clickable'
  | 'textLink'
  | 'artwork3d'
  | 'draggable';

export type TransitionKind =
  | 'home'
  | 'concepts'
  | 'rules'
  | 'kit-rules'
  | 'recipes'
  | 'status'
  | 'support'
  | 'luxury'
  | 'competitive'
  | 'experimental'
  | 'corrupted'
  | 'ranked'
  | 'weapons'
  | 'dashboard';

export interface BrandConfig {
  name: string;
  wordmark: string;
  tagline: string;
  serverType: string;
  communityFocus: string;
  teamLimit: number;
  macePolicy: string;
  developer: string;
  serverAddress: string;
  discordInviteUrl: string | null;
  assets: {
    logoWebp: string;
    logoPng: string;
    logoOriginal: string;
    logoAlt: string;
  };
}

export interface RouteDefinition {
  path: string;
  label: string;
  shortLabel?: string;
  description: string;
  transition: TransitionKind;
  showInTopNav?: boolean;
  showInMenu?: boolean;
  isDashboard?: boolean;
}
