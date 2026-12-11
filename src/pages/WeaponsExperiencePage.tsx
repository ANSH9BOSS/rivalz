import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Layers,
  List,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import {
  WEAPONS_BY_ID,
  WEAPONS_SMP_REGISTRY,
  type WeaponsSmpEntry,
} from '../data/weaponsSmpRegistry';
import {
  ArsenalDirector,
  type ExperienceState,
} from '../engine/arsenal/ArsenalDirector';
import {
  normalizeArchiveIndex,
  SpatialArchiveEngine,
} from '../engine/arsenal/SpatialArchiveEngine';
import { weaponAssetManager } from '../engine/arsenal/WeaponAssetManager';
import { hapticFeedbackController } from '../engine/interaction/HapticFeedbackController';
import { useInteractionDirector } from '../engine/interaction/InteractionDirector';
import { bindInteractiveDisplayHeading } from '../engine/interaction/InteractiveTypographyController';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { ConceptMark } from '../components/brand/ConceptMark';
import { ArsenalDirectoryOverlay } from '../components/weapons/ArsenalDirectoryOverlay';
import { WeaponInfoOverlay } from '../components/weapons/WeaponInfoOverlay';
import { WeaponsStage3D } from '../components/weapons/WeaponsStage3D';

export const WeaponsExperiencePage: React.FC = () => {
  const { capabilities } = usePerformance();

  const director = useMemo(
    () => new ArsenalDirector(false, capabilities.reducedMotion),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const archiveEngine = useMemo(
    () =>
      new SpatialArchiveEngine(0, {
        totalItems: WEAPONS_SMP_REGISTRY.length,
      }),
    [],
  );

  useEffect(() => {
    director.reducedMotion = capabilities.reducedMotion;
    if (capabilities.reducedMotion) {
      director.skipArrival();
      setExperienceState('ARCHIVE');
    }
  }, [capabilities.reducedMotion, director]);

  const [experienceState, setExperienceState] = useState<ExperienceState>(() =>
    capabilities.reducedMotion ? 'ARCHIVE' : 'ARRIVAL',
  );
  const [activeWeaponId, setActiveWeaponId] = useState<string>(
    WEAPONS_SMP_REGISTRY[0].id,
  );
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [explosionSlider, setExplosionSlider] = useState(0);
  const [inspectResetNonce, setInspectResetNonce] = useState(0);
  const [inspectZoomDelta, setInspectZoomDelta] = useState(0);
  const [pointerNdc, setPointerNdc] = useState({ x: 0, y: 0 });

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    movedPx: number;
    axisLocked: 'none' | 'horizontal' | 'vertical';
    startWeaponId: string;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    movedPx: 0,
    axisLocked: 'none',
    startWeaponId: WEAPONS_SMP_REGISTRY[0].id,
  });
  const lastWheelStepAtRef = useRef(0);

  const activeWeapon: WeaponsSmpEntry = useMemo(
    () => WEAPONS_BY_ID[activeWeaponId] ?? WEAPONS_SMP_REGISTRY[0],
    [activeWeaponId],
  );

  const {
    setAccentOverride,
    setTransientInteraction,
    clearTransientIfSource,
    emitClickFeedback,
  } = useInteractionDirector();
  const titleHeadingRef = useRef<HTMLHeadingElement>(null);

  // Sync active weapon accent dynamically into ARSENAL X cursor identity
  useEffect(() => {
    setAccentOverride(activeWeapon.visualFx.primaryHex);
  }, [activeWeapon.visualFx.primaryHex, setAccentOverride]);

  // Clear transient inspection/drag states when leaving Weapons page
  useEffect(() => {
    return () => {
      clearTransientIfSource('weapons-archive-drag');
      clearTransientIfSource('weapons-explode-slider');
      setAccentOverride(null);
    };
  }, [clearTransientIfSource, setAccentOverride]);

  // Interactive proximity response on active weapon display title
  useEffect(() => {
    if (!titleHeadingRef.current) return;
    if (capabilities.reducedMotion || capabilities.isTouchDevice) return;
    return bindInteractiveDisplayHeading(titleHeadingRef.current, {
      maxDisplacementPx: 2.8,
      maxTrackingShiftPx: 1.6,
    });
  }, [capabilities.reducedMotion, capabilities.isTouchDevice, activeWeapon.id, experienceState]);

  // Lazily preload active +-3 neighbors across the 33-weapon archive
  useEffect(() => {
    weaponAssetManager.preloadNearbyWeapons(
      activeWeapon.index - 1,
      WEAPONS_SMP_REGISTRY,
      3,
    );
  }, [activeWeapon.index]);

  // Clean GPU master teardown on page leave
  useEffect(() => {
    return () => {
      weaponAssetManager.disposeAll();
    };
  }, []);

  const navigateToWeaponIndex = useCallback(
    (rawIndex: number, triggerFracture = true) => {
      const total = WEAPONS_SMP_REGISTRY.length;
      const nextIdx = normalizeArchiveIndex(rawIndex, total);
      const nextWeapon = WEAPONS_SMP_REGISTRY[nextIdx];
      if (!nextWeapon) return;

      const currentId = activeWeaponId;
      if (nextWeapon.id !== currentId) {
        if (triggerFracture) {
          director.triggerWeaponTransition(currentId, nextWeapon.id);
        }
        emitClickFeedback({
          kind: 'weapon-select',
          accentHex: nextWeapon.visualFx.primaryHex,
        });
        hapticFeedbackController.triggerHaptic('fracture');
        setActiveWeaponId(nextWeapon.id);
      }

      archiveEngine.snapToWeaponIndex(nextIdx);
      setExplosionSlider(0);
      director.setExplosionTarget(0);
    },
    [activeWeaponId, archiveEngine, director, emitClickFeedback],
  );

  const stepWeapon = useCallback(
    (delta: number) => {
      director.skipArrival();
      const nextIdx = archiveEngine.stepOffset(delta);
      const nextWeapon = WEAPONS_SMP_REGISTRY[nextIdx];
      if (!nextWeapon) return;
      if (nextWeapon.id !== activeWeaponId) {
        director.triggerWeaponTransition(activeWeaponId, nextWeapon.id);
        emitClickFeedback({
          kind: 'weapon-select',
          accentHex: nextWeapon.visualFx.primaryHex,
        });
        hapticFeedbackController.triggerHaptic('fracture');
        setActiveWeaponId(nextWeapon.id);
      }
      setExplosionSlider(0);
      director.setExplosionTarget(0);
    },
    [activeWeaponId, archiveEngine, director, emitClickFeedback],
  );

  const handleSelectWeaponById = useCallback(
    (weaponId: string, enterInspectIfCentered = false) => {
      const target = WEAPONS_BY_ID[weaponId];
      if (!target) return;
      director.skipArrival();

      if (target.id === activeWeaponId && enterInspectIfCentered) {
        director.enterInspection();
        setExperienceState('INSPECTION');
        hapticFeedbackController.triggerHaptic('select');
        return;
      }

      navigateToWeaponIndex(target.index - 1, true);
    },
    [activeWeaponId, director, navigateToWeaponIndex],
  );

  const handleStateSync = useCallback(
    (nextState: ExperienceState, settledIdx: number) => {
      setExperienceState((prev) => (prev === nextState ? prev : nextState));
      const settledWeapon = WEAPONS_SMP_REGISTRY[settledIdx];
      if (settledWeapon && settledWeapon.id !== activeWeaponId) {
        setActiveWeaponId(settledWeapon.id);
      }
    },
    [activeWeaponId],
  );

  const toggleInspection = useCallback(() => {
    if (director.inspectionTarget > 0.5) {
      director.exitInspection();
      setExplosionSlider(0);
      setExperienceState('ARCHIVE');
    } else {
      director.enterInspection();
      setExperienceState('INSPECTION');
    }
  }, [director]);

  const handleResetInspect = useCallback(() => {
    setExplosionSlider(0);
    director.setExplosionTarget(0);
    setInspectResetNonce((n) => n + 1);
  }, [director]);

  // Global keyboard shortcuts (disabled inside directory / inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;

      if (e.key === 'Escape') {
        if (directoryOpen) {
          setDirectoryOpen(false);
        } else if (infoOpen) {
          setInfoOpen(false);
        } else if (director.inspectionTarget > 0.5) {
          director.exitInspection();
          setExplosionSlider(0);
          setExperienceState('ARCHIVE');
        }
        return;
      }

      if (directoryOpen) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepWeapon(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepWeapon(-1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (experienceState === 'ARRIVAL') {
          e.preventDefault();
          director.skipArrival();
          setExperienceState('ARCHIVE');
        }
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setInfoOpen((o) => !o);
      } else if ((e.key === 'r' || e.key === 'R') && director.inspectionTarget > 0.5) {
        e.preventDefault();
        handleResetInspect();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    directoryOpen,
    infoOpen,
    director,
    experienceState,
    stepWeapon,
    handleResetInspect,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    setPointerNdc({ x: nx, y: ny });

    if (dragRef.current.active && director.inspectionTarget < 0.5) {
      if (dragRef.current.axisLocked === 'none') {
        const dxTotal = Math.abs(e.clientX - dragRef.current.startX);
        const dyTotal = Math.abs(e.clientY - dragRef.current.startY);
        if (dyTotal > dxTotal + 8) {
          dragRef.current.axisLocked = 'vertical';
          dragRef.current.active = false;
          director.setDragging(false);
          archiveEngine.endDrag();
          clearTransientIfSource('weapons-archive-drag');
          return;
        }
        if (dxTotal > dyTotal + 4) {
          dragRef.current.axisLocked = 'horizontal';
        }
      }
      if (dragRef.current.axisLocked === 'vertical') return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      dragRef.current.movedPx += Math.abs(dx);
      archiveEngine.dragByPixels(dx, rect.width);
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only initiate archive drag from the stage surface itself (not HUD buttons)
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, aside, [role="dialog"]')) return;

    if (!director.arrivalCompleted) return;
    if (director.inspectionTarget > 0.5) return;

    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      movedPx: 0,
      axisLocked: e.pointerType === 'mouse' ? 'horizontal' : 'none',
      startWeaponId: activeWeaponId,
    };
    director.setDragging(true);
    archiveEngine.beginDrag();
    if (!capabilities.isTouchDevice) {
      setTransientInteraction({
        mode: 'horizontal-dragging',
        accentHex: activeWeapon.visualFx.primaryHex,
        source: 'weapons-archive-drag',
      });
    }
  };

  const handleStagePointerUp = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    dragRef.current.axisLocked = 'none';
    director.setDragging(false);
    archiveEngine.endDrag();
    clearTransientIfSource('weapons-archive-drag');

    const landedIdx = archiveEngine.activeIndex;
    const landed = WEAPONS_SMP_REGISTRY[landedIdx];
    if (landed && landed.id !== dragRef.current.startWeaponId) {
      director.triggerWeaponTransition(dragRef.current.startWeaponId, landed.id);
      emitClickFeedback({
        kind: 'weapon-select',
        accentHex: landed.visualFx.primaryHex,
      });
      hapticFeedbackController.triggerHaptic('fracture');
      setActiveWeaponId(landed.id);
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (directoryOpen) return;

    if (!director.arrivalCompleted) {
      director.advanceArrivalByRatio(Math.abs(e.deltaY) * 0.0018);
      return;
    }

    // In Inspection, let OrbitControls handle native wheel zoom smoothly
    if (director.inspectionTarget > 0.5) return;

    const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const now = performance.now();
    if (Math.abs(dominant) >= 18 && now - lastWheelStepAtRef.current > 190) {
      lastWheelStepAtRef.current = now;
      stepWeapon(dominant > 0 ? 1 : -1);
    }
  };

  const inArrival = experienceState === 'ARRIVAL';
  const inInspection =
    experienceState === 'INSPECTION' || director.inspectionTarget > 0.5;
  const accentHex = activeWeapon.visualFx.primaryHex;
  const categoryLabel =
    activeWeapon.category === 'core'
      ? 'Core'
      : activeWeapon.category === 'season'
        ? 'Season'
        : 'Relic';

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onWheel={handleStageWheel}
      onDoubleClick={() => {
        if (inInspection) handleResetInspect();
      }}
      className="relative w-full h-[100dvh] min-h-[460px] sm:min-h-[560px] overflow-hidden touch-pan-y bg-[#000000] text-[#FFFFFF] select-none"
    >
      {/* Persistent Single-Stage ARSENAL X 3D WebGL Viewport */}
      <div className="absolute inset-0 z-0">
        <WeaponsStage3D
          director={director}
          archiveEngine={archiveEngine}
          activeWeapon={activeWeapon}
          pointerNdc={pointerNdc}
          explosionSlider={explosionSlider}
          inspectResetNonce={inspectResetNonce}
          inspectZoomDelta={inspectZoomDelta}
          onStateSync={handleStateSync}
          onSelectWeaponById={handleSelectWeaponById}
        />
      </div>

      {/* Minimal Architectural Header Row Below Global TopNav */}
      <div className="absolute top-[calc(64px+var(--safe-top))] md:top-[80px] inset-x-0 z-20 px-5 md:px-10 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-3">
          <div data-shared-target="weapons" className="shrink-0">
            <ConceptMark id="weapons" sizeClassName="w-6 h-6" />
          </div>
          <span className="text-[11px] font-mono-tech uppercase tracking-[0.28em] text-[#A29DAA]">
            WEAPONS SMP
          </span>
          <span className="hidden sm:inline text-[11px] font-mono-tech uppercase tracking-[0.22em] text-[#E0A45B]">
            ARSENAL X
          </span>
        </div>

        {!inArrival && (
          <button
            type="button"
            onClick={() => setDirectoryOpen(true)}
            className="pointer-events-auto flex min-h-[44px] items-center gap-2 px-3.5 py-2 bg-[#070709]/92 border border-white/15 hover:border-white/40 text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[#ECE9F2] transition-colors cursor-pointer"
          >
            <List className="w-3.5 h-3.5" style={{ color: accentHex }} />
            <span>Index</span>
          </button>
        )}
      </div>

      {/* Subtle Arrival Skip / Enter Trigger */}
      {inArrival && (
        <div className="absolute bottom-[max(2rem,var(--safe-bottom))] inset-x-0 z-20 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => {
              director.skipArrival();
              setExperienceState('ARCHIVE');
            }}
            className="pointer-events-auto min-h-[44px] px-5 py-2 border border-white/18 bg-[#000000]/80 hover:border-white/50 text-[10px] font-mono-tech uppercase tracking-[0.28em] text-[#C8C3D0] transition-colors cursor-pointer"
          >
            Skip Arrival
          </button>
        </div>
      )}

      {/* Minimal Bottom Exhibition HUD (Archive + Inspection + Transformation) */}
      {!inArrival && (
        <div className="absolute bottom-[max(1rem,var(--safe-bottom))] inset-x-0 z-20 px-5 md:px-10 flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between pointer-events-none">
          {/* Bottom-Left: Weapon Name + Counter */}
          <div className="space-y-1">
            <div className="flex items-center gap-3 text-[11px] font-mono-tech uppercase tracking-[0.22em] text-[#8E8999]">
              <span className="tabular-nums text-[#D8D4E2]">
                {String(activeWeapon.index).padStart(2, '0')} /{' '}
                {String(WEAPONS_SMP_REGISTRY.length).padStart(2, '0')}
              </span>
              <span style={{ color: accentHex }}>{categoryLabel}</span>
            </div>
            <h1
              ref={titleHeadingRef}
              data-motion-fragment-text="true"
              data-interactive-typo="true"
              className="font-display text-3xl sm:text-5xl tracking-[0.02em] uppercase leading-none text-[#FFFFFF]"
            >
              {activeWeapon.name}
            </h1>
          </div>

          {/* Bottom-Center: Minimal Navigation OR Exploded Deconstruction Control */}
          <div className="flex items-center justify-start sm:justify-center gap-2 pointer-events-auto">
            {!inInspection ? (
              <div className="flex items-center border border-white/15 bg-[#070709]/92">
                <button
                  type="button"
                  onClick={() => stepWeapon(-1)}
                  aria-label="Previous weapon"
                  data-cursor="weapon-selection"
                  data-cursor-accent={accentHex}
                  className="flex min-h-[44px] items-center gap-1.5 px-3.5 py-2.5 text-[11px] font-mono-tech uppercase tracking-[0.18em] text-[#D8D4E2] hover:bg-white/[0.06] hover:text-[#FFFFFF] transition-colors cursor-pointer rivalz-focus"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="h-5 w-[1px] bg-white/12" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => stepWeapon(1)}
                  aria-label="Next weapon"
                  data-cursor="weapon-selection"
                  data-cursor-accent={accentHex}
                  className="flex min-h-[44px] items-center gap-1.5 px-3.5 py-2.5 text-[11px] font-mono-tech uppercase tracking-[0.18em] text-[#D8D4E2] hover:bg-white/[0.06] hover:text-[#FFFFFF] transition-colors cursor-pointer rivalz-focus"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div
                data-cursor="exploded-inspection"
                data-cursor-accent={accentHex}
                className="flex flex-wrap items-center gap-2 border border-white/15 bg-[#070709]/92 px-3 py-2"
              >
                <label className="flex items-center gap-2.5 text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[#C8C3D0]">
                  <Layers className="w-3.5 h-3.5" style={{ color: accentHex }} />
                  <span className="hidden sm:inline">Deconstruct</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(explosionSlider * 100)}
                    onPointerDown={() => {
                      if (!capabilities.isTouchDevice) {
                        setTransientInteraction({
                          mode: 'exploded-inspection',
                          accentHex,
                          source: 'weapons-explode-slider',
                        });
                      }
                    }}
                    onPointerUp={() => {
                      clearTransientIfSource('weapons-explode-slider');
                    }}
                    onChange={(e) => setExplosionSlider(Number(e.target.value) / 100)}
                    aria-label="Exploded view separation"
                    data-cursor="exploded-inspection"
                    className="w-24 sm:w-32 cursor-pointer"
                    style={{ accentColor: accentHex }}
                  />
                  <span className="w-8 text-right tabular-nums text-[#FFFFFF]">
                    {Math.round(explosionSlider * 100)}%
                  </span>
                </label>

                <span className="h-4 w-[1px] bg-white/12" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setInspectZoomDelta((v) => -(Math.abs(v) + 1))}
                  aria-label="Zoom out"
                  data-cursor="zoom"
                  data-cursor-accent={accentHex}
                  className="min-h-[36px] min-w-[36px] px-2 py-1 text-xs font-mono-tech text-[#C8C3D0] hover:text-[#FFFFFF] cursor-pointer rivalz-focus"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => setInspectZoomDelta((v) => Math.abs(v) + 1)}
                  aria-label="Zoom in"
                  data-cursor="zoom"
                  data-cursor-accent={accentHex}
                  className="min-h-[36px] min-w-[36px] px-2 py-1 text-xs font-mono-tech text-[#C8C3D0] hover:text-[#FFFFFF] cursor-pointer rivalz-focus"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleResetInspect}
                  aria-label="Reset camera and deconstruction"
                  data-cursor="model-rotation"
                  data-cursor-accent={accentHex}
                  className="flex min-h-[36px] items-center gap-1 px-2 py-1 text-[10px] font-mono-tech uppercase tracking-[0.14em] text-[#C8C3D0] hover:text-[#FFFFFF] cursor-pointer rivalz-focus"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden md:inline">Reset</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom-Right: Inspect & Info */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={toggleInspection}
              className="flex min-h-[44px] items-center gap-2 px-4 py-2.5 border text-[11px] font-mono-tech uppercase tracking-[0.18em] transition-colors cursor-pointer"
              style={
                inInspection
                  ? {
                      borderColor: accentHex,
                      backgroundColor: accentHex,
                      color: '#000000',
                    }
                  : {
                      borderColor: 'rgba(255,255,255,0.2)',
                      backgroundColor: 'rgba(7,7,9,0.92)',
                      color: '#FFFFFF',
                    }
              }
            >
              {inInspection ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Inspect</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setInfoOpen((o) => !o)}
              aria-expanded={infoOpen}
              className={`flex min-h-[44px] items-center gap-2 px-4 py-2.5 border text-[11px] font-mono-tech uppercase tracking-[0.18em] transition-colors cursor-pointer ${
                infoOpen
                  ? 'border-[#FFFFFF] bg-white/12 text-[#FFFFFF]'
                  : 'border-white/20 bg-[#070709]/92 text-[#D8D4E2] hover:border-white/45 hover:text-[#FFFFFF]'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Info</span>
            </button>
          </div>
        </div>
      )}

      {/* Contextual Verified Weapon Information Layer */}
      <WeaponInfoOverlay
        open={infoOpen && !inArrival}
        weapon={activeWeapon}
        onClose={() => setInfoOpen(false)}
      />

      {/* Searchable 33-Weapon Directory Overlay */}
      <ArsenalDirectoryOverlay
        open={directoryOpen}
        activeWeaponId={activeWeapon.id}
        onSelectWeapon={(id) => handleSelectWeaponById(id, false)}
        onClose={() => setDirectoryOpen(false)}
      />
    </div>
  );
};

export default WeaponsExperiencePage;
