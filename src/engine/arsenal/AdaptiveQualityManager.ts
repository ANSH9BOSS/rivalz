import type { HardwareCapabilities, QualityProfile } from '../performance/PerformanceEngine';

export type ArsenalQualityTier = 'low' | 'medium' | 'high' | 'ultra';

export interface ArsenalAdaptiveBudget {
  tier: ArsenalQualityTier;
  fractureFragments: number;
  logoFragments: number;
  maxArchiveVisible: number;
  dpr: number;
  enableBloom: boolean;
  enableShadows: boolean;
  shadowMapSize: number;
  reducedMotion: boolean;
  isSoftwareGl: boolean;
}

export class AdaptiveQualityManager {
  private rollingFrameMs = 16.6;
  private sampleCount = 0;
  private downgradeOffset = 0;

  public reset(): void {
    this.rollingFrameMs = 16.6;
    this.sampleCount = 0;
    this.downgradeOffset = 0;
  }

  public recordFrameDelta(deltaSec: number): void {
    const ms = Math.min(100, Math.max(4, deltaSec * 1000));
    this.rollingFrameMs = this.rollingFrameMs * 0.94 + ms * 0.06;
    this.sampleCount += 1;

    if (this.sampleCount > 90 && this.sampleCount % 45 === 0) {
      if (this.rollingFrameMs > 28 && this.downgradeOffset < 2) {
        this.downgradeOffset += 1;
      } else if (this.rollingFrameMs < 15.5 && this.downgradeOffset > 0) {
        this.downgradeOffset -= 1;
      }
    }
  }

  public resolveBudget(
    capabilities: HardwareCapabilities,
    profile: QualityProfile,
  ): ArsenalAdaptiveBudget {
    if (capabilities.isSoftwareGl || profile.level === 'minimal' || profile.level === 'static') {
      return {
        tier: 'low',
        fractureFragments: 360,
        logoFragments: 140,
        maxArchiveVisible: 5,
        dpr: 1,
        enableBloom: false,
        enableShadows: false,
        shadowMapSize: 512,
        reducedMotion: capabilities.reducedMotion,
        isSoftwareGl: capabilities.isSoftwareGl,
      };
    }

    let baseTier: ArsenalQualityTier = 'high';
    if (profile.level === 'ultra') {
      baseTier = 'ultra';
    } else if (profile.level === 'low') {
      baseTier = 'low';
    } else if (profile.level === 'balanced') {
      baseTier = 'medium';
    }

    const tiers: ArsenalQualityTier[] = ['low', 'medium', 'high', 'ultra'];
    const idx = Math.max(0, tiers.indexOf(baseTier) - this.downgradeOffset);
    const tier = tiers[idx];

    switch (tier) {
      case 'ultra':
        return {
          tier,
          fractureFragments: 3200,
          logoFragments: 640,
          maxArchiveVisible: 9,
          dpr: Math.min(2, profile.dpr),
          enableBloom: false,
          enableShadows: profile.shadows,
          shadowMapSize: 2048,
          reducedMotion: capabilities.reducedMotion,
          isSoftwareGl: capabilities.isSoftwareGl,
        };
      case 'high':
        return {
          tier,
          fractureFragments: 2100,
          logoFragments: 480,
          maxArchiveVisible: 7,
          dpr: Math.min(1.75, profile.dpr),
          enableBloom: false,
          enableShadows: profile.shadows,
          shadowMapSize: 1024,
          reducedMotion: capabilities.reducedMotion,
          isSoftwareGl: capabilities.isSoftwareGl,
        };
      case 'medium':
        return {
          tier,
          fractureFragments: 1100,
          logoFragments: 280,
          maxArchiveVisible: 7,
          dpr: Math.min(1.35, profile.dpr),
          enableBloom: false,
          enableShadows: false,
          shadowMapSize: 1024,
          reducedMotion: capabilities.reducedMotion,
          isSoftwareGl: capabilities.isSoftwareGl,
        };
      case 'low':
      default:
        return {
          tier: 'low',
          fractureFragments: 420,
          logoFragments: 150,
          maxArchiveVisible: 5,
          dpr: 1,
          enableBloom: false,
          enableShadows: false,
          shadowMapSize: 512,
          reducedMotion: capabilities.reducedMotion,
          isSoftwareGl: capabilities.isSoftwareGl,
        };
    }
  }
}
