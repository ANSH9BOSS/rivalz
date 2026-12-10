import gsap from 'gsap';
import type { QualityLevel, TransitionKind } from '../../types/brand';
import { clamp, dampScalar } from './MotionQualityMath';

export interface PointerTelemetry {
  /** Instantaneous normalized coordinates in [-1, 1] relative to viewport center. */
  x: number;
  y: number;
  /** Smoothed normalized coordinates updated inside the shared director ticker. */
  smoothX: number;
  smoothY: number;
  /** Viewport client coordinates in pixels. */
  clientX: number;
  clientY: number;
  /** Normalized velocity in viewport-widths per second. */
  vx: number;
  vy: number;
  speed: number;
  isTouch: boolean;
  insideViewport: boolean;
}

export interface ScrollTelemetry {
  scrollY: number;
  deltaY: number;
  /** Smoothed scroll velocity in px/sec. */
  velocityPx: number;
  /** Clamped normalized velocity in [-1, 1] for kinetic typography & parallax. */
  normalizedVelocity: number;
}

export interface SceneExitImpulse {
  kind: TransitionKind;
  fromPath: string;
  targetPath: string;
  directionX: number;
  directionY: number;
  directionZ: number;
  timestamp: number;
}

export interface AdaptiveMotionBudget {
  reducedMotion: boolean;
  isTouchDevice: boolean;
  qualityLevel: QualityLevel;
  maxShaderOctaves: number;
  particleDensityScale: number;
  magneticStrengthScale: number;
}

export type MotionTickSubscriber = (
  dt: number,
  elapsedSec: number,
  pointer: Readonly<PointerTelemetry>,
  scroll: Readonly<ScrollTelemetry>,
) => void;

type PointerSubscriber = (pointer: Readonly<PointerTelemetry>) => void;
type SceneExitSubscriber = (impulse: SceneExitImpulse) => void;
type AccentSubscriber = (accentHex: string) => void;

/**
 * GlobalMotionDirector — Phase 14 Centralized Animation Coordinator.
 *
 * Replaces duplicate global pointermove/scroll listeners and unbounded idle rAF loops
 * with a single smart on-demand rAF ticker that automatically sleeps when settled
 * or when the document is hidden.
 */
class GlobalMotionDirector {
  private pointer: PointerTelemetry = {
    x: 0,
    y: 0,
    smoothX: 0,
    smoothY: 0,
    clientX: 0,
    clientY: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    isTouch: false,
    insideViewport: false,
  };

  private scroll: ScrollTelemetry = {
    scrollY: 0,
    deltaY: 0,
    velocityPx: 0,
    normalizedVelocity: 0,
  };

  private budget: AdaptiveMotionBudget = {
    reducedMotion: false,
    isTouchDevice: false,
    qualityLevel: 'high',
    maxShaderOctaves: 3,
    particleDensityScale: 1,
    magneticStrengthScale: 1,
  };

  private tickSubscribers = new Set<MotionTickSubscriber>();
  private pointerSubscribers = new Set<PointerSubscriber>();
  private sceneExitSubscribers = new Set<SceneExitSubscriber>();
  private accentSubscribers = new Set<AccentSubscriber>();

  private rafId = 0;
  private isLoopRunning = false;
  private initializedListeners = false;
  private prevTimeMs = 0;
  private lastPointerSampleMs = 0;
  private lastScrollSampleMs = 0;
  private activeAccentHex = '#8429E8';
  private activeFragmentTweens: gsap.core.Tween[] = [];

