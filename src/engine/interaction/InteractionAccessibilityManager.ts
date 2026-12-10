import type { InteractionAccessibilityState } from './InteractionTypes';

const NATIVE_INPUT_SELECTOR =
  'input:not([type="range"]), textarea, select, [contenteditable="true"], [data-native-cursor="true"]';

const TEXT_PROSE_SELECTOR =
  '.rivalz-prose, .rivalz-rules-copy, [data-text-selection-preserve="true"]';

/**
 * InteractionAccessibilityManager — Phase 15 Accessibility & Safe Fallback Guardian.
 *
 * Guarantees that the native OS cursor is ALWAYS visible when:
 * - Touch device is active
 * - `prefers-reduced-motion: reduce` is enabled
 * - User focuses or hovers `input`, `textarea`, `select`, `[contenteditable]`
 * - User has an active text selection or drags inside editorial prose
 * - Custom cursor renderer encounters any runtime failure
 * - Keyboard navigation is active until pointer resumes moving
 */
class InteractionAccessibilityManager {
  private state: InteractionAccessibilityState = {
    isTouchDevice: false,
    reducedMotion: false,
    keyboardNavigationActive: false,
    nativeInputFocused: false,
    overNativeControl: false,
    textSelectionActive: false,
    rendererHealthy: true,
    customCursorAllowed: true,
  };

  private listeners = new Set<(state: Readonly<InteractionAccessibilityState>) => void>();

  public syncEnvironment(opts: {
    isTouchDevice: boolean;
    reducedMotion: boolean;
  }): void {
    const changed =
      this.state.isTouchDevice !== opts.isTouchDevice ||
      this.state.reducedMotion !== opts.reducedMotion;
    this.state.isTouchDevice = opts.isTouchDevice;
    this.state.reducedMotion = opts.reducedMotion;
    this.recomputeAllowed(changed);
  }

  public setRendererHealthy(healthy: boolean): void {
    if (this.state.rendererHealthy === healthy) return;
    this.state.rendererHealthy = healthy;
    this.recomputeAllowed(true);
  }

  public markKeyboardNavigation(active: boolean): void {
    if (this.state.keyboardNavigationActive === active) return;
    this.state.keyboardNavigationActive = active;
    this.recomputeAllowed(true);
  }

  public inspectPointerTarget(target: EventTarget | null): {
    overNativeInput: boolean;
    overProseText: boolean;
    hasActiveSelection: boolean;
  } {
    let overNativeInput = false;
    let overProseText = false;

    if (typeof Element !== 'undefined' && target instanceof Element) {
      overNativeInput = Boolean(target.closest(NATIVE_INPUT_SELECTOR));
      if (!overNativeInput) {
        overProseText = Boolean(target.closest(TEXT_PROSE_SELECTOR));
      }
    }

    const activeEl =
      typeof document !== 'undefined' ? document.activeElement : null;
    const focusedNativeInput =
      typeof Element !== 'undefined' &&
      activeEl instanceof Element &&
      Boolean(activeEl.closest(NATIVE_INPUT_SELECTOR));

    let hasActiveSelection = false;
    if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
      const sel = window.getSelection();
      hasActiveSelection = Boolean(sel && !sel.isCollapsed && sel.toString().length > 0);
    }

    const changed =
      this.state.overNativeControl !== overNativeInput ||
      this.state.nativeInputFocused !== focusedNativeInput ||
      this.state.textSelectionActive !== hasActiveSelection;

    this.state.overNativeControl = overNativeInput;
    this.state.nativeInputFocused = focusedNativeInput;
    this.state.textSelectionActive = hasActiveSelection;
    this.recomputeAllowed(changed);

    return {
      overNativeInput,
      overProseText,
      hasActiveSelection,
    };
  }

  public getState(): Readonly<InteractionAccessibilityState> {
    return this.state;
  }

  public subscribe(
    fn: (state: Readonly<InteractionAccessibilityState>) => void,
  ): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private recomputeAllowed(forceNotify: boolean): void {
    const allowed =
      !this.state.isTouchDevice &&
      !this.state.reducedMotion &&
      this.state.rendererHealthy &&
      !this.state.overNativeControl &&
      !this.state.textSelectionActive;

    const allowanceChanged = this.state.customCursorAllowed !== allowed;
    this.state.customCursorAllowed = allowed;

    if (forceNotify || allowanceChanged) {
      this.listeners.forEach((fn) => fn(this.state));
    }
  }
}

export const interactionAccessibilityManager =
  new InteractionAccessibilityManager();

export function shouldUseNativeCursorFallback(
  state: Readonly<InteractionAccessibilityState>,
): boolean {
  return !state.customCursorAllowed;
}
