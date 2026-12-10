import { clamp, clamp01 } from '../motion/MotionQualityMath';
import type { CursorState, TransitionKind } from '../../types/brand';
import {
  CONCEPT_CURSOR_PROFILES,
  type ConceptCursorIdentity,
  type ContextualCursorMode,
  type ResolvedCursorState,
  type TransientInteractionOverride,
} from './InteractionTypes';

export function resolveConceptIdentityFromPath(
  pathname: string,
): ConceptCursorIdentity {
  if (pathname.startsWith('/concepts/corrupted')) return 'corrupted';
  if (pathname.startsWith('/concepts/ranked')) return 'ranked';
  if (pathname.startsWith('/concepts/weapons')) return 'weapons';
  if (
    pathname.startsWith('/rules') ||
    pathname.startsWith('/kit-rules') ||
    pathname.startsWith('/recipes') ||
    pathname.startsWith('/support') ||
    pathname.startsWith('/community') ||
    pathname.startsWith('/changelog') ||
    pathname.startsWith('/apply')
  ) {
    return 'rules';
  }
  return 'home';
}

/**
 * Maps legacy `CursorState` aliases and Phase 15 DOM `data-cursor` attributes
 * cleanly into one of the 15 canonical `ContextualCursorMode` values.
 */
export function normalizeToContextualMode(
  raw: string | null | undefined,
): ContextualCursorMode | null {
  if (!raw) return null;
  switch (raw) {
    case 'idle':
    case 'default':
      return 'idle';
    case 'link-hover':
    case 'textLink':
    case 'navigation':
    case 'explore':
      return 'link-hover';
    case 'button-hover':
    case 'clickable':
    case 'close':
      return 'button-hover';
    case 'logo-interaction':
      return 'logo-interaction';
    case 'weapon-selection':
      return 'weapon-selection';
    case 'corruption-selection':
      return 'corruption-selection';
    case 'horizontal-dragging':
    case 'draggable':
    case 'drag':
      return 'horizontal-dragging';
    case 'model-rotation':
    case 'artwork3d':
    case 'inspect':
      return 'model-rotation';
    case 'zoom':
      return 'zoom';
    case 'exploded-inspection':
      return 'exploded-inspection';
    case 'text-selection':
      return 'text-selection';
    case 'copy-ip':
    case 'copy':
      return 'copy-ip';
    case 'disabled':
      return 'disabled';
    case 'page-transition':
      return 'page-transition';
    case 'loading':
      return 'loading';
    default:
      return null;
  }
}

export function mapLegacyCursorState(
  raw: CursorState | string | null | undefined,
): ContextualCursorMode {
  return normalizeToContextualMode(raw) ?? 'idle';
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 244;
    const g = parseInt(clean[1] + clean[1], 16) || 242;
    const b = parseInt(clean[2] + clean[2], 16) || 247;
    return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [244, 242, 247];
}

export function lerpHexColor(fromHex: string, toHex: string, t: number): string {
  const f = clamp01(t);
  const [r1, g1, b1] = parseHexRgb(fromHex);
  const [r2, g2, b2] = parseHexRgb(toHex);
  const r = Math.round(r1 + (r2 - r1) * f);
  const g = Math.round(g1 + (g2 - g1) * f);
  const b = Math.round(b1 + (b2 - b1) * f);
  return `rgb(${r}, ${g}, ${b})`;
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

export interface CursorResolveInput {
  pathname: string;
  isLoading: boolean;
  isTransitioning: boolean;
  transitionKind: TransitionKind | null;
  overNativeInput: boolean;
  hasActiveSelection: boolean;
  overProseText: boolean;
  domTargetState: string | null;
  domTargetAccent: string | null;
  domTargetLabel: string | null;
  domTargetDisabled: boolean;
  domTagKind: 'link' | 'button' | 'none';
  transientOverride: TransientInteractionOverride | null;
  conceptAccentHex: string | null;
  insideViewport: boolean;
  customCursorAllowed: boolean;
}

/**
 * Deterministic 15-state CursorStateMachine with strict priority ordering:
 * 1. loading
 * 2. page-transition
 * 3. text-selection (native input / active selection / editorial copy)
 * 4. disabled
 * 5. Active transient manipulation (exploded-inspection > zoom > model-rotation > horizontal-dragging)
 * 6. Object/Context interactions (weapon-selection, corruption-selection, logo-interaction, copy-ip)
 * 7. Control hovers (button-hover, link-hover)
 * 8. idle
 */
export function resolveCursorState(
  input: CursorResolveInput,
): ResolvedCursorState {
  const identity = resolveConceptIdentityFromPath(input.pathname);
  const profile = CONCEPT_CURSOR_PROFILES[identity];
  const baseAccent =
    input.domTargetAccent ||
    input.transientOverride?.accentHex ||
    input.conceptAccentHex ||
    profile.defaultAccentHex;

  if (input.isLoading) {
    return {
      mode: 'loading',
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: null,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  if (input.isTransitioning) {
    return {
      mode: 'page-transition',
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: null,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  if (input.overNativeInput || input.hasActiveSelection) {
    return {
      mode: 'text-selection',
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: null,
      visible: false,
      nativeCursorRequired: true,
      transitionKind: input.transitionKind,
    };
  }

  if (input.domTargetDisabled) {
    return {
      mode: 'disabled',
      identity,
      accentHex: '#6E6A78',
      secondaryHex: profile.secondaryHex,
      label: input.domTargetLabel ?? null,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  // Transient overrides from active 3D/stage controls take priority over idle background
  const transientMode = input.transientOverride?.mode ?? null;
  if (
    transientMode === 'exploded-inspection' ||
    transientMode === 'zoom' ||
    transientMode === 'model-rotation' ||
    transientMode === 'horizontal-dragging'
  ) {
    return {
      mode: transientMode,
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: input.transientOverride?.label ?? null,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  const domNormalized = normalizeToContextualMode(input.domTargetState);
  if (domNormalized) {
    return {
      mode: domNormalized,
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: input.domTargetLabel,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  if (transientMode) {
    return {
      mode: transientMode,
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: input.transientOverride?.label ?? null,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  if (input.domTagKind === 'button') {
    return {
      mode: 'button-hover',
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: input.domTargetLabel,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  if (input.domTagKind === 'link') {
    return {
      mode: 'link-hover',
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: input.domTargetLabel,
      visible: input.insideViewport && input.customCursorAllowed,
      nativeCursorRequired: !input.customCursorAllowed,
      transitionKind: input.transitionKind,
    };
  }

  if (input.overProseText) {
    return {
      mode: 'text-selection',
      identity,
      accentHex: baseAccent,
      secondaryHex: profile.secondaryHex,
      label: null,
      visible: false,
      nativeCursorRequired: true,
      transitionKind: input.transitionKind,
    };
  }

  return {
    mode: 'idle',
    identity,
    accentHex: baseAccent,
    secondaryHex: profile.secondaryHex,
    label: null,
    visible: input.insideViewport && input.customCursorAllowed,
    nativeCursorRequired: !input.customCursorAllowed,
    transitionKind: input.transitionKind,
  };
}