  public syncCapabilities(opts: {
    reducedMotion: boolean;
    isTouchDevice: boolean;
    qualityLevel: QualityLevel;
  }): void {
    const octavesByQuality: Record<QualityLevel, number> = {
      ultra: 4,
      high: 3,
      balanced: 2,
      low: 1,
      minimal: 1,
      static: 0,
    };
    const densityByQuality: Record<QualityLevel, number> = {
      ultra: 1.0,
      high: 0.85,
      balanced: 0.65,
      low: 0.4,
      minimal: 0.25,
      static: 0,
    };

    this.budget = {
      reducedMotion: opts.reducedMotion,
      isTouchDevice: opts.isTouchDevice,
      qualityLevel: opts.qualityLevel,
      maxShaderOctaves: octavesByQuality[opts.qualityLevel] ?? 2,
      particleDensityScale: opts.reducedMotion
        ? 0.2
        : (densityByQuality[opts.qualityLevel] ?? 0.65),
      magneticStrengthScale:
        opts.reducedMotion || opts.isTouchDevice ? 0 : 1,
    };
  }

  public getAdaptiveBudget(): Readonly<AdaptiveMotionBudget> {
    return this.budget;
  }

  public getPointer(): Readonly<PointerTelemetry> {
    return this.pointer;
  }

  public getScroll(): Readonly<ScrollTelemetry> {
    return this.scroll;
  }

  public getActiveAccent(): string {
    return this.activeAccentHex;
  }

  public setActiveEnvironmentAccent(hex: string): void {
    if (!hex || this.activeAccentHex === hex) return;
    this.activeAccentHex = hex;
    this.accentSubscribers.forEach((fn) => fn(hex));
  }

  public subscribeEnvironmentAccent(fn: AccentSubscriber): () => void {
    this.accentSubscribers.add(fn);
    return () => {
      this.accentSubscribers.delete(fn);
    };
  }

  public subscribeTick(fn: MotionTickSubscriber): () => void {
    this.ensureBrowserListeners();
    this.tickSubscribers.add(fn);
    this.wakeTicker();
    return () => {
      this.tickSubscribers.delete(fn);
      this.evaluateSleep();
    };
  }

  public subscribePointer(fn: PointerSubscriber): () => void {
    this.ensureBrowserListeners();
    this.pointerSubscribers.add(fn);
    this.wakeTicker();
    return () => {
      this.pointerSubscribers.delete(fn);
      this.evaluateSleep();
    };
  }

  public subscribeSceneExit(fn: SceneExitSubscriber): () => void {
    this.sceneExitSubscribers.add(fn);
    return () => {
      this.sceneExitSubscribers.delete(fn);
    };
  }

  /**
   * Computes a coherent directional navigation vector from origin -> destination
   * and broadcasts it to any mounted 3D scene or stage controller.
   */
  public emitSceneExitDirection(
    fromPath: string,
    targetPath: string,
    kind: TransitionKind,
  ): SceneExitImpulse {
    const rankOrder = (p: string): number => {
      if (p === '/') return 0;
      if (p.startsWith('/concepts/corrupted')) return 1;
      if (p.startsWith('/concepts/ranked')) return 2;
      if (p.startsWith('/concepts/weapons')) return 3;
      if (p.startsWith('/concepts')) return 1.5;
      if (p.startsWith('/rules') || p.startsWith('/kit-rules')) return 4;
      return 2.5;
    };

    const delta = rankOrder(targetPath) - rankOrder(fromPath);
    const dirX = delta === 0 ? 0.35 : clamp(delta * 0.65, -1, 1);
    const dirY = targetPath === '/' ? -0.35 : 0.25;
    const dirZ = kind === 'weapons' ? -0.8 : -0.45;

    const impulse: SceneExitImpulse = {
      kind,
      fromPath,
      targetPath,
      directionX: dirX,
      directionY: dirY,
      directionZ: dirZ,
      timestamp: typeof performance !== 'undefined' ? performance.now() : 0,
    };

    this.sceneExitSubscribers.forEach((fn) => fn(impulse));
    return impulse;
  }

