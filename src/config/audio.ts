export interface AudioPreferences {
  muted: boolean;
  masterVolume: number;
  ambientVolume: number;
  sfxVolume: number;
  transitionVolume: number;
}

export const AUDIO_STORAGE_KEY = 'rivalzsmp.audio.prefs.v1';
export const QUALITY_STORAGE_KEY = 'rivalzsmp.quality.override.v1';

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = {
  muted: true,
  masterVolume: 0.75,
  ambientVolume: 0.35,
  sfxVolume: 0.55,
  transitionVolume: 0.5,
};

export interface AudioAssetHooks {
  /**
   * Optional custom audio URLs. When null, the procedural Web Audio synthesizer
   * produces clean royalty-free atmospheric drones and micro-interactions.
   */
  ambientLoopUrl: string | null;
  hoverClickUrl: string | null;
  copyConfirmUrl: string | null;
  routeTransitionUrl: string | null;
}

export const AUDIO_ASSET_CONFIG: AudioAssetHooks = {
  ambientLoopUrl: null,
  hoverClickUrl: null,
  copyConfirmUrl: null,
  routeTransitionUrl: null,
};
