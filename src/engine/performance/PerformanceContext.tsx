import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { QUALITY_STORAGE_KEY } from '../../config/audio';
import type { QualityLevel } from '../../types/brand';
import { globalMotionDirector } from '../motion/GlobalMotionDirector';
import {
  detectHardwareCapabilities,
  getQualityProfile,
  selectAutomaticQuality,
  type HardwareCapabilities,
  type QualityProfile,
} from './PerformanceEngine';

interface PerformanceContextValue {
  capabilities: HardwareCapabilities;
  qualityLevel: QualityLevel;
  manualOverride: QualityLevel | 'auto';
  profile: QualityProfile;
  measuredFps: number | null;
  isPageVisible: boolean;
  setManualOverride: (override: QualityLevel | 'auto') => void;
}

const PerformanceContext = createContext<PerformanceContextValue | null>(null);

const VALID_OVERRIDES = new Set<QualityLevel | 'auto'>([
  'auto',
  'ultra',
  'high',
  'balanced',
  'low',
  'minimal',
  'static',
]);

export const PerformanceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [capabilities, setCapabilities] = useState<HardwareCapabilities>(() =>
    detectHardwareCapabilities(),
  );
  const [manualOverride, setManualOverrideState] = useState<QualityLevel | 'auto'>(() => {
    try {
      const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
      if (saved && VALID_OVERRIDES.has(saved as QualityLevel | 'auto')) {
        return saved as QualityLevel | 'auto';
      }
    } catch {
      // ignore storage failures
    }
    return 'auto';
  });
  const [measuredFps, setMeasuredFps] = useState<number | null>(null);
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true,
  );

  useEffect(() => {
    const onResize = () => {
      setCapabilities(detectHardwareCapabilities());
    };
    const onVisibility = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onReducedChange = () => {
      setCapabilities(detectHardwareCapabilities());
    };

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    reducedQuery.addEventListener('change', onReducedChange);

    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedQuery.removeEventListener('change', onReducedChange);
    };
  }, []);

  // Measure rolling frame rate in Automatic mode and auto-adapt if FPS drops below smooth threshold
  useEffect(() => {
    if (
      manualOverride !== 'auto' ||
      !isPageVisible ||
      capabilities.reducedMotion ||
      capabilities.isSoftwareGl
    ) {
      return;
    }

    let rafId = 0;
    let frameCount = 0;
    let windowStart = 0;
    let cancelled = false;

    const beginTimer = window.setTimeout(() => {
      if (cancelled) return;
      windowStart = performance.now();
      const sample = (now: number) => {
        if (cancelled) return;
        frameCount += 1;
        const elapsed = now - windowStart;
        if (elapsed >= 1100) {
          const fps = Math.round((frameCount * 1000) / elapsed);
          setMeasuredFps((prev) => (prev === null ? fps : Math.round(prev * 0.4 + fps * 0.6)));
          frameCount = 0;
          windowStart = now;
        }
        rafId = requestAnimationFrame(sample);
      };
      rafId = requestAnimationFrame(sample);
    }, 1000);

    return () => {
      cancelled = true;
      window.clearTimeout(beginTimer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    manualOverride,
    isPageVisible,
    capabilities.reducedMotion,
    capabilities.isSoftwareGl,
  ]);

  const setManualOverride = (next: QualityLevel | 'auto') => {
    setManualOverrideState(next);
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
    } catch {
      // ignore storage failures
    }
  };

  const qualityLevel: QualityLevel = useMemo(() => {
    if (manualOverride !== 'auto') {
      if (!capabilities.webglSupported && manualOverride !== 'static') {
        return 'static';
      }
      return manualOverride;
    }
    return selectAutomaticQuality(capabilities, measuredFps);
  }, [manualOverride, capabilities, measuredFps]);

  const profile = useMemo(
    () => getQualityProfile(qualityLevel, capabilities),
    [qualityLevel, capabilities],
  );

  useEffect(() => {
    globalMotionDirector.syncCapabilities({
      reducedMotion: capabilities.reducedMotion,
      isTouchDevice: capabilities.isTouchDevice,
      qualityLevel,
    });
  }, [capabilities.reducedMotion, capabilities.isTouchDevice, qualityLevel]);

  const value = useMemo<PerformanceContextValue>(
    () => ({
      capabilities,
      qualityLevel,
      manualOverride,
      profile,
      measuredFps,
      isPageVisible,
      setManualOverride,
    }),
    [capabilities, qualityLevel, manualOverride, profile, measuredFps, isPageVisible],
  );

  return (
    <PerformanceContext.Provider value={value}>
      {children}
    </PerformanceContext.Provider>
  );
};

export function usePerformance(): PerformanceContextValue {
  const ctx = useContext(PerformanceContext);
  if (!ctx) {
    throw new Error('usePerformance must be used inside PerformanceProvider');
  }
  return ctx;
}