  /**
   * Phase 14 Beat 2: Separates marked active editorial headings (`[data-motion-fragment-text]`)
   * into subtle directional fragments during route transition exit, then cleans up safely.
   */
  public triggerTextFragmentExit(opts?: {
    direction?: -1 | 1;
    reducedMotion?: boolean;
  }): Promise<void> {
    this.restoreFragmentedTexts();
    if (typeof document === 'undefined' || opts?.reducedMotion || this.budget.reducedMotion) {
      return Promise.resolve();
    }

    const targets = Array.from(
      document.querySelectorAll<HTMLElement>('[data-motion-fragment-text]'),
    ).filter((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight
      );
    });

    if (targets.length === 0) return Promise.resolve();

    const dir = opts?.direction ?? 1;

    return new Promise((resolve) => {
      const spansToAnimate: HTMLElement[] = [];

      for (const container of targets.slice(0, 4)) {
        const glyphs = Array.from(
          container.querySelectorAll<HTMLElement>('[data-motion-glyph]'),
        );
        if (glyphs.length > 0) {
          spansToAnimate.push(...glyphs);
        } else {
          spansToAnimate.push(container);
        }
      }

      if (spansToAnimate.length === 0) {
        resolve();
        return;
      }

      const tween = gsap.to(spansToAnimate, {
        y: (i: number) => (i % 2 === 0 ? -16 : 14),
        x: (i: number) => ((i % 3) - 1) * 9 * dir,
        opacity: 0,
        duration: 0.24,
        stagger: { each: 0.012, from: 'center' },
        ease: 'power3.in',
        overwrite: 'auto',
        onComplete: () => {
          resolve();
        },
      });
      this.activeFragmentTweens.push(tween);
    });
  }

  public restoreFragmentedTexts(): void {
    for (const tw of this.activeFragmentTweens) {
      tw.kill();
    }
    this.activeFragmentTweens = [];

    if (typeof document === 'undefined') return;
    const nodes = document.querySelectorAll<HTMLElement>(
      '[data-motion-fragment-text], [data-motion-glyph]',
    );
    if (nodes.length > 0) {
      gsap.set(nodes, { clearProps: 'transform,opacity' });
    }
  }

  /**
   * Releases global listeners if ever needed in unit tests or teardown.
   */
  public resetForTests(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.isLoopRunning = false;
    this.tickSubscribers.clear();
    this.pointerSubscribers.clear();
    this.sceneExitSubscribers.clear();
    this.accentSubscribers.clear();
    this.restoreFragmentedTexts();
  }

  private ensureBrowserListeners(): void {
    if (this.initializedListeners || typeof window === 'undefined') return;
    this.initializedListeners = true;

    this.scroll.scrollY = window.scrollY || 0;
    this.lastPointerSampleMs = performance.now();
    this.lastScrollSampleMs = performance.now();

    window.addEventListener('pointermove', this.handlePointerMove, {
      passive: true,
    });
    window.addEventListener('pointerleave', this.handlePointerLeave, {
      passive: true,
    });
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const isTouch = e.pointerType === 'touch';
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const nx = clamp((e.clientX / w) * 2 - 1, -1, 1);
    const ny = clamp(-((e.clientY / h) * 2 - 1), -1, 1);

    const now = performance.now();
    const dt = Math.max(0.008, (now - this.lastPointerSampleMs) / 1000);
    this.lastPointerSampleMs = now;

    const vx = clamp((nx - this.pointer.x) / dt, -6, 6);
    const vy = clamp((ny - this.pointer.y) / dt, -6, 6);

    this.pointer.x = nx;
    this.pointer.y = ny;
    this.pointer.clientX = e.clientX;
    this.pointer.clientY = e.clientY;
    this.pointer.vx = this.pointer.vx * 0.45 + vx * 0.55;
    this.pointer.vy = this.pointer.vy * 0.45 + vy * 0.55;
    this.pointer.speed = Math.hypot(this.pointer.vx, this.pointer.vy);
    this.pointer.isTouch = isTouch;
    this.pointer.insideViewport = true;

    if (!isTouch && !this.budget.reducedMotion) {
      this.wakeTicker();
    }
  };

  private handlePointerLeave = (): void => {
    this.pointer.insideViewport = false;
    this.pointer.x = 0;
    this.pointer.y = 0;
    this.wakeTicker();
  };

  private handleScroll = (): void => {
    const now = performance.now();
    const dt = Math.max(0.01, (now - this.lastScrollSampleMs) / 1000);
    this.lastScrollSampleMs = now;

    const currentY = window.scrollY || 0;
    const delta = currentY - this.scroll.scrollY;
    const instVel = delta / dt;

    this.scroll.scrollY = currentY;
    this.scroll.deltaY = delta;
    this.scroll.velocityPx = clamp(
      this.scroll.velocityPx * 0.5 + instVel * 0.5,
      -4000,
      4000,
    );
    this.scroll.normalizedVelocity = clamp(this.scroll.velocityPx / 1800, -1, 1);

    if (this.tickSubscribers.size > 0 || Math.abs(this.scroll.velocityPx) > 4) {
      this.wakeTicker();
    }
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      if (this.rafId) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.isLoopRunning = false;
    } else {
      this.prevTimeMs = performance.now();
      this.evaluateSleep();
    }
  };

  private hasActiveMotion(): boolean {
    if (this.tickSubscribers.size > 0) return true;
    const pointerSettled =
      Math.abs(this.pointer.smoothX - this.pointer.x) < 0.001 &&
      Math.abs(this.pointer.smoothY - this.pointer.y) < 0.001 &&
      this.pointer.speed < 0.01;
    const scrollSettled = Math.abs(this.scroll.velocityPx) < 1.5;
    return !(pointerSettled && scrollSettled) && this.pointerSubscribers.size > 0;
  }

  private wakeTicker(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (document.hidden || this.isLoopRunning) return;
    if (this.tickSubscribers.size === 0 && this.pointerSubscribers.size === 0) {
      return;
    }
    this.isLoopRunning = true;
    this.prevTimeMs = performance.now();
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  private evaluateSleep(): void {
    if (!this.hasActiveMotion() && this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.isLoopRunning = false;
    }
  }

  private tick = (now: number): void => {
    const dt = clamp((now - this.prevTimeMs) / 1000, 0.001, 0.1);
    this.prevTimeMs = now;
    const elapsedSec = now * 0.001;

    // Smooth pointer & decay velocities exponentially
    const pointerLambda = this.budget.reducedMotion ? 60 : 11.5;
    this.pointer.smoothX = dampScalar(
      this.pointer.smoothX,
      this.pointer.x,
      pointerLambda,
      dt,
    );
    this.pointer.smoothY = dampScalar(
      this.pointer.smoothY,
      this.pointer.y,
      pointerLambda,
      dt,
    );
    this.pointer.vx = dampScalar(this.pointer.vx, 0, 12, dt);
    this.pointer.vy = dampScalar(this.pointer.vy, 0, 12, dt);
    this.pointer.speed = Math.hypot(this.pointer.vx, this.pointer.vy);

    // Decay scroll velocity smoothly back to rest
    this.scroll.velocityPx = dampScalar(this.scroll.velocityPx, 0, 10, dt);
    this.scroll.normalizedVelocity = clamp(this.scroll.velocityPx / 1800, -1, 1);

    if (this.pointerSubscribers.size > 0) {
      this.pointerSubscribers.forEach((fn) => fn(this.pointer));
    }
    if (this.tickSubscribers.size > 0) {
      this.tickSubscribers.forEach((fn) =>
        fn(dt, elapsedSec, this.pointer, this.scroll),
      );
    }

    if (this.hasActiveMotion() && !document.hidden) {
      this.rafId = window.requestAnimationFrame(this.tick);
    } else {
      this.rafId = 0;
      this.isLoopRunning = false;
    }
  };
}

export const globalMotionDirector = new GlobalMotionDirector();
