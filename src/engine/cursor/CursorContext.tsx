import React, { createContext, useCallback, useContext, useState } from 'react';
import type { CursorState } from '../../types/brand';
import { interactionBus } from '../interaction/InteractionDirector';

interface CursorContextValue {
  cursorState: CursorState;
  cursorLabel: string | null;
  setCursorState: (state: CursorState, label?: string | null) => void;
  resetCursor: () => void;
}

const CursorContext = createContext<CursorContextValue | null>(null);

export const CursorProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [cursorState, setState] = useState<CursorState>('default');
  const [cursorLabel, setCursorLabel] = useState<string | null>(null);

  const setCursorState = useCallback(
    (next: CursorState, label: string | null = null) => {
      setState((prev) => (prev === next ? prev : next));
      setCursorLabel((prev) => (prev === label ? prev : label));
      interactionBus.setLegacyDomHint(next, label);
    },
    [],
  );

  const resetCursor = useCallback(() => {
    setState('default');
    setCursorLabel(null);
    interactionBus.setLegacyDomHint('default', null);
  }, []);

  return (
    <CursorContext.Provider
      value={{ cursorState, cursorLabel, setCursorState, resetCursor }}
    >
      {children}
    </CursorContext.Provider>
  );
};

export function useCursor(): CursorContextValue {
  const ctx = useContext(CursorContext);
  if (!ctx) {
    throw new Error('useCursor must be used inside CursorProvider');
  }
  return ctx;
}
