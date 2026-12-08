import type { QualityLevel } from '../../types/brand';

export interface HardwareCapabilities {
  webglSupported: boolean;
  webgl2Supported: boolean;
  isSoftwareGl: boolean;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  hardwareConcurrency: number;
  isMobileViewport: boolean;
  isTouchDevice: boolean;
  reducedMotion: boolean;
}

export interface QualityProfile {
  level: QualityLevel;
  dpr: number;
  antialias: boolean;
  msaaSamples: number;
  smaa: boolean;
  bloom: boolean;
  shadows: boolean;
  shadowMapSize: number;
  reflectorRes: number;
  transmission: boolean;
  anisotropy: number;
  instanceCount: number;
  shaderGrain: boolean;
  toneMappingExposure: number;
}

let cachedStaticCapabilities: Omit<
  HardwareCapabilities,
  'viewportWidth' | 'viewportHeight' | 'isMobileViewport' | 'reducedMotion' | 'devicePixelRatio'
> | null = null;

export function detectHardwareCapabilities(): HardwareCapabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webglSupported: false,
      webgl2Supported: false,
      isSoftwareGl: false,
      devicePixelRatio: 1,
      viewportWidth: 1920,
      viewportHeight: 1080,
      hardwareConcurrency: 8,
      isMobileViewport: false,
      isTouchDevice: false,
      reducedMotion: false,
    };
  }

  const vw = Math.max(1, window.innerWidth || 1920);
  const vh = Math.max(1, window.innerHeight || 1080);
  const dpr = window.devicePixelRatio || 1;
  const isMobileViewport = vw < 768;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (cachedStaticCapabilities) {
    return {
      ...cachedStaticCapabilities,
      devicePixelRatio: dpr,
      viewportWidth: vw,
      viewportHeight: vh,
      isMobileViewport,
      reducedMotion,
    };
  }

  let webglSupported = false;
  let webgl2Supported = false;
  let isSoftwareGl = false;

  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    const gl = gl2 || canvas.getContext('webgl');

    if (gl) {
      webglSupported = true;
      webgl2Supported = Boolean(gl2);
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const rendererName = String(gl.getParameter(param) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
        rendererName,
      );
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    webglSupported = false;
    webgl2Supported = false;
  }

  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;

  cachedStaticCapabilities = {
    webglSupported,
    webgl2Supported,
    isSoftwareGl,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    isTouchDevice,
  };

  return {
    ...cachedStaticCapabilities,
    devicePixelRatio: dpr,
    viewportWidth: vw,
    viewportHeight: vh,
    isMobileViewport,
    reducedMotion,
  };
}

export function selectAutomaticQuality(
  caps: HardwareCapabilities,
  measuredFps: number | null,
): QualityLevel {
  if (!caps.webglSupported) return 'static';
  if (caps.reducedMotion) return 'minimal';

  if (caps.isSoftwareGl) {
    return 'balanced';
  }

  if (measuredFps !== null) {
    if (measuredFps < 24) return 'low';
    if (measuredFps < 38) return 'balanced';
    if (measuredFps < 52) return 'high';
    if (!caps.isMobileViewport) return 'ultra';
  }

  if (!caps.isMobileViewport) {
    if (caps.hardwareConcurrency >= 8) return 'ultra';
    if (caps.hardwareConcurrency >= 4) return 'high';
    return 'balanced';
  }

  return caps.hardwareConcurrency >= 6 ? 'high' : 'balanced';
}

