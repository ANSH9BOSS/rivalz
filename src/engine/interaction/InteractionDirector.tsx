import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
} from 'react';
import { useLocation } from 'react-router-dom';
import { globalMotionDirector } from '../motion/GlobalMotionDirector';
import { useIntro } from '../intro/IntroContext';
import { usePerformance } from '../performance/PerformanceContext';
import { useRouteTransition } from '../transitions/TransitionContext';
import type { CursorState, TransitionKind } from '../../types/brand';
import {
  resolveConceptIdentityFromPath,
  resolveCursorState,
} from './CursorStateMachine';
import { hapticFeedbackController } from './HapticFeedbackController';
import { interactionAccessibilityManager } from './InteractionAccessibilityManager';
import { PointerVelocityTracker } from './PointerVelocityTracker';
import type {
  ClickFeedbackKind,
  ConceptCursorIdentity,
  ContextualCursorMode,
  PointerVelocitySnapshot,
  ResolvedCursorState,
  TransientInteractionOverride,
} from './InteractionTypes';

const CURSOR_TARGET_SELECTOR = '[data-cursor]';

export type InteractionFrameListener = (
  dt: number,
  velocity: Readonly<PointerVelocitySnapshot>,
  resolved: Readonly<ResolvedCursorState>,
) => void;

class InteractionBus {
  private transientOverride: TransientInteractionOverride | null = null;
  private conceptAccentOverride: string | null = null;
  private domState = {
    domTargetState: null as string | null,
    domTargetAccent: null as string | null,
    domTargetLabel: null as string | null,
    domTargetDisabled: false,
    domTagKind: 'none' as 'link' | 'button' | 'none',
    overNativeInput: false,
    overProseText: false,
    hasActiveSelection: false,
  };
  private currentContextMeta = {
    pathname: '/',
    isLoading: false,
    isTransitioning: false,
    transitionKind: null as TransitionKind | null,
  };

  private resolved: ResolvedCursorState = {
    mode: 'idle',
    identity: 'home',
    accentHex: '#F4F2F7',
    secondaryHex: '#8429E8',
    label: null,
    visible: false,
    nativeCursorRequired: false,
    transitionKind: null,
  };

  private velocityTracker = new PointerVelocityTracker();
  private frameListeners = new Set<InteractionFrameListener>();
  private stateListeners = new Set<(state: Readonly<ResolvedCursorState>) => void>();

  public setRouteAndLifecycle(meta: {
    pathname: string;
    isLoading: boolean;
    isTransitioning: boolean;
    transitionKind: TransitionKind | null;
  }): void {
    this.currentContextMeta = meta;
    this.recompute();
  }

  public setConceptAccentOverride(hex: string | null): void {
    if (this.conceptAccentOverride === hex) return;
    this.conceptAccentOverride = hex;
    this.recompute();
  }

  public setTransientInteraction(
    override: TransientInteractionOverride | null,
  ): void {
    this.transientOverride = override;
    this.recompute();
  }

  public clearTransientIfSource(source: string): void {
    if (this.transientOverride?.source === source) {
      this.transientOverride = null;
      this.recompute();
    }
  }

  public setLegacyDomHint(
    state: CursorState | ContextualCursorMode,
    label: string | null = null,
    accentHex: string | null = null,
  ): void {
    this.domState.domTargetState = state === 'default' ? null : state;
    this.domState.domTargetLabel = label;
    if (accentHex !== undefined) {
      this.domState.domTargetAccent = accentHex;
    }
    this.recompute();
  }

  public inspectPointerElement(target: EventTarget | null): void {
    const access = interactionAccessibilityManager.inspectPointerTarget(target);
    this.domState.overNativeInput = access.overNativeInput;
    this.domState.overProseText = access.overProseText;
    this.domState.hasActiveSelection = access.hasActiveSelection;

    let domTargetState: string | null = null;
    let domTargetAccent: string | null = null;
    let domTargetLabel: string | null = null;
    let domTargetDisabled = false;
    let domTagKind: 'link' | 'button' | 'none' = 'none';

    if (typeof Element !== 'undefined' && target instanceof Element) {
      const customEl = target.closest(CURSOR_TARGET_SELECTOR);
      if (customEl) {
        domTargetState = customEl.getAttribute('data-cursor');
        domTargetLabel = customEl.getAttribute('data-cursor-label');
        domTargetAccent = customEl.getAttribute('data-cursor-accent');
        domTargetDisabled =
          customEl.hasAttribute('disabled') ||
          customEl.getAttribute('aria-disabled') === 'true' ||
          domTargetState === 'disabled';
      }

      const control = target.closest('a, button, [role="button"]');
      if (control) {
        domTargetDisabled =
          domTargetDisabled ||
          control.hasAttribute('disabled') ||
          control.getAttribute('aria-disabled') === 'true';
        if (!domTargetLabel) {
          domTargetLabel = control.getAttribute('data-cursor-label');
        }
        if (!domTargetAccent) {
          domTargetAccent = control.getAttribute('data-cursor-accent');
        }
        const tag = control.tagName.toLowerCase();
        domTagKind = tag === 'a' ? 'link' : 'button';
      }
    }

    this.domState.domTargetState = domTargetState;
    this.domState.domTargetAccent = domTargetAccent;
    this.domState.domTargetLabel = domTargetLabel;
    this.domState.domTargetDisabled = domTargetDisabled;
    this.domState.domTagKind = domTagKind;
    this.recompute();
  }

