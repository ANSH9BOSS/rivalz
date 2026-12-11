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
  Eye,
  Grid3X3,
  ListFilter,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  getSlotStackCount,
  ITEMS_BY_ID,
  RECIPE_ANIMATION_PROFILES,
  RECIPE_DATA_REGISTRY,
  RECIPES_BY_ID,
  RecipeSearchEngine,
  summarizeRecipeIngredients,
  type RecipeDefinition,
} from '../data/recipes.data';
import {
  RecipeDirector,
  type RecipeExperiencePhase,
} from '../engine/recipes/CraftingAnimationEngine';
import { vanillaTextureManager } from '../engine/recipes/VanillaTextureManager';
import { useAudio } from '../engine/audio/AudioContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import { MinecraftItemIcon } from '../components/recipes/MinecraftItemIcon';
import { CraftingTransformSymbol } from '../components/recipes/CraftingTransformSymbol';
import { RecipeFallbackView } from '../components/recipes/RecipeFallbackView';
import {
  RecipesStage3D,
  type HoveredSlotInfo,
} from '../components/recipes/RecipesStage3D';

export const RecipesExperiencePage: React.FC = () => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();

  const director = useMemo(
    () => new RecipeDirector(capabilities.reducedMotion),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    director.reducedMotion = capabilities.reducedMotion;
    if (capabilities.reducedMotion) {
      director.skipArrival();
      setPhase('READY');
    }
  }, [capabilities.reducedMotion, director]);

  const [activeRecipeId, setActiveRecipeId] = useState<string>(
    RECIPE_DATA_REGISTRY[0].id,
  );
  const [prevRecipeId, setPrevRecipeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [phase, setPhase] = useState<RecipeExperiencePhase>(() =>
    capabilities.reducedMotion ? 'READY' : 'ARRIVAL',
  );
  const [hoveredSlot, setHoveredSlot] = useState<HoveredSlotInfo | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [inspectResetNonce, setInspectResetNonce] = useState(0);
  const [inspectZoomDelta, setInspectZoomDelta] = useState(0);
  const [showOriginalModal, setShowOriginalModal] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [pointerNdc, setPointerNdc] = useState({ x: 0, y: 0 });
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeRecipe: RecipeDefinition = useMemo(
    () => RECIPES_BY_ID[activeRecipeId] ?? RECIPE_DATA_REGISTRY[0],
    [activeRecipeId],
  );
  const prevRecipe: RecipeDefinition | null = useMemo(
    () => (prevRecipeId ? RECIPES_BY_ID[prevRecipeId] ?? null : null),
    [prevRecipeId],
  );
  const filteredRecipes = useMemo(
    () => RecipeSearchEngine.filter(searchQuery, RECIPE_DATA_REGISTRY),
    [searchQuery],
  );
  const ingredientsSummary = useMemo(
    () => summarizeRecipeIngredients(activeRecipe),
    [activeRecipe],
  );

  // Release cached vanilla textures cleanly when leaving Recipes page
  useEffect(() => {
    return () => {
      vanillaTextureManager.disposeAll();
    };
  }, []);

  const selectRecipe = useCallback(
    (nextId: string) => {
      if (nextId === activeRecipeId) return;
      playSfx('click');
      setPrevRecipeId(activeRecipeId);
      setActiveRecipeId(nextId);
      setHoveredSlot(null);
      setSelectedSlot(null);
      director.triggerRecipeSwitch();
      setMobileDrawerOpen(false);
    },
    [activeRecipeId, director, playSfx],
  );

  const stepRecipe = useCallback(
    (delta: -1 | 1) => {
      const list = filteredRecipes.length > 0 ? filteredRecipes : RECIPE_DATA_REGISTRY;
      const curIdx = Math.max(
        0,
        list.findIndex((r) => r.id === activeRecipeId),
      );
      const nextIdx = (curIdx + delta + list.length) % list.length;
      const next = list[nextIdx];
      if (next) selectRecipe(next.id);
    },
    [activeRecipeId, filteredRecipes, selectRecipe],
  );

  const handleCraftPreview = useCallback(() => {
    playSfx('click');
    const profile = RECIPE_ANIMATION_PROFILES[activeRecipe.animationProfileId];
    director.triggerCraftPreview(profile);
    setPhase(capabilities.reducedMotion ? 'CRAFTED' : 'CRAFTING_LIFT');
  }, [activeRecipe.animationProfileId, capabilities.reducedMotion, director, playSfx]);

  const handleReset = useCallback(() => {
    playSfx('click');
    director.resetRecipe();
    setSelectedSlot(null);
    setHoveredSlot(null);
    setPhase('READY');
  }, [director, playSfx]);

  const handleToggleInspect = useCallback(() => {
    playSfx('click');
    const inspecting = director.toggleInspect();
    setPhase(inspecting ? 'INSPECT' : director.craftProgress >= 0.99 ? 'CRAFTED' : 'READY');
    if (inspecting) {
      setInspectResetNonce((n) => n + 1);
    }
  }, [director, playSfx]);

  // Keyboard shortcuts (disabled while typing inside search input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isTyping) {
        if (e.key === 'Escape') {
          searchInputRef.current?.blur();
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        stepRecipe(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stepRecipe(-1);
      } else if (e.key === 'Escape') {
        if (showOriginalModal) {
          setShowOriginalModal(false);
        } else if (director.isInspecting) {
          handleToggleInspect();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    director.isInspecting,
    handleToggleInspect,
    showOriginalModal,
    stepRecipe,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (capabilities.isTouchDevice || capabilities.reducedMotion) return;
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    setPointerNdc({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  const selectedSlotItemId =
    selectedSlot !== null ? activeRecipe.slots[selectedSlot] : null;
  const selectedSlotSpec = selectedSlotItemId
    ? ITEMS_BY_ID[selectedSlotItemId]
    : null;
  const isCraftingNow =
    phase === 'CRAFTING_LIFT' ||
    phase === 'CRAFTING_CONVERGE' ||
    phase === 'CRAFTING_MATERIALIZE';
  const useStatic2DFallback = webglFailed || capabilities.reducedMotion;
  const isInspecting = phase === 'INSPECT';

  return (
    <div
      onPointerMove={handlePointerMove}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#000000] text-[#F5F4F8] select-none"
    >
      {/* Fullscreen Interactive 3D Stage (or crisp accessible 2D Crafting Grid fallback) */}
      <div className="absolute inset-0">
        {!useStatic2DFallback ? (
          <RecipesStage3D
            recipe={activeRecipe}
            prevRecipe={prevRecipe}
            director={director}
            pointerNdc={pointerNdc}
            inspectResetNonce={inspectResetNonce}
            inspectZoomDelta={inspectZoomDelta}
            onPhaseSync={setPhase}
            onHoverSlot={setHoveredSlot}
            onSelectSlot={setSelectedSlot}
            selectedSlot={selectedSlot}
            onWebGLFallback={() => setWebglFailed(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-4 pt-20 pb-24">
            <RecipeFallbackView
              recipe={activeRecipe}
              heading="2D Crafting Schematic"
            />
          </div>
        )}

        {/* Custom Metallic-White & Violet Transformation Emblem between Crafting Table & Output */}
        {!isInspecting && !useStatic2DFallback && (
          <div className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 md:left-[55%] md:top-[50%] z-10">
            <CraftingTransformSymbol
              phase={phase}
              orientation="responsive-stage"
            />
          </div>
        )}
      </div>

      {/* Subtle hover readout over 3D Crafting Table slot */}
      {hoveredSlot && !isInspecting && !useStatic2DFallback && (
        <div
          className="pointer-events-none fixed z-30 border border-[#8429E8]/60 bg-[#050408] px-3 py-1.5 text-xs shadow-lg"
          style={{
            left: Math.min(window.innerWidth - 200, hoveredSlot.screenX + 14),
            top: Math.max(76, hoveredSlot.screenY - 34),
          }}
        >
          <div className="flex items-center gap-2">
            <MinecraftItemIcon itemId={hoveredSlot.itemId} size={18} />
            <span className="font-medium text-white">
              {ITEMS_BY_ID[hoveredSlot.itemId].name}
            </span>
            <span className="font-mono-tech text-[#A855F7] tabular-nums">
              ×{hoveredSlot.countInRecipe}
            </span>
          </div>
        </div>
      )}

      {/* Left Compact Recipe Directory (Desktop Rail) */}
      {!isInspecting && (
        <aside
          aria-label="Custom crafting recipes"
          className="hidden md:flex fixed left-5 top-[88px] bottom-[84px] z-20 w-[264px] flex-col border border-white/[0.1] bg-[#060509]"
        >
          {/* Directory Header + Search */}
          <div className="border-b border-white/[0.08] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#8E8B98]">
                Custom Recipes
              </span>
              <span className="font-mono-tech text-[10px] text-[#A855F7] tabular-nums">
                {filteredRecipes.length}/{RECIPE_DATA_REGISTRY.length}
              </span>
            </div>

            <div className="relative flex items-center">
              <Search
                size={13}
                className="pointer-events-none absolute left-2.5 text-[#726E7C]"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item or ingredient..."
                aria-label="Search custom crafting recipes"
                className="w-full border border-white/[0.1] bg-black py-1.5 pl-8 pr-7 text-xs text-white placeholder-[#5C5866] focus:border-[#8429E8] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 text-[#726E7C] hover:text-white"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable 17-Recipe Selector List */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
            {filteredRecipes.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#726E7C]">
                No matching recipes.
              </div>
            ) : (
              filteredRecipes.map((r) => {
                const active = r.id === activeRecipe.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectRecipe(r.id)}
                    onMouseEnter={() => playSfx('hover')}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors rivalz-focus ${
                      active
                        ? 'bg-[#8429E8]/16 text-white'
                        : 'text-[#B5B2C0] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`h-4 w-[2px] shrink-0 transition-colors ${
                          active ? 'bg-[#8429E8]' : 'bg-transparent'
                        }`}
                      />
                      <MinecraftItemIcon itemId={r.outputId} size={22} />
                      <span className="truncate text-xs font-medium">
                        {r.name}
                      </span>
                    </div>
                    <span
                      className={`font-mono-tech text-[11px] tabular-nums shrink-0 ${
                        active ? 'text-[#C084FC] font-semibold' : 'text-[#726E7C]'
                      }`}
                    >
                      ×{r.outputCount}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Top-Right Compact Output Nameplate & Required Ingredients (Desktop) */}
      {!isInspecting && (
        <aside
          aria-label="Selected recipe details"
          className="hidden lg:flex fixed right-6 top-[88px] z-20 w-[252px] flex-col border border-white/[0.1] bg-[#060509] p-4"
        >
          <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                Recipe {String(activeRecipe.order).padStart(2, '0')} / 17
              </div>
              <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-white">
                {activeRecipe.name}
              </h1>
              <div className="mt-0.5 font-mono-tech text-[10px] text-[#726E7C]">
                {activeRecipe.outputId}
              </div>
            </div>
            <span className="border border-[#8429E8]/50 bg-[#8429E8]/15 px-2 py-0.5 font-mono-tech text-xs font-bold text-[#D8B4FE] tabular-nums">
              ×{activeRecipe.outputCount}
            </span>
          </div>

          <div className="mt-3">
            <div className="mb-2 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
              Ingredients
            </div>
            <ul className="space-y-1.5">
              {ingredientsSummary.map(({ item, count }) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs text-[#DFDCE8]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <MinecraftItemIcon itemId={item.id} size={18} />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#A855F7] tabular-nums">
                    ×{count}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {selectedSlotSpec && selectedSlot !== null && (
            <div className="mt-3.5 border-t border-[#8429E8]/35 pt-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#A855F7]">
                  Slot {Math.floor(selectedSlot / 3) + 1}×{(selectedSlot % 3) + 1}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    director.selectedSlot = null;
                    setSelectedSlot(null);
                  }}
                  className="text-[10px] font-mono-tech text-[#726E7C] hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs text-white">
                <span className="flex items-center gap-2">
                  <MinecraftItemIcon itemId={selectedSlotSpec.id} size={18} />
                  <span className="font-medium">{selectedSlotSpec.name}</span>
                </span>
                <span className="font-mono-tech text-[11px] text-[#A855F7] tabular-nums">
                  ×{getSlotStackCount(activeRecipe, selectedSlot)}
                </span>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Mobile Header Strip showing Active Recipe + Prev/Next */}
      {!isInspecting && (
        <div className="md:hidden fixed top-[calc(64px+var(--safe-top))] inset-x-3 z-20 flex items-center justify-between gap-2 border border-white/[0.1] bg-[#060509] px-2 py-1.5">
          <button
            type="button"
            onClick={() => stepRecipe(-1)}
            aria-label="Previous recipe"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-[#A4A0AC] hover:text-white"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 text-center"
          >
            <MinecraftItemIcon itemId={activeRecipe.outputId} size={20} />
            <span className="truncate font-display text-sm font-bold text-white">
              {activeRecipe.name}
            </span>
            <span className="font-mono-tech text-xs text-[#A855F7] tabular-nums">
              ×{activeRecipe.outputCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => stepRecipe(1)}
            aria-label="Next recipe"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-[#A4A0AC] hover:text-white"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Inspector Mode Top Label & Zoom Controls */}
      {isInspecting && (
        <div className="fixed top-[84px] inset-x-4 z-20 flex flex-col items-center pointer-events-none">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#A855F7]">
            360° Output Inspector
          </div>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
            {activeRecipe.name}{' '}
            <span className="font-mono-tech text-base text-[#C084FC]">
              ×{activeRecipe.outputCount}
            </span>
          </h2>
          <p className="mt-1 text-[11px] text-[#8E8B98]">
            Drag to rotate · Scroll or pinch to zoom
          </p>
        </div>
      )}

      {/* Bottom Minimal Action Dock */}
      <div className="fixed bottom-[max(0.75rem,var(--safe-bottom))] inset-x-3 md:inset-x-6 z-20 flex items-center justify-center pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 border border-white/[0.12] bg-[#060509] px-2.5 py-2">
          {!isInspecting ? (
            <>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="md:hidden inline-flex min-h-[44px] items-center gap-1.5 border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#E8E6F0] hover:border-[#8429E8] hover:text-white transition-colors rivalz-focus"
              >
                <ListFilter size={13} />
                <span>Recipes</span>
              </button>

              <button
                type="button"
                onClick={handleCraftPreview}
                disabled={isCraftingNow}
                className="inline-flex min-h-[44px] items-center gap-1.5 bg-[#8429E8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9333EA] disabled:opacity-50 transition-colors rivalz-focus"
              >
                <Play size={12} fill="currentColor" />
                <span>{phase === 'CRAFTED' ? 'Replay' : 'Craft Preview'}</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#DFDCE8] hover:border-white/35 hover:text-white transition-colors rivalz-focus"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>

              {!useStatic2DFallback && (
                <button
                  type="button"
                  onClick={handleToggleInspect}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#DFDCE8] hover:border-[#8429E8] hover:text-white transition-colors rivalz-focus"
                >
                  <Eye size={13} />
                  <span>Inspect</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  setShowOriginalModal(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#A4A0AC] hover:border-white/30 hover:text-white transition-colors rivalz-focus"
              >
                <Grid3X3 size={13} />
                <span className="hidden sm:inline">Original Recipe</span>
                <span className="sm:hidden">2D</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setInspectZoomDelta((d) => (d < 0 ? d - 1 : -1))}
                aria-label="Zoom out"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border border-white/[0.12] px-2.5 py-1.5 text-xs text-[#E8E6F0] hover:border-[#8429E8]"
              >
                <Minimize2 size={12} />
              </button>
              <button
                type="button"
                onClick={() => setInspectZoomDelta((d) => (d > 0 ? d + 1 : 1))}
                aria-label="Zoom in"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border border-white/[0.12] px-2.5 py-1.5 text-xs text-[#E8E6F0] hover:border-[#8429E8]"
              >
                <Maximize2 size={12} />
              </button>
              <button
                type="button"
                onClick={() => setInspectResetNonce((n) => n + 1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#DFDCE8] hover:border-white/35 hover:text-white"
              >
                <RotateCcw size={12} />
                <span>Reset View</span>
              </button>
              <button
                type="button"
                onClick={handleToggleInspect}
                className="inline-flex min-h-[44px] items-center gap-1.5 bg-[#8429E8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9333EA]"
              >
                <span>Back to Table</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Portrait Recipe Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select custom recipe"
          className="md:hidden fixed inset-0 z-50 flex flex-col bg-black/95 p-4 pt-[calc(1rem+var(--safe-top))] pb-[max(1rem,var(--safe-bottom))]"
        >
          <div className="flex items-center justify-between border-b border-white/[0.1] pb-3">
            <span className="font-mono-tech text-xs uppercase tracking-[0.16em] text-[#A855F7]">
              Custom Recipes ({filteredRecipes.length})
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close recipe list"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/15 p-1.5 text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="my-3 relative flex items-center">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 text-[#726E7C]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item or ingredient..."
              className="w-full border border-white/15 bg-[#08070B] py-2 pl-9 pr-8 text-sm text-white placeholder-[#5C5866] focus:border-[#8429E8] focus:outline-none"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06] border border-white/[0.08]">
            {filteredRecipes.map((r) => {
              const active = r.id === activeRecipe.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => selectRecipe(r.id)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left ${
                    active ? 'bg-[#8429E8]/20 text-white' : 'text-[#CFCCD8]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <MinecraftItemIcon itemId={r.outputId} size={24} />
                    <span className="text-sm font-medium">{r.name}</span>
                  </span>
                  <span className="font-mono-tech text-xs text-[#A855F7] tabular-nums">
                    ×{r.outputCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Secondary Original Recipe Schematic Reference Modal */}
      {showOriginalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeRecipe.name} original recipe view`}
          onClick={() => setShowOriginalModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[540px]"
          >
            <button
              type="button"
              onClick={() => setShowOriginalModal(false)}
              aria-label="Close recipe schematic"
              className="absolute right-3 top-3 z-10 border border-white/15 bg-black p-1.5 text-[#A4A0AC] hover:text-white"
            >
              <X size={14} />
            </button>
            <RecipeFallbackView
              recipe={activeRecipe}
              heading="Original Recipe Schematic"
              showMissingScreenshotNotice
            />
          </div>
        </div>
      )}
    </div>
  );
};
