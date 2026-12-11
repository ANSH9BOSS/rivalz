import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { VerifiedRecipeId, WattLevel } from '../../data/corruptionRegistry';
import type { ConceptId } from '../../types/brand';

export interface PreservedSceneState {
  homeScrollY: number;
  homeScrollProgress: number;
  homeConceptIndex: number;
  corruptedScrollProgress: number;
  corruptedChapterIndex: number;
  selectedCorruptionIndex: number;
  wattLevel: WattLevel;
  selectedWeaponIndex: number;
  weaponInspectMode: boolean;
  weaponZoomDistance: number;
  selectedRecipeId: VerifiedRecipeId;
  leaderboardCategory: string;
  leaderboardScrollIndex: number;
  leaderboardSelectedKey: string | null;
  teamRosterViewMode: '3d' | 'roster';
  compareMode: 'players' | 'teams';
  compareLeftId: string;
  compareRightId: string;
}

const DEFAULT_PRESERVED_STATE: PreservedSceneState = {
  homeScrollY: 0,
  homeScrollProgress: 0,
  homeConceptIndex: 0,
  corruptedScrollProgress: 0,
  corruptedChapterIndex: 0,
  selectedCorruptionIndex: 2, // Default: Ender
  wattLevel: -1,
  selectedWeaponIndex: 0, // Default: Heavy Dagger
  weaponInspectMode: false,
  weaponZoomDistance: 3.25,
  selectedRecipeId: 'rebirth',
  leaderboardCategory: 'ranked',
  leaderboardScrollIndex: 0,
  leaderboardSelectedKey: null,
  teamRosterViewMode: '3d',
  compareMode: 'players',
  compareLeftId: '',
  compareRightId: '',
};

interface CinematicDirectorContextValue {
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  preservedStateRef: React.MutableRefObject<PreservedSceneState>;
  updatePreservedState: (patch: Partial<PreservedSceneState>) => void;
  activeSharedLogoHidden: ConceptId | 'home' | null;
  setActiveSharedLogoHidden: (id: ConceptId | 'home' | null) => void;
}

const CinematicDirectorContext =
  createContext<CinematicDirectorContextValue | null>(null);

export const CinematicDirectorProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSharedLogoHidden, setActiveSharedLogoHidden] = useState<
    ConceptId | 'home' | null
  >(null);
  const preservedStateRef = useRef<PreservedSceneState>({
    ...DEFAULT_PRESERVED_STATE,
  });

  const updatePreservedState = useCallback(
    (patch: Partial<PreservedSceneState>) => {
      preservedStateRef.current = {
        ...preservedStateRef.current,
        ...patch,
      };
    },
    [],
  );

  return (
    <CinematicDirectorContext.Provider
      value={{
        menuOpen,
        setMenuOpen,
        preservedStateRef,
        updatePreservedState,
        activeSharedLogoHidden,
        setActiveSharedLogoHidden,
      }}
    >
      {children}
    </CinematicDirectorContext.Provider>
  );
};

export function useCinematicDirector(): CinematicDirectorContextValue {
  const ctx = useContext(CinematicDirectorContext);
  if (!ctx) {
    throw new Error(
      'useCinematicDirector must be used inside CinematicDirectorProvider',
    );
  }
  return ctx;
}
