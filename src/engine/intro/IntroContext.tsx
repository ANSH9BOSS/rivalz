import React, { createContext, useContext, useRef, useState } from 'react';

export type IntroPhase = 'active' | 'completing' | 'done';

interface IntroContextValue {
  introPhase: IntroPhase;
  setIntroPhase: (phase: IntroPhase) => void;
  introProgressRef: React.MutableRefObject<number>;
  heroReady: boolean;
  setHeroReady: (ready: boolean) => void;
}

const IntroContext = createContext<IntroContextValue | null>(null);

export const IntroProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isHomeInitial] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname === '/' : true,
  );
  const [introPhase, setIntroPhase] = useState<IntroPhase>(() =>
    isHomeInitial ? 'active' : 'done',
  );
  const [heroReady, setHeroReady] = useState(false);
  const introProgressRef = useRef<number>(isHomeInitial ? 0 : 1);

  return (
    <IntroContext.Provider
      value={{
        introPhase,
        setIntroPhase,
        introProgressRef,
        heroReady,
        setHeroReady,
      }}
    >
      {children}
    </IntroContext.Provider>
  );
};

export function useIntro(): IntroContextValue {
  const ctx = useContext(IntroContext);
  if (!ctx) {
    throw new Error('useIntro must be used within IntroProvider');
  }
  return ctx;
}
