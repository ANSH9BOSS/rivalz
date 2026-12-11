import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PUBLIC_ROUTES } from '../../config/routes';
import type { ConceptId, TransitionKind } from '../../types/brand';
import {
  assetPreloader,
  type AssetPreloadProgress,
} from '../assets/AssetPreloader';
import { useAudio } from '../audio/AudioContext';
import { useCinematicDirector } from '../director/CinematicDirectorContext';
import { globalMotionDirector } from '../motion/GlobalMotionDirector';
import { usePerformance } from '../performance/PerformanceContext';
import {
  navbarAnimationController,
  type NavbarDomRefs,
} from './NavbarAnimationController';

/**
 * Deterministic Phase 14 Transition State Machine:
 * IDLE -> EXITING -> PREPARING -> ENTERING -> IDLE
 */
export type TransitionPhase = 'IDLE' | 'EXITING' | 'PREPARING' | 'ENTERING';

export interface SharedElementRectSnapshot {
  id: ConceptId | 'home';
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ActiveTransitionMeta {
  id: number;
  fromPath: string;
  targetPath: string;
  targetLabel: string;
  kind: TransitionKind;
  fromMenu: boolean;
  isPopstate: boolean;
  isLightweight: boolean;
  sharedElement: SharedElementRectSnapshot | null;
}

export interface EngineTransitionDriver {
  animateCover: (
    kind: TransitionKind,
    opts: {
      isMobile: boolean;
      reducedMotion: boolean;
      fromMenu: boolean;
      sharedElement: SharedElementRectSnapshot | null;
      targetLabel: string;
    },
  ) => Promise<void>;
  animateReveal: (
    kind: TransitionKind,
    opts: {
      isMobile: boolean;
      reducedMotion: boolean;
      lightweight?: boolean;
      sharedElement: SharedElementRectSnapshot | null;
      targetPath: string;
      targetLabel: string;
    },
  ) => Promise<void>;
  forceClear: () => void;
}

export interface RealmFlightDriver {
  startFlight: (realm: ConceptId) => void;
  clearFlight: () => void;
}

export interface NavigateTransitionOptions {
  fromMenu?: boolean;
  closeMenu?: () => void;
  realmCameraHint?: ConceptId;
  sharedLogoId?: ConceptId | 'home';
  sharedElementRect?: DOMRect | null;
}

interface TransitionContextValue {
  phase: TransitionPhase;
  isTransitioning: boolean;
  activeTransition: ActiveTransitionMeta | null;
  preloadProgress: AssetPreloadProgress;
  registerNavbarRefs: (refs: NavbarDomRefs | null) => void;
  registerEngineDriver: (driver: EngineTransitionDriver | null) => void;
  registerRealmFlightDriver: (driver: RealmFlightDriver | null) => void;
  registerHeroUiRetract: (
    handler: ((retracting: boolean) => void) | null,
  ) => void;
  prefetchRoute: (to: string) => void;
  navigateWithTransition: (
    to: string,
    opts?: NavigateTransitionOptions,
  ) => void;
}

const TransitionContext = createContext<TransitionContextValue | null>(null);

const ROUTE_ACCENT_HEX: Record<TransitionKind, string> = {
  home: '#8429E8',
  concepts: '#8429E8',
  corrupted: '#9B1DF5',
  ranked: '#F2BC45',
  weapons: '#E0A45B',
  rules: '#A855F7',
  'kit-rules': '#DF38FA',
  recipes: '#9B1DF5',
  status: '#8429E8',
  support: '#8429E8',
  luxury: '#8429E8',
  competitive: '#F2BC45',
  experimental: '#8429E8',
  dashboard: '#8429E8',
};

export function resolveRouteMeta(pathname: string): {
  kind: TransitionKind;
  label: string;
  accentHex: string;
} {
  if (pathname.startsWith('/dashboard')) {
    return {
      kind: 'dashboard',
      label: 'Staff Dashboard',
      accentHex: ROUTE_ACCENT_HEX.dashboard,
    };
  }
  const exact = PUBLIC_ROUTES.find((r) => r.path === pathname);
  if (exact) {
    return {
      kind: exact.transition,
      label: exact.label,
      accentHex: ROUTE_ACCENT_HEX[exact.transition] || '#8429E8',
    };
  }
  return { kind: 'luxury', label: 'Rivalz SMP', accentHex: '#8429E8' };
}

export function normalizeTargetPath(to: string): string {
  const [rawPath] = to.split(/[?#]/);
  if (!rawPath) return '/';
  return rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
}

function resolveSharedElement(
  targetPath: string,
  opts?: NavigateTransitionOptions,
): SharedElementRectSnapshot | null {
  if (opts?.sharedElementRect && opts?.sharedLogoId) {
    return {
      id: opts.sharedLogoId,
      left: opts.sharedElementRect.left,
      top: opts.sharedElementRect.top,
      width: opts.sharedElementRect.width,
      height: opts.sharedElementRect.height,
    };
  }
  const inferredId: ConceptId | 'home' | null =
    opts?.sharedLogoId ??
    (targetPath === '/concepts/corrupted'
      ? 'corrupted'
      : targetPath === '/concepts/ranked'
        ? 'ranked'
        : targetPath === '/concepts/weapons'
          ? 'weapons'
          : targetPath === '/'
            ? 'home'
            : null);

  if (!inferredId || typeof document === 'undefined') return null;

  const candidates = Array.from(
    document.querySelectorAll(`[data-shared-logo="${inferredId}"]`),
  );
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width > 8 && r.height > 8) {
      return {
        id: inferredId,
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    }
  }
  return null;
}

export const TransitionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { playSfx } = useAudio();
  const { capabilities } = usePerformance();
  const {
    preservedStateRef,
    updatePreservedState,
    setActiveSharedLogoHidden,
    setMenuOpen,
  } = useCinematicDirector();

  const [phase, setPhase] = useState<TransitionPhase>('IDLE');
  const [activeTransition, setActiveTransition] =
    useState<ActiveTransitionMeta | null>(null);
  const [preloadProgress, setPreloadProgress] = useState<AssetPreloadProgress>({
    loaded: 0,
    total: 0,
    ratio: 1,
    active: false,
    failedCount: 0,
  });
  const [announcement, setAnnouncement] = useState('');

  const phaseRef = useRef<TransitionPhase>('IDLE');
  const runIdRef = useRef(0);
  const watchdogRef = useRef<number | null>(null);
  const navbarRefsRef = useRef<NavbarDomRefs | null>(null);
  const driverRef = useRef<EngineTransitionDriver | null>(null);
  const realmFlightRef = useRef<RealmFlightDriver | null>(null);
  const heroUiRetractRef = useRef<((retracting: boolean) => void) | null>(null);
  const isPopstateRef = useRef(false);
  const prevPathnameRef = useRef(location.pathname);

  useEffect(() => {
    return assetPreloader.subscribe((progress) => {
      setPreloadProgress(progress);
    });
  }, []);

  // Sync route accent smoothly into GlobalMotionDirector
  useEffect(() => {
    const meta = resolveRouteMeta(location.pathname);
    globalMotionDirector.setActiveEnvironmentAccent(meta.accentHex);
  }, [location.pathname]);

  const setPhaseSynced = useCallback((next: TransitionPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const registerNavbarRefs = useCallback((refs: NavbarDomRefs | null) => {
    navbarRefsRef.current = refs;
  }, []);

  const registerEngineDriver = useCallback(
    (driver: EngineTransitionDriver | null) => {
      driverRef.current = driver;
    },
    [],
  );

  const registerRealmFlightDriver = useCallback(
    (driver: RealmFlightDriver | null) => {
      realmFlightRef.current = driver;
    },
    [],
  );

  const registerHeroUiRetract = useCallback(
    (handler: ((retracting: boolean) => void) | null) => {
      heroUiRetractRef.current = handler;
    },
    [],
  );

  const prefetchRoute = useCallback((to: string) => {
    const clean = normalizeTargetPath(to);
    assetPreloader.warmRoute(clean);
  }, []);

  const focusMainAndAnnounce = useCallback((label: string) => {
    setAnnouncement(`Navigated to ${label}`);
    window.requestAnimationFrame(() => {
      const main = document.getElementById('main-content');
      if (main) {
        if (!main.hasAttribute('tabindex')) {
          main.setAttribute('tabindex', '-1');
        }
        main.focus({ preventScroll: true });
      }
    });
  }, []);

  const restoreScrollForTarget = useCallback(
    (targetPath: string, isReturningHome: boolean) => {
      if (targetPath === '/' && isReturningHome) {
        const savedY = preservedStateRef.current.homeScrollY;
        window.scrollTo(0, savedY > 0 ? savedY : 0);
        return;
      }
      if (targetPath === '/concepts/corrupted') {
        const track = document.querySelector(
          '[data-concept="corrupted"]',
        ) as HTMLElement | null;
        const p = preservedStateRef.current.corruptedScrollProgress;
        if (track && p > 0.01) {
          const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
          const docTop = window.scrollY + track.getBoundingClientRect().top;
          window.scrollTo(0, docTop + p * scrollable);
          return;
        }
      }
      window.scrollTo(0, 0);
    },
    [preservedStateRef],
  );

  // Listen for browser Back / Forward history pops & disable browser native scroll override
  useEffect(() => {
    const prevScrollRestoration =
      'scrollRestoration' in window.history
        ? window.history.scrollRestoration
        : null;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const onPopState = () => {
      isPopstateRef.current = true;
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (prevScrollRestoration && 'scrollRestoration' in window.history) {
        window.history.scrollRestoration = prevScrollRestoration;
      }
    };
  }, []);

  // Coordinate lightweight entrance on browser Back / Forward popstate
  useEffect(() => {
    const currentPath = location.pathname;
    if (prevPathnameRef.current === currentPath) return;

    const wasPopstate = isPopstateRef.current;
    isPopstateRef.current = false;
    prevPathnameRef.current = currentPath;

    if (!wasPopstate) return;

    setMenuOpen(false);
    const runId = ++runIdRef.current;
    clearWatchdog();
    globalMotionDirector.restoreFragmentedTexts();
    const meta = resolveRouteMeta(currentPath);
    globalMotionDirector.setActiveEnvironmentAccent(meta.accentHex);

    setActiveTransition({
      id: runId,
      fromPath: currentPath,
      targetPath: currentPath,
      targetLabel: meta.label,
      kind: meta.kind,
      fromMenu: false,
      isPopstate: true,
      isLightweight: true,
      sharedElement: null,
    });
    setPhaseSynced('ENTERING');
    window.requestAnimationFrame(() => {
      restoreScrollForTarget(currentPath, currentPath === '/');
    });
    focusMainAndAnnounce(meta.label);

    const isMobile = capabilities.isMobileViewport;
    const reducedMotion = capabilities.reducedMotion;

    watchdogRef.current = window.setTimeout(() => {
      if (runIdRef.current !== runId) return;
      driverRef.current?.forceClear();
      realmFlightRef.current?.clearFlight();
      heroUiRetractRef.current?.(false);
      globalMotionDirector.restoreFragmentedTexts();
      setActiveSharedLogoHidden(null);
      navbarAnimationController.resetImmediate(navbarRefsRef.current);
      setPhaseSynced('IDLE');
      setActiveTransition(null);
    }, 1100);

    Promise.all([
      driverRef.current
        ? driverRef.current.animateReveal(meta.kind, {
            isMobile,
            reducedMotion,
            lightweight: true,
            sharedElement: null,
            targetPath: currentPath,
            targetLabel: meta.label,
          })
        : Promise.resolve(),
      navbarAnimationController.animateNavbarIn(navbarRefsRef.current, {
        isMobile,
        reducedMotion,
      }),
    ]).then(() => {
      if (runIdRef.current !== runId) return;
      clearWatchdog();
      setActiveSharedLogoHidden(null);
      setPhaseSynced('IDLE');
      setActiveTransition(null);
    });
  }, [
    location.pathname,
    capabilities.isMobileViewport,
    capabilities.reducedMotion,
    clearWatchdog,
    focusMainAndAnnounce,
    restoreScrollForTarget,
    setActiveSharedLogoHidden,
    setMenuOpen,
    setPhaseSynced,
  ]);

  const navigateWithTransition = useCallback(
    async (to: string, opts?: NavigateTransitionOptions) => {
      const targetPath = normalizeTargetPath(to);
      const currentFullPath = `${location.pathname}${location.search}${location.hash}`;

      if (to === currentFullPath) {
        opts?.closeMenu?.();
        if (targetPath === '/') {
          updatePreservedState({ homeScrollY: 0, homeScrollProgress: 0 });
        } else if (targetPath === '/concepts/corrupted') {
          updatePreservedState({
            corruptedScrollProgress: 0,
            corruptedChapterIndex: 0,
          });
        }
        window.scrollTo({
          top: 0,
          behavior: capabilities.reducedMotion ? 'auto' : 'smooth',
        });
        return;
      }

      if (targetPath === location.pathname && to !== currentFullPath) {
        opts?.closeMenu?.();
        navigate(to);
        return;
      }

      // Preserve current Homepage scroll before leaving Home
      if (location.pathname === '/') {
        updatePreservedState({ homeScrollY: window.scrollY });
      }

      const runId = ++runIdRef.current;
      clearWatchdog();

      const fromPath = location.pathname;
      const meta = resolveRouteMeta(targetPath);
      const fromMenu = Boolean(opts?.fromMenu);
      const isMobile = capabilities.isMobileViewport;
      const reducedMotion = capabilities.reducedMotion;
      const isLightweight = meta.kind === 'dashboard' || reducedMotion;
      const shouldRetractHomeHero =
        fromPath === '/' && !fromMenu && !isLightweight;

      const sharedElement = !isLightweight
        ? resolveSharedElement(targetPath, opts)
        : null;

      if (sharedElement) {
        setActiveSharedLogoHidden(sharedElement.id);
      }

      globalMotionDirector.setActiveEnvironmentAccent(meta.accentHex);

      const transitionRecord: ActiveTransitionMeta = {
        id: runId,
        fromPath,
        targetPath,
        targetLabel: meta.label,
        kind: meta.kind,
        fromMenu,
        isPopstate: false,
        isLightweight,
        sharedElement,
      };

      // Safety ceiling so rapid interruption or failing assets never lock the overlay
      watchdogRef.current = window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        opts?.closeMenu?.();
        driverRef.current?.forceClear();
        realmFlightRef.current?.clearFlight();
        heroUiRetractRef.current?.(false);
        globalMotionDirector.restoreFragmentedTexts();
        setActiveSharedLogoHidden(null);
        navbarAnimationController.resetImmediate(navbarRefsRef.current);
        prevPathnameRef.current = targetPath;
        if (window.location.pathname !== targetPath) {
          navigate(to);
        }
        setPhaseSynced('IDLE');
        setActiveTransition(null);
      }, 2800);

      setActiveTransition(transitionRecord);

      // Begin genuine asset preloading in parallel immediately
      const preloadPromise = assetPreloader.preloadRoute(targetPath, 1850);

      const alreadyCovered = phaseRef.current === 'PREPARING';

      if (!alreadyCovered) {
        setPhaseSynced('EXITING');
        if (!isLightweight) {
          playSfx('nav-retract');
        } else {
          playSfx('transition');
        }

        // Beat 3: Signal active 3D stage to respond cleanly to navigation vector
        const impulse = globalMotionDirector.emitSceneExitDirection(
          fromPath,
          targetPath,
          meta.kind,
        );

        if (shouldRetractHomeHero) {
          heroUiRetractRef.current?.(true);
        }

        // Beats 1 + 2 + 4: Navbar retracts, active typography fragments, and destination transition covers viewport
        await Promise.all([
          !fromMenu && !isLightweight
            ? navbarAnimationController.animateNavbarOut(navbarRefsRef.current, {
                isMobile,
                reducedMotion,
              })
            : Promise.resolve(),
          !isLightweight && !fromMenu
            ? globalMotionDirector.triggerTextFragmentExit({
                direction: impulse.directionX >= 0 ? 1 : -1,
                reducedMotion,
              })
            : Promise.resolve(),
          (async () => {
            if (shouldRetractHomeHero) {
              await new Promise<void>((r) =>
                window.setTimeout(r, isMobile ? 55 : 85),
              );
              if (runIdRef.current !== runId) return;
            }
            if (!isLightweight) {
              if (meta.kind === 'corrupted') playSfx('shutter-corrupted');
              else if (meta.kind === 'ranked') playSfx('shutter-ranked');
              else if (meta.kind === 'weapons') playSfx('shutter-weapons');
              else playSfx('shutter-close');
            }
            if (driverRef.current) {
              await driverRef.current.animateCover(meta.kind, {
                isMobile,
                reducedMotion,
                fromMenu,
                sharedElement,
                targetLabel: meta.label,
              });
            }
          })(),
        ]);
      }

      if (runIdRef.current !== runId) return;

      // PREPARING phase: shutters closed cleanly; await asset readiness & swap React route safely
      setPhaseSynced('PREPARING');
      await preloadPromise;
      if (runIdRef.current !== runId) return;

      opts?.closeMenu?.();
      realmFlightRef.current?.clearFlight();
      heroUiRetractRef.current?.(false);
      globalMotionDirector.restoreFragmentedTexts();

      prevPathnameRef.current = targetPath;
      navigate(to);

      // Allow destination React tree & scroll state restoration to settle cleanly under shutters
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          restoreScrollForTarget(targetPath, targetPath === '/' && fromPath !== '/');
          window.setTimeout(resolve, isLightweight ? 20 : 60);
        });
      });

      if (runIdRef.current !== runId) return;

      focusMainAndAnnounce(meta.label);
      setPhaseSynced('ENTERING');
      if (!isLightweight) {
        playSfx('shutter-open');
        playSfx('nav-enter');
      }

      // Beats 5 + 6 + 7: Destination emerges, destination logo/typography materialize, navbar reconstructs
      await Promise.all([
        driverRef.current
          ? driverRef.current.animateReveal(meta.kind, {
              isMobile,
              reducedMotion,
              lightweight: isLightweight,
              sharedElement,
              targetPath,
              targetLabel: meta.label,
            })
          : Promise.resolve(),
        !isLightweight
          ? navbarAnimationController.animateNavbarIn(navbarRefsRef.current, {
              isMobile,
              reducedMotion,
            })
          : Promise.resolve(),
      ]);

      if (runIdRef.current !== runId) return;

      clearWatchdog();
      setActiveSharedLogoHidden(null);
      setPhaseSynced('IDLE');
      setActiveTransition(null);
    },
    [
      location.pathname,
      location.search,
      location.hash,
      capabilities.isMobileViewport,
      capabilities.reducedMotion,
      updatePreservedState,
      clearWatchdog,
      setActiveSharedLogoHidden,
      setPhaseSynced,
      playSfx,
      navigate,
      restoreScrollForTarget,
      focusMainAndAnnounce,
    ],
  );

  useEffect(() => {
    return () => {
      clearWatchdog();
      navbarAnimationController.killActive();
      globalMotionDirector.restoreFragmentedTexts();
    };
  }, [clearWatchdog]);

  return (
    <TransitionContext.Provider
      value={{
        phase,
        isTransitioning: phase !== 'IDLE',
        activeTransition,
        preloadProgress,
        registerNavbarRefs,
        registerEngineDriver,
        registerRealmFlightDriver,
        registerHeroUiRetract,
        prefetchRoute,
        navigateWithTransition,
      }}
    >
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement}
      </div>
    </TransitionContext.Provider>
  );
};

export function useRouteTransition(): TransitionContextValue {
  const ctx = useContext(TransitionContext);
  if (!ctx) {
    throw new Error(
      'useRouteTransition must be used within a TransitionProvider inside BrowserRouter',
    );
  }
  return ctx;
}
