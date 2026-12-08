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
import { useAudio } from '../audio/AudioContext';
import { usePerformance } from '../performance/PerformanceContext';
import {
  navbarAnimationController,
  type NavbarDomRefs,
} from './NavbarAnimationController';

export type TransitionPhase =
  | 'IDLE'
  | 'EXITING'
  | 'COVERED'
  | 'ROUTE_CHANGE'
  | 'ENTERING';

export interface ActiveTransitionMeta {
  id: number;
  fromPath: string;
  targetPath: string;
  targetLabel: string;
  kind: TransitionKind;
  fromMenu: boolean;
  isPopstate: boolean;
  isLightweight: boolean;
}

export interface EngineTransitionDriver {
  animateCover: (
    kind: TransitionKind,
    opts: { isMobile: boolean; reducedMotion: boolean; fromMenu: boolean },
  ) => Promise<void>;
  animateReveal: (
    kind: TransitionKind,
    opts: { isMobile: boolean; reducedMotion: boolean; lightweight?: boolean },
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
}

interface TransitionContextValue {
  phase: TransitionPhase;
  isTransitioning: boolean;
  activeTransition: ActiveTransitionMeta | null;
  registerNavbarRefs: (refs: NavbarDomRefs | null) => void;
  registerEngineDriver: (driver: EngineTransitionDriver | null) => void;
  registerRealmFlightDriver: (driver: RealmFlightDriver | null) => void;
  registerHeroUiRetract: (handler: ((retracting: boolean) => void) | null) => void;
  navigateWithTransition: (
    to: string,
    opts?: NavigateTransitionOptions,
  ) => void;
}

const TransitionContext = createContext<TransitionContextValue | null>(null);

function resolveRouteMeta(pathname: string): {
  kind: TransitionKind;
  label: string;
} {
  if (pathname.startsWith('/dashboard')) {
    return { kind: 'dashboard', label: 'Staff Dashboard' };
  }
  const exact = PUBLIC_ROUTES.find((r) => r.path === pathname);
  if (exact) {
    return { kind: exact.transition, label: exact.label };
  }
  return { kind: 'luxury', label: 'Rivalz SMP' };
}

function normalizeTargetPath(to: string): string {
  const [rawPath] = to.split(/[?#]/);
  if (!rawPath) return '/';
  return rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
}

/** Preloads lazy route bundles under shutter cover so destinations never flash unloaded fallbacks */
function preloadRouteModule(targetPath: string): Promise<void> {
  let promise: Promise<unknown> | null = null;
  if (targetPath === '/concepts/corrupted') {
    promise = import('../../pages/CorruptedExperiencePage');
  } else if (targetPath === '/concepts') {
    promise = import('../../pages/ConceptsPage');
  } else if (targetPath === '/concepts/ranked' || targetPath === '/concepts/weapons') {
    promise = import('../../pages/ConceptDetailPage');
  } else if (targetPath === '/apply') {
    promise = import('../../pages/ApplyPage');
  } else if (targetPath.startsWith('/dashboard')) {
    promise = import('../../pages/DashboardPage');
  } else if (targetPath !== '/') {
    promise = import('../../pages/PlaceholderRoutePage');
  }
  if (!promise) return Promise.resolve();
  return promise.then(() => undefined).catch(() => undefined);
}

export const TransitionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { playSfx } = useAudio();
  const { capabilities } = usePerformance();

  const [phase, setPhase] = useState<TransitionPhase>('IDLE');
  const [activeTransition, setActiveTransition] =
    useState<ActiveTransitionMeta | null>(null);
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

  // Listen for browser Back / Forward history pops
  useEffect(() => {
    const onPopState = () => {
      isPopstateRef.current = true;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Coordinate lightweight entrance on browser Back / Forward popstate
  useEffect(() => {
    const currentPath = location.pathname;
    if (prevPathnameRef.current === currentPath) return;

    const wasPopstate = isPopstateRef.current;
    isPopstateRef.current = false;
    prevPathnameRef.current = currentPath;

    if (!wasPopstate) return;

    const runId = ++runIdRef.current;
    clearWatchdog();
    const meta = resolveRouteMeta(currentPath);

    setActiveTransition({
      id: runId,
      fromPath: currentPath,
      targetPath: currentPath,
      targetLabel: meta.label,
      kind: meta.kind,
      fromMenu: false,
      isPopstate: true,
      isLightweight: true,
    });
    setPhaseSynced('ENTERING');
    window.scrollTo(0, 0);
    focusMainAndAnnounce(meta.label);

    const isMobile = capabilities.isMobileViewport;
    const reducedMotion = capabilities.reducedMotion;

    watchdogRef.current = window.setTimeout(() => {
      if (runIdRef.current !== runId) return;
      driverRef.current?.forceClear();
      realmFlightRef.current?.clearFlight();
      heroUiRetractRef.current?.(false);
      navbarAnimationController.resetImmediate(navbarRefsRef.current);
      setPhaseSynced('IDLE');
      setActiveTransition(null);
    }, 1050);

    Promise.all([
      driverRef.current
        ? driverRef.current.animateReveal(meta.kind, {
            isMobile,
            reducedMotion,
            lightweight: true,
          })
        : Promise.resolve(),
      navbarAnimationController.animateNavbarIn(navbarRefsRef.current, {
        isMobile,
        reducedMotion,
      }),
    ]).then(() => {
      if (runIdRef.current !== runId) return;
      clearWatchdog();
      setPhaseSynced('IDLE');
      setActiveTransition(null);
    });
  }, [
    location.pathname,
    capabilities.isMobileViewport,
    capabilities.reducedMotion,
    clearWatchdog,
    focusMainAndAnnounce,
    setPhaseSynced,
  ]);

  const navigateWithTransition = useCallback(
    async (to: string, opts?: NavigateTransitionOptions) => {
      const targetPath = normalizeTargetPath(to);
      const currentFullPath = `${location.pathname}${location.search}${location.hash}`;

      if (to === currentFullPath || targetPath === location.pathname) {
        opts?.closeMenu?.();
        window.scrollTo({
          top: 0,
          behavior: capabilities.reducedMotion ? 'auto' : 'smooth',
        });
        return;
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

      const transitionRecord: ActiveTransitionMeta = {
        id: runId,
        fromPath,
        targetPath,
        targetLabel: meta.label,
        kind: meta.kind,
        fromMenu,
        isPopstate: false,
        isLightweight,
      };

      // Safety ceiling so rapid interruption or slow lazy imports can never trap shutters
      watchdogRef.current = window.setTimeout(() => {
        if (runIdRef.current !== runId) return;
        opts?.closeMenu?.();
        driverRef.current?.forceClear();
        realmFlightRef.current?.clearFlight();
        heroUiRetractRef.current?.(false);
        navbarAnimationController.resetImmediate(navbarRefsRef.current);
        prevPathnameRef.current = targetPath;
        if (window.location.pathname !== targetPath) {
          navigate(to);
        }
        setPhaseSynced('IDLE');
        setActiveTransition(null);
      }, 2100);

      setActiveTransition(transitionRecord);

      // Start lazy route module preload immediately so Suspense settles before reveal
      const preloadPromise = preloadRouteModule(targetPath);

      // If user redirected mid-transition while shutters are already covering the viewport,
      // jump straight to route swap & open cleanly
      const alreadyCovered =
        phaseRef.current === 'COVERED' || phaseRef.current === 'ROUTE_CHANGE';

      if (!alreadyCovered) {
        setPhaseSynced('EXITING');
        if (!isLightweight) {
          playSfx('nav-retract');
        } else {
          playSfx('transition');
        }

        if (shouldRetractHomeHero) {
          heroUiRetractRef.current?.(true);
        }

        await Promise.all([
          !fromMenu && !isLightweight
            ? navbarAnimationController.animateNavbarOut(navbarRefsRef.current, {
                isMobile,
                reducedMotion,
              })
            : Promise.resolve(),
          (async () => {
            if (shouldRetractHomeHero) {
              await new Promise<void>((r) =>
                window.setTimeout(r, isMobile ? 70 : 110),
              );
              if (runIdRef.current !== runId) return;
            }
            if (!isLightweight) {
              playSfx('shutter-close');
            }
            if (driverRef.current) {
              await driverRef.current.animateCover(meta.kind, {
                isMobile,
                reducedMotion,
                fromMenu,
              });
            }
          })(),
        ]);
      }

      if (runIdRef.current !== runId) return;

      setPhaseSynced('COVERED');
      // Wait for target lazy bundle under dark shutters (bounded by watchdog)
      await preloadPromise;
      if (runIdRef.current !== runId) return;

      opts?.closeMenu?.();
      realmFlightRef.current?.clearFlight();
      heroUiRetractRef.current?.(false);

      setPhaseSynced('ROUTE_CHANGE');
      prevPathnameRef.current = targetPath;
      navigate(to);
      window.scrollTo(0, 0);

      // Allow React router & destination scene mount to settle cleanly under shutters
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => {
          window.setTimeout(resolve, isLightweight ? 20 : 56);
        });
      });

      if (runIdRef.current !== runId) return;

      focusMainAndAnnounce(meta.label);
      setPhaseSynced('ENTERING');
      if (!isLightweight) {
        playSfx('shutter-open');
        playSfx('nav-enter');
      }

      await Promise.all([
        driverRef.current
          ? driverRef.current.animateReveal(meta.kind, {
              isMobile,
              reducedMotion,
              lightweight: isLightweight,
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
      setPhaseSynced('IDLE');
      setActiveTransition(null);
    },
    [
      location.pathname,
      location.search,
      location.hash,
      capabilities.isMobileViewport,
      capabilities.reducedMotion,
      clearWatchdog,
      playSfx,
      navigate,
      focusMainAndAnnounce,
      setPhaseSynced,
    ],
  );

  useEffect(() => {
    return () => {
      clearWatchdog();
      navbarAnimationController.killActive();
    };
  }, [clearWatchdog]);

  return (
    <TransitionContext.Provider
      value={{
        phase,
        isTransitioning: phase !== 'IDLE',
        activeTransition,
        registerNavbarRefs,
        registerEngineDriver,
        registerRealmFlightDriver,
        registerHeroUiRetract,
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
