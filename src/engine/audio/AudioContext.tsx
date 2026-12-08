import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_PREFERENCES,
  type AudioPreferences,
} from '../../config/audio';
import { soundEngine, type SoundEffectKind } from './SoundEngine';

interface AudioContextValue {
  preferences: AudioPreferences;
  toggleMute: () => void;
  updatePreferences: (patch: Partial<AudioPreferences>) => void;
  playSfx: (kind: SoundEffectKind) => void;
}

const AudioCtx = createContext<AudioContextValue | null>(null);

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [preferences, setPreferences] = useState<AudioPreferences>(() => {
    try {
      const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
        // Always remain muted on fresh load unless user explicitly kept preference,
        // while still respecting explicit user unmute preference if saved.
        return {
          ...DEFAULT_AUDIO_PREFERENCES,
          ...parsed,
          muted: typeof parsed.muted === 'boolean' ? parsed.muted : true,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_AUDIO_PREFERENCES;
  });

  useEffect(() => {
    soundEngine.syncPreferences(preferences);
    try {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  useEffect(() => {
    return () => {
      soundEngine.dispose();
    };
  }, []);

  const toggleMute = useCallback(() => {
    setPreferences((prev) => {
      const next = { ...prev, muted: !prev.muted };
      soundEngine.syncPreferences(next);
      if (!next.muted) {
        soundEngine.unlockAndStartAmbient();
        soundEngine.playSfx('click');
      }
      return next;
    });
  }, []);

  const updatePreferences = useCallback((patch: Partial<AudioPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      soundEngine.syncPreferences(next);
      if (!next.muted) {
        soundEngine.unlockAndStartAmbient();
      }
      return next;
    });
  }, []);

  const playSfx = useCallback((kind: SoundEffectKind) => {
    soundEngine.playSfx(kind);
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({ preferences, toggleMute, updatePreferences, playSfx }),
    [preferences, toggleMute, updatePreferences, playSfx],
  );

  return <AudioCtx.Provider value={value}>{children}</AudioCtx.Provider>;
};

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioCtx);
  if (!ctx) {
    throw new Error('useAudio must be used within AudioProvider');
  }
  return ctx;
}
