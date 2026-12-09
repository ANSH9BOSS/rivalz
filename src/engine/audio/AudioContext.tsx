import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_PREFERENCES,
  type AudioPreferences,
} from '../../config/audio';
import { soundEngine, type SoundEffectKind } from './SoundEngine';

interface AudioContextValue {
  preferences: AudioPreferences;
  toggleMute: () => void;
  setAudioEnabled: (enabled: boolean) => void;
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
        // Always start muted by default unless the user explicitly persisted an unmute choice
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
      window.localStorage.setItem(
        AUDIO_STORAGE_KEY,
        JSON.stringify(preferences),
      );
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  // Require explicit user interaction before unlocking Web Audio if user saved unmuted preference
  useEffect(() => {
    const handleFirstGesture = () => {
      soundEngine.markUserUnlocked();
      if (!preferences.muted) {
        soundEngine.unlockAndStartAmbient();
      }
    };

    window.addEventListener('pointerdown', handleFirstGesture, {
      once: true,
      passive: true,
    });
    window.addEventListener('keydown', handleFirstGesture, {
      once: true,
      passive: true,
    });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [preferences.muted]);

  useEffect(() => {
    return () => {
      soundEngine.dispose();
    };
  }, []);

  const setAudioEnabled = useCallback((enabled: boolean) => {
    soundEngine.markUserUnlocked();
    setPreferences((prev) => {
      const next = { ...prev, muted: !enabled };
      soundEngine.syncPreferences(next);
      if (enabled) {
        soundEngine.unlockAndStartAmbient();
        soundEngine.playSfx('click');
      } else {
        soundEngine.pauseAmbient();
      }
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    soundEngine.markUserUnlocked();
    setPreferences((prev) => {
      const next = { ...prev, muted: !prev.muted };
      soundEngine.syncPreferences(next);
      if (!next.muted) {
        soundEngine.unlockAndStartAmbient();
        soundEngine.playSfx('click');
      } else {
        soundEngine.pauseAmbient();
      }
      return next;
    });
  }, []);

  const updatePreferences = useCallback((patch: Partial<AudioPreferences>) => {
    soundEngine.markUserUnlocked();
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      soundEngine.syncPreferences(next);
      if (!next.muted) {
        soundEngine.unlockAndStartAmbient();
      } else {
        soundEngine.pauseAmbient();
      }
      return next;
    });
  }, []);

  const playSfx = useCallback((kind: SoundEffectKind) => {
    soundEngine.playSfx(kind);
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({
      preferences,
      toggleMute,
      setAudioEnabled,
      updatePreferences,
      playSfx,
    }),
    [preferences, toggleMute, setAudioEnabled, updatePreferences, playSfx],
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