export function computeTargetDpr(
  level: QualityLevel,
  caps: HardwareCapabilities,
): number {
  if (caps.isSoftwareGl) return 1;

  const vw = Math.max(1, caps.viewportWidth || 1920);
  const vh = Math.max(1, caps.viewportHeight || 1080);
  const nativeDpr = Math.max(1, caps.devicePixelRatio || 1);
  // Respect common WebGL max drawing-buffer limits (4096px) cleanly
  const maxSafeDimDpr = 4096 / Math.max(vw, vh);

  switch (level) {
    case 'ultra': {
      // Scale drawing buffer toward true 4K UHD (3840px wide on desktop) without clipping
      const target4kDpr = caps.isMobileViewport
        ? Math.max(nativeDpr, 2.0)
        : Math.max(nativeDpr, 3840 / vw);
      return Number(
        Math.min(Math.max(1, target4kDpr), 2.5, maxSafeDimDpr).toFixed(3),
      );
    }
    case 'high': {
      const targetQhdDpr = caps.isMobileViewport
        ? Math.max(nativeDpr, 1.5)
        : Math.max(nativeDpr, 2560 / vw);
      return Number(
        Math.min(Math.max(1, targetQhdDpr), 2.0, maxSafeDimDpr).toFixed(3),
      );
    }
    case 'balanced':
      return Number(Math.min(nativeDpr, 1.35, maxSafeDimDpr).toFixed(3));
    case 'low':
    case 'minimal':
    case 'static':
    default:
      return 1;
  }
}

export function getQualityProfile(
  level: QualityLevel,
  caps: HardwareCapabilities,
): QualityProfile {
  const sw = caps.isSoftwareGl;
  const dpr = computeTargetDpr(level, caps);

  switch (level) {
    case 'ultra':
      return {
        level,
        dpr,
        antialias: !sw,
        msaaSamples: sw ? 0 : caps.webgl2Supported ? 4 : 0,
        smaa: !sw,
        bloom: !sw,
        shadows: !sw,
        shadowMapSize: sw ? 0 : 2048,
        reflectorRes: sw ? 0 : 1024,
        transmission: !sw,
        anisotropy: 16,
        instanceCount: 44,
        shaderGrain: true,
        toneMappingExposure: 1.18,
      };
    case 'high':
      return {
        level,
        dpr,
        antialias: !sw,
        msaaSamples: sw ? 0 : caps.webgl2Supported ? 2 : 0,
        smaa: false,
        bloom: !sw,
        shadows: !sw,
        shadowMapSize: sw ? 0 : 1024,
        reflectorRes: sw ? 0 : 512,
        transmission: !sw,
        anisotropy: 8,
        instanceCount: 32,
        shaderGrain: true,
        toneMappingExposure: 1.15,
      };
    case 'balanced':
      return {
        level,
        dpr,
        antialias: !sw,
        msaaSamples: 0,
        smaa: false,
        bloom: !sw,
        shadows: false,
        shadowMapSize: 0,
        reflectorRes: 0,
        transmission: false,
        anisotropy: 4,
        instanceCount: 22,
        shaderGrain: true,
        toneMappingExposure: 1.12,
      };
    case 'low':
      return {
        level,
        dpr: 1,
        antialias: false,
        msaaSamples: 0,
        smaa: false,
        bloom: false,
        shadows: false,
        shadowMapSize: 0,
        reflectorRes: 0,
        transmission: false,
        anisotropy: 2,
        instanceCount: 16,
        shaderGrain: false,
        toneMappingExposure: 1.1,
      };
    case 'minimal':
      return {
        level,
        dpr: 1,
        antialias: false,
        msaaSamples: 0,
        smaa: false,
        bloom: false,
        shadows: false,
        shadowMapSize: 0,
        reflectorRes: 0,
        transmission: false,
        anisotropy: 1,
        instanceCount: 12,
        shaderGrain: false,
        toneMappingExposure: 1.08,
      };
    case 'static':
    default:
      return {
        level: 'static',
        dpr: 1,
        antialias: false,
        msaaSamples: 0,
        smaa: false,
        bloom: false,
        shadows: false,
        shadowMapSize: 0,
        reflectorRes: 0,
        transmission: false,
        anisotropy: 1,
        instanceCount: 0,
        shaderGrain: false,
        toneMappingExposure: 1.0,
      };
  }
}
