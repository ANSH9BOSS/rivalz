import type { QualityLevel } from '../../types/brand';

export interface HardwareCapabilities {
  webglSupported: boolean;
  webgl2Supported: boolean;
  isSoftwareGl: boolean;
  devicePixelRatio: number;
  hardwareConcurrency: number;
  isMobileViewport: boolean;
  isTouchDevice: boolean;
  reducedMotion: boolean;
}

export interface QualityProfile {
  level: QualityLevel;
  dpr: number;
  antialias: boolean;
  shadows: boolean;
  transmission: boolean;
  anisotropy: number;
  instanceCount: number;
  shaderGrain: boolean;
}

let cachedCapabilities: HardwareCapabilities | null = null;

export function detectHardwareCapabilities(): HardwareCapabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webglSupported: false,
      webgl2Supported: false,
      isSoftwareGl: false,
      devicePixelRatio: 1,
      hardwareConcurrency: 4,
      isMobileViewport: false,
      isTouchDevice: false,
      reducedMotion: false,
    };
  }

  if (cachedCapabilities) {
    return {
      ...cachedCapabilities,
      isMobileViewport: window.innerWidth < 768,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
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

  cachedCapabilities = {
    webglSupported,
    webgl2Supported,
    isSoftwareGl,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    isMobileViewport: window.innerWidth < 768,
    isTouchDevice,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };

  return cachedCapabilities;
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
    if (measuredFps < 26) return 'low';
    if (measuredFps < 44) return 'balanced';
  }

  if (caps.isMobileViewport || caps.hardwareConcurrency <= 4) {
    return 'balanced';
  }

  if (caps.devicePixelRatio >= 1.5 && caps.hardwareConcurrency >= 8) {
    return 'ultra';
  }

  return 'high';
}

export function getQualityProfile(
  level: QualityLevel,
  caps: HardwareCapabilities,
): QualityProfile {
  const maxDpr = caps.isSoftwareGl ? 1 : Math.min(caps.devicePixelRatio || 1, 2.5);

  switch (level) {
    case 'ultra':
      return {
        level,
        dpr: caps.isSoftwareGl ? 1 : maxDpr,
        antialias: !caps.isSoftwareGl,
        shadows: !caps.isSoftwareGl,
        transmission: !caps.isSoftwareGl,
        anisotropy: 16,
        instanceCount: 36,
        shaderGrain: true,
      };
    case 'high':
      return {
        level,
        dpr: caps.isSoftwareGl ? 1 : Math.min(maxDpr, 2),
        antialias: !caps.isSoftwareGl,
        shadows: !caps.isSoftwareGl,
        transmission: !caps.isSoftwareGl,
        anisotropy: 8,
        instanceCount: 28,
        shaderGrain: true,
      };
    case 'balanced':
      return {
        level,
        dpr: caps.isSoftwareGl ? 1 : Math.min(maxDpr, 1.35),
        antialias: !caps.isSoftwareGl,
        shadows: false,
        transmission: false,
        anisotropy: 2,
        instanceCount: 22,
        shaderGrain: true,
      };
    case 'low':
      return {
        level,
        dpr: 1,
        antialias: false,
        shadows: false,
        transmission: false,
        anisotropy: 1,
        instanceCount: 16,
        shaderGrain: false,
      };
    case 'minimal':
      return {
        level,
        dpr: 1,
        antialias: false,
        shadows: false,
        transmission: false,
        anisotropy: 1,
        instanceCount: 12,
        shaderGrain: false,
      };
    case 'static':
    default:
      return {
        level: 'static',
        dpr: 1,
        antialias: false,
        shadows: false,
        transmission: false,
        anisotropy: 1,
        instanceCount: 0,
        shaderGrain: false,
      };
  }
}