  public recompute(): Readonly<ResolvedCursorState> {
    const ptr = globalMotionDirector.getPointer();
    const acc = interactionAccessibilityManager.getState();

    const next = resolveCursorState({
      pathname: this.currentContextMeta.pathname,
      isLoading: this.currentContextMeta.isLoading,
      isTransitioning: this.currentContextMeta.isTransitioning,
      transitionKind: this.currentContextMeta.transitionKind,
      overNativeInput: this.domState.overNativeInput,
      hasActiveSelection: this.domState.hasActiveSelection,
      overProseText: this.domState.overProseText,
      domTargetState: this.domState.domTargetState,
      domTargetAccent: this.domState.domTargetAccent,
      domTargetLabel: this.domState.domTargetLabel,
      domTargetDisabled: this.domState.domTargetDisabled,
      domTagKind: this.domState.domTagKind,
      transientOverride: this.transientOverride,
      conceptAccentHex: this.conceptAccentOverride,
      insideViewport: ptr.insideViewport,
      customCursorAllowed: acc.customCursorAllowed,
    });

    const changed =
      next.mode !== this.resolved.mode ||
      next.identity !== this.resolved.identity ||
      next.accentHex !== this.resolved.accentHex ||
      next.label !== this.resolved.label ||
      next.visible !== this.resolved.visible ||
      next.nativeCursorRequired !== this.resolved.nativeCursorRequired;

    this.resolved = next;
    if (changed) {
      this.stateListeners.forEach((fn) => fn(this.resolved));
    }
    return this.resolved;
  }

  public stepFrame(dt: number): void {
    const ptr = globalMotionDirector.getPointer();
    const velSnap = this.velocityTracker.stepFromTelemetry(ptr, dt);
    if (this.frameListeners.size > 0) {
      this.frameListeners.forEach((fn) => fn(dt, velSnap, this.resolved));
    }
  }

  public getResolvedState(): Readonly<ResolvedCursorState> {
    return this.resolved;
  }

  public getVelocitySnapshot(): Readonly<PointerVelocitySnapshot> {
    return this.velocityTracker.getSnapshot();
  }

  public resetPointerPosition(x: number, y: number): void {
    this.velocityTracker.resetPosition(x, y);
  }

  public subscribeFrame(fn: InteractionFrameListener): () => void {
    this.frameListeners.add(fn);
    return () => {
      this.frameListeners.delete(fn);
    };
  }

  public subscribeState(
    fn: (state: Readonly<ResolvedCursorState>) => void,
  ): () => void {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  public emitClickFeedback(opts: {
    kind: ClickFeedbackKind;
    x?: number;
    y?: number;
    accentHex?: string;
    directionX?: number;
    directionY?: number;
    label?: string | null;
  }): void {
    hapticFeedbackController.emitClickPulse({
      ...opts,
      accentHex: opts.accentHex || this.resolved.accentHex,
    });
  }
}

export const interactionBus = new InteractionBus();

interface InteractionDirectorContextValue {
  getIdentity: () => ConceptCursorIdentity;
  getResolvedState: () => Readonly<ResolvedCursorState>;
  setAccentOverride: (hex: string | null) => void;
  setTransientInteraction: (override: TransientInteractionOverride | null) => void;
  clearTransientIfSource: (source: string) => void;
  emitClickFeedback: (opts: {
    kind: ClickFeedbackKind;
    x?: number;
    y?: number;
    accentHex?: string;
    directionX?: number;
    directionY?: number;
    label?: string | null;
  }) => void;
}

const InteractionDirectorContext =
  createContext<InteractionDirectorContextValue | null>(null);

export const InteractionDirectorProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const { pathname } = useLocation();
  const { capabilities } = usePerformance();
  const { loadingState } = useIntro();
  const { isTransitioning, activeTransition } = useRouteTransition();
  const lastTargetRef = useRef<EventTarget | null>(null);

  useEffect(() => {
    interactionAccessibilityManager.syncEnvironment({
      isTouchDevice: capabilities.isTouchDevice,
      reducedMotion: capabilities.reducedMotion,
    });
    interactionBus.recompute();
  }, [capabilities.isTouchDevice, capabilities.reducedMotion]);

