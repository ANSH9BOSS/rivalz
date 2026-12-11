import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { assetPreloader } from '../assets/AssetPreloader';

export type IntroPhase = 'active' | 'completing' | 'done';

export type LoadingEngineState =
  | 'BOOT'
  | 'INITIALIZING'
  | 'ASSET_LOADING'
  | 'SCENE_PREPARATION'
  | 'READY'
  | 'CINEMATIC_REVEAL'
  | 'COMPLETE'
  | 'ERROR'
  | 'RECOVERY';

export type LoadingStatusLabel =
  | 'INITIALIZING EXPERIENCE'
  | 'LOADING WORLD ASSETS'
  | 'PREPARING MATERIALS'
  | 'COMPILING SHADERS'
  | 'ESTABLISHING SCENE'
  | 'READY'
  | 'RECOVERY REQUIRED';

export interface ScenePreparationFlags {
  materialsReady: boolean;
  shadersCompiled: boolean;
  atlasReady: boolean;
}

interface IntroContextValue {
  // Backward-compatible legacy IntroPhase (derived from loadingState)
  introPhase: IntroPhase;
  setIntroPhase: (phase: IntroPhase) => void;
  introProgressRef: React.MutableRefObject<number>;
  heroReady: boolean;
  setHeroReady: (ready: boolean) => void;

  // Phase 10 Cinematic Loading Engine state machine
  loadingState: LoadingEngineState;
  setLoadingState: (next: LoadingEngineState) => void;
  statusLabel: LoadingStatusLabel;
  setStatusLabel: (label: LoadingStatusLabel) => void;
  loadingPercent: number;
  setLoadingPercent: (pct: number) => void;

  entryPath: string;
  isHomeEntry: boolean;
  isReturningVisitor: boolean;

  scenePrep: ScenePreparationFlags;
  markSceneSubstage: (key: keyof ScenePreparationFlags, ready?: boolean) => void;
  resetScenePrep: () => void;

  errorDetail: string | null;
  setErrorDetail: (msg: string | null) => void;
  retryToken: number;
  triggerRetry: () => void;
  continueRecoveryToken: number;
  triggerContinueRecovery: () => void;

  webglContextLost: boolean;
  setWebglContextLost: (lost: boolean) => void;

  // 60fps shader & emergence refs read directly inside WebGL loops without React renders
  awakeningBeamRef: React.MutableRefObject<number>;
  shaderSweepRef: React.MutableRefObject<number>;
  heroEmergeRef: React.MutableRefObject<number>;
}

const IntroContext = createContext<IntroContextValue | null>(null);

function stateToLegacyPhase(state: LoadingEngineState): IntroPhase {
  if (state === 'COMPLETE') return 'done';
  if (state === 'CINEMATIC_REVEAL' || state === 'RECOVERY') return 'completing';
  return 'active';
}

export const IntroProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [entryPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname || '/' : '/',
  );
  const isHomeEntry = entryPath === '/';
  const [isReturningVisitor] = useState<boolean>(() =>
    assetPreloader.isReturningSession(),
  );

  const [loadingState, setLoadingStateState] = useState<LoadingEngineState>(() =>
    isHomeEntry ? 'BOOT' : 'COMPLETE',
  );
  const [statusLabel, setStatusLabel] = useState<LoadingStatusLabel>(() =>
    isHomeEntry ? 'INITIALIZING EXPERIENCE' : 'READY',
  );
  const [loadingPercent, setLoadingPercentState] = useState<number>(() =>
    isHomeEntry ? 0 : 100,
  );
  const [heroReady, setHeroReady] = useState<boolean>(!isHomeEntry);
  const [webglContextLost, setWebglContextLost] = useState<boolean>(false);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<number>(0);
  const [continueRecoveryToken, setContinueRecoveryToken] = useState<number>(0);

  const [scenePrep, setScenePrep] = useState<ScenePreparationFlags>(() => ({
    materialsReady: !isHomeEntry,
    shadersCompiled: !isHomeEntry,
    atlasReady: !isHomeEntry,
  }));

  const introProgressRef = useRef<number>(isHomeEntry ? 0 : 1);
  const awakeningBeamRef = useRef<number>(isHomeEntry ? 0 : 1);
  const shaderSweepRef = useRef<number>(0);
  const heroEmergeRef = useRef<number>(isHomeEntry ? 0 : 1);

  const setLoadingPercent = useCallback((pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    setLoadingPercentState(clamped);
  }, []);

  const setLoadingState = useCallback((next: LoadingEngineState) => {
    setLoadingStateState(next);
  }, []);

  const setIntroPhase = useCallback((phase: IntroPhase) => {
    if (phase === 'done') {
      setLoadingStateState('COMPLETE');
    } else if (phase === 'completing') {
      setLoadingStateState('CINEMATIC_REVEAL');
    } else {
      setLoadingStateState('BOOT');
    }
  }, []);

  const markSceneSubstage = useCallback(
    (key: keyof ScenePreparationFlags, ready = true) => {
      setScenePrep((prev) => {
        if (prev[key] === ready) return prev;
        return { ...prev, [key]: ready };
      });
    },
    [],
  );

  const resetScenePrep = useCallback(() => {
    setScenePrep({
      materialsReady: !isHomeEntry,
      shadersCompiled: !isHomeEntry,
      atlasReady: !isHomeEntry,
    });
  }, [isHomeEntry]);

  const triggerRetry = useCallback(() => {
    setErrorDetail(null);
    setLoadingPercentState(0);
    setStatusLabel('INITIALIZING EXPERIENCE');
    setLoadingStateState('BOOT');
    setRetryToken((n) => n + 1);
  }, []);

  const triggerContinueRecovery = useCallback(() => {
    setErrorDetail(null);
    setLoadingPercentState(100);
    setStatusLabel('READY');
    setLoadingStateState('RECOVERY');
    setContinueRecoveryToken((n) => n + 1);
  }, []);

  const introPhase = useMemo(
    () => stateToLegacyPhase(loadingState),
    [loadingState],
  );

  const value = useMemo<IntroContextValue>(
    () => ({
      introPhase,
      setIntroPhase,
      introProgressRef,
      heroReady,
      setHeroReady,
      loadingState,
      setLoadingState,
      statusLabel,
      setStatusLabel,
      loadingPercent,
      setLoadingPercent,
      entryPath,
      isHomeEntry,
      isReturningVisitor,
      scenePrep,
      markSceneSubstage,
      resetScenePrep,
      errorDetail,
      setErrorDetail,
      retryToken,
      triggerRetry,
      continueRecoveryToken,
      triggerContinueRecovery,
      webglContextLost,
      setWebglContextLost,
      awakeningBeamRef,
      shaderSweepRef,
      heroEmergeRef,
    }),
    [
      introPhase,
      setIntroPhase,
      heroReady,
      loadingState,
      setLoadingState,
      statusLabel,
      loadingPercent,
      setLoadingPercent,
      entryPath,
      isHomeEntry,
      isReturningVisitor,
      scenePrep,
      markSceneSubstage,
      resetScenePrep,
      errorDetail,
      retryToken,
      triggerRetry,
      continueRecoveryToken,
      triggerContinueRecovery,
      webglContextLost,
    ],
  );

  return (
    <IntroContext.Provider value={value}>{children}</IntroContext.Provider>
  );
};

export function useIntro(): IntroContextValue {
  const ctx = useContext(IntroContext);
  if (!ctx) {
    throw new Error('useIntro must be used within IntroProvider');
  }
  return ctx;
}
