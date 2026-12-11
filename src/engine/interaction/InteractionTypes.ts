import type { TransitionKind } from '../../types/brand';

export type ConceptCursorIdentity =
  | 'home'
  | 'corrupted'
  | 'ranked'
  | 'weapons'
  | 'rules';

export type ContextualCursorMode =
  | 'idle'
  | 'link-hover'
  | 'button-hover'
  | 'logo-interaction'
  | 'weapon-selection'
  | 'corruption-selection'
  | 'horizontal-dragging'
  | 'model-rotation'
  | 'zoom'
  | 'exploded-inspection'
  | 'text-selection'
  | 'copy-ip'
  | 'disabled'
  | 'page-transition'
  | 'loading';

export type ClickFeedbackKind =
  | 'navigation'
  | 'weapon-select'
  | 'corruption-select'
  | 'rank-select'
  | 'copy-success'
  | 'discord-link'
  | 'standard';

export interface ClickPulseEvent {
  id: number;
  kind: ClickFeedbackKind;
  x: number;
  y: number;
  accentHex: string;
  directionX?: number;
  directionY?: number;
  label?: string | null;
  timestamp: number;
}

export interface ConceptCursorProfile {
  identity: ConceptCursorIdentity;
  defaultAccentHex: string;
  secondaryHex: string;
  baseSizePx: number;
  strokeWidth: number;
  trailMaxAlpha: number;
  maxTrailSegments: number;
}

export const CONCEPT_CURSOR_PROFILES: Record<
  ConceptCursorIdentity,
  ConceptCursorProfile
> = {
  home: {
    identity: 'home',
    defaultAccentHex: '#F4F2F7',
    secondaryHex: '#8429E8',
    baseSizePx: 20,
    strokeWidth: 1.25,
    trailMaxAlpha: 0.24,
    maxTrailSegments: 8,
  },
  corrupted: {
    identity: 'corrupted',
    defaultAccentHex: '#9D4EDD',
    secondaryHex: '#DF38FA',
    baseSizePx: 22,
    strokeWidth: 1.3,
    trailMaxAlpha: 0.34,
    maxTrailSegments: 10,
  },
  ranked: {
    identity: 'ranked',
    defaultAccentHex: '#F2BC45',
    secondaryHex: '#E2E6EF',
    baseSizePx: 22,
    strokeWidth: 1.35,
    trailMaxAlpha: 0.28,
    maxTrailSegments: 8,
  },
  weapons: {
    identity: 'weapons',
    defaultAccentHex: '#E0A45B',
    secondaryHex: '#FFFFFF',
    baseSizePx: 22,
    strokeWidth: 1.35,
    trailMaxAlpha: 0.36,
    maxTrailSegments: 11,
  },
  rules: {
    identity: 'rules',
    defaultAccentHex: '#A4A0AC',
    secondaryHex: '#8429E8',
    baseSizePx: 14,
    strokeWidth: 1.1,
    trailMaxAlpha: 0,
    maxTrailSegments: 0,
  },
};

export interface TransientInteractionOverride {
  mode: ContextualCursorMode | null;
  accentHex?: string | null;
  label?: string | null;
  source?: string;
}

export interface PointerVelocitySnapshot {
  clientX: number;
  clientY: number;
  smoothX: number;
  smoothY: number;
  ndcX: number;
  ndcY: number;
  vxPx: number;
  vyPx: number;
  speedPx: number;
  normalizedSpeed: number;
  angleRad: number;
  stretchRatio: number;
  insideViewport: boolean;
}

export interface InteractionAccessibilityState {
  isTouchDevice: boolean;
  reducedMotion: boolean;
  keyboardNavigationActive: boolean;
  nativeInputFocused: boolean;
  overNativeControl: boolean;
  textSelectionActive: boolean;
  rendererHealthy: boolean;
  customCursorAllowed: boolean;
}

export interface ResolvedCursorState {
  mode: ContextualCursorMode;
  identity: ConceptCursorIdentity;
  accentHex: string;
  secondaryHex: string;
  label: string | null;
  visible: boolean;
  nativeCursorRequired: boolean;
  transitionKind: TransitionKind | null;
}