  useEffect(() => {
    interactionBus.setRouteAndLifecycle({
      pathname,
      isLoading: loadingState !== 'COMPLETE',
      isTransitioning,
      transitionKind: activeTransition?.kind ?? null,
    });
    // Reset route accent override cleanly whenever route changes unless page re-applies it
    interactionBus.setConceptAccentOverride(null);
  }, [pathname, loadingState, isTransitioning, activeTransition?.kind]);

  // Global lightweight event telemetry (shared with GlobalMotionDirector)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const syncHtmlCursorClass = (resolved: Readonly<ResolvedCursorState>) => {
      const root = document.documentElement;
      const shouldHideOs =
        interactionAccessibilityManager.getState().customCursorAllowed &&
        !resolved.nativeCursorRequired;
      if (shouldHideOs) {
        root.classList.add('rivalz-custom-cursor');
      } else {
        root.classList.remove('rivalz-custom-cursor');
      }
    };

    syncHtmlCursorClass(interactionBus.getResolvedState());
    const unsubState = interactionBus.subscribeState(syncHtmlCursorClass);
    const unsubAccess = interactionAccessibilityManager.subscribe(() => {
      interactionBus.recompute();
      syncHtmlCursorClass(interactionBus.getResolvedState());
    });

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        interactionAccessibilityManager.syncEnvironment({
          isTouchDevice: true,
          reducedMotion: capabilities.reducedMotion,
        });
        return;
      }
      interactionAccessibilityManager.markKeyboardNavigation(false);
      lastTargetRef.current = e.target;
      interactionBus.inspectPointerElement(e.target);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        hapticFeedbackController.emitClickPulse({
          kind: 'standard',
          x: e.clientX,
          y: e.clientY,
          accentHex: interactionBus.getResolvedState().accentHex,
        });
        return;
      }
      if (e.button === 0) {
        const resolved = interactionBus.getResolvedState();
        let kind: ClickFeedbackKind = 'standard';
        if (resolved.mode === 'link-hover') kind = 'navigation';
        else if (resolved.mode === 'weapon-selection') kind = 'weapon-select';
        else if (resolved.mode === 'corruption-selection')
          kind = 'corruption-select';
        hapticFeedbackController.emitClickPulse({
          kind,
          x: e.clientX,
          y: e.clientY,
          accentHex: resolved.accentHex,
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Tab' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        interactionAccessibilityManager.markKeyboardNavigation(true);
      }
      interactionBus.inspectPointerElement(lastTargetRef.current);
    };

    const onSelectionChange = () => {
      interactionBus.inspectPointerElement(lastTargetRef.current);
    };

    const onFocusIn = (e: FocusEvent) => {
      interactionBus.inspectPointerElement(e.target);
    };

    const onPointerLeaveDoc = () => {
      interactionBus.recompute();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });
    document.addEventListener('selectionchange', onSelectionChange);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerleave', onPointerLeaveDoc);

    const unsubTick = globalMotionDirector.subscribeTick((dt) => {
      interactionBus.stepFrame(dt);
    });

    return () => {
      unsubTick();
      unsubState();
      unsubAccess();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerleave', onPointerLeaveDoc);
      document.documentElement.classList.remove('rivalz-custom-cursor');
    };
  }, [capabilities.reducedMotion]);

  const setAccentOverride = useCallback((hex: string | null) => {
    interactionBus.setConceptAccentOverride(hex);
  }, []);

  const setTransientInteraction = useCallback(
    (override: TransientInteractionOverride | null) => {
      interactionBus.setTransientInteraction(override);
    },
    [],
  );

  const clearTransientIfSource = useCallback((source: string) => {
    interactionBus.clearTransientIfSource(source);
  }, []);

  const emitClickFeedback = useCallback(
    (opts: {
      kind: ClickFeedbackKind;
      x?: number;
      y?: number;
      accentHex?: string;
      directionX?: number;
      directionY?: number;
      label?: string | null;
    }) => {
      interactionBus.emitClickFeedback(opts);
    },
    [],
  );

  const getIdentity = useCallback(
    () => resolveConceptIdentityFromPath(pathname),
    [pathname],
  );

  const getResolvedState = useCallback(
    () => interactionBus.getResolvedState(),
    [],
  );

  return (
    <InteractionDirectorContext.Provider
      value={{
        getIdentity,
        getResolvedState,
        setAccentOverride,
        setTransientInteraction,
        clearTransientIfSource,
        emitClickFeedback,
      }}
    >
      {children}
    </InteractionDirectorContext.Provider>
  );
};

export function useInteractionDirector(): InteractionDirectorContextValue {
  const ctx = useContext(InteractionDirectorContext);
  if (!ctx) {
    throw new Error(
      'useInteractionDirector must be used inside InteractionDirectorProvider',
    );
  }
  return ctx;
}
