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
  Crosshair,
  Info,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  WEAPONS_BY_ID,
  WEAPONS_RELICS,
  WEAPONS_SMP_REGISTRY,
  type WeaponCategory,
  type WeaponsSmpEntry,
} from '../data/weaponsSmpRegistry';
import {
  WeaponsAbilityEngine,
  type WeaponsHudSnapshot,
} from '../engine/abilities/WeaponsAbilityEngine';
import { weaponsSoundSynth } from '../engine/abilities/WeaponsSoundSynth';
import { useAudio } from '../engine/audio/AudioContext';
import { weaponsModelCache } from '../engine/minecraft/WeaponsModelCache';
import { ConceptMark } from '../components/brand/ConceptMark';
import type { PlayerRigVariant } from '../components/weapons/MinecraftPlayerRig';
import { MinecraftHeartsBar } from '../components/weapons/MinecraftHeartsBar';
import {
  WeaponsStage3D,
  type WeaponsStageStateId,
} from '../components/weapons/WeaponsStage3D';

const STAGE_STATES: Array<{
  id: WeaponsStageStateId;
  num: string;
  label: string;
}> = [
  { id: 'arrival', num: '01', label: 'Arrival' },
  { id: 'archive', num: '02', label: 'Weapon Archive' },
  { id: 'inspection', num: '03', label: 'Inspection' },
  { id: 'ability', num: '04', label: 'Ability Arena' },
  { id: 'progression', num: '05', label: 'Progression' },
  { id: 'relic', num: '06', label: 'Relics' },
];

const PROGRESSION_WEAPON_IDS = [
  'weaving',
  'strength',
  'impact',
  'ancient_blade',
] as const;

export const WeaponsExperiencePage: React.FC = () => {
  const { preferences, toggleMute } = useAudio();

  const [stageState, setStageState] = useState<WeaponsStageStateId>('arrival');
  const [arrivalProgress, setArrivalProgress] = useState(0);
  const [selectedWeaponId, setSelectedWeaponId] = useState<string>(
    WEAPONS_SMP_REGISTRY[0].id,
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | WeaponCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [specsOpen, setSpecsOpen] = useState(false);
  const [skinVariant, setSkinVariant] = useState<PlayerRigVariant>('classic');
  const [pointerNdc, setPointerNdc] = useState({ x: 0, y: 0 });
  const [inspectResetNonce, setInspectResetNonce] = useState(0);
  const [inspectZoomDelta, setInspectZoomDelta] = useState(0);
  const [targetRangeBlocks, setTargetRangeBlocks] = useState(6.2);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    accumDelta: number;
  }>({ active: false, startX: 0, accumDelta: 0 });

  // Persistent 20 TPS ability simulation engine
  const engine = useMemo(() => new WeaponsAbilityEngine('weaving'), []);
  const [hud, setHud] = useState<WeaponsHudSnapshot>(() => engine.getSnapshot());

  // Filtered archive weapon list
  const filteredWeapons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WEAPONS_SMP_REGISTRY.filter((w) => {
      if (categoryFilter !== 'all' && w.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q) ||
        w.weaponClass.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  const activeWeapon: WeaponsSmpEntry = useMemo(
    () => WEAPONS_BY_ID[selectedWeaponId] ?? WEAPONS_SMP_REGISTRY[0],
    [selectedWeaponId],
  );

  const filteredActiveIndex = useMemo(() => {
    if (filteredWeapons.length === 0) return 0;
    const idx = filteredWeapons.findIndex((w) => w.id === activeWeapon.id);
    return idx >= 0 ? idx : 0;
  }, [filteredWeapons, activeWeapon.id]);

  // Keep filtered selection valid when filter changes
  useEffect(() => {
    if (filteredWeapons.length === 0) return;
    const exists = filteredWeapons.some((w) => w.id === selectedWeaponId);
    if (!exists) {
      setSelectedWeaponId(filteredWeapons[0].id);
    }
  }, [filteredWeapons, selectedWeaponId]);

  // Preload active +-3 neighbors lazily whenever selection or filter changes
  useEffect(() => {
    if (filteredWeapons.length > 0) {
      weaponsModelCache.preloadNearbyWeapons(
        filteredActiveIndex,
        filteredWeapons,
        3,
      );
    }
  }, [filteredActiveIndex, filteredWeapons]);

  // Sync active weapon into ability engine
  useEffect(() => {
    engine.setWeapon(activeWeapon.id, true);
    setTargetRangeBlocks(6.2);
  }, [activeWeapon.id, engine]);

  // Subscribe to engine HUD snapshots & Web Audio synth
  useEffect(() => {
    const unsubSnap = engine.onSnapshot((snap) => setHud(snap));
    const unsubAudio = engine.onAudio((cue) => {
      weaponsSoundSynth.play(cue.sound, cue.volume, cue.pitch);
    });
    return () => {
      unsubSnap();
      unsubAudio();
      weaponsSoundSynth.stopAll();
    };
  }, [engine]);

  // Sync sound synthesizer with global AudioContext preferences
  useEffect(() => {
    const effectiveVol = preferences.masterVolume * preferences.sfxVolume;
    weaponsSoundSynth.syncSettings(!preferences.muted, effectiveVol);
  }, [preferences.muted, preferences.masterVolume, preferences.sfxVolume]);

  // Dispose GLB cache & audio on unmount
  useEffect(() => {
    return () => {
      weaponsSoundSynth.stopAll();
      weaponsModelCache.disposeAll();
    };
  }, []);

  const selectWeaponByOffset = useCallback(
    (delta: number) => {
      const list =
        stageState === 'relic'
          ? WEAPONS_RELICS
          : filteredWeapons.length > 0
            ? filteredWeapons
            : WEAPONS_SMP_REGISTRY;
      const curIdx = Math.max(
        0,
        list.findIndex((w) => w.id === selectedWeaponId),
      );
      const nextIdx = ((curIdx + delta) % list.length + list.length) % list.length;
      setSelectedWeaponId(list[nextIdx].id);
    },
    [stageState, filteredWeapons, selectedWeaponId],
  );

  const transitionToState = useCallback(
    (next: WeaponsStageStateId, forceWeaponId?: string) => {
      if (forceWeaponId) {
        setSelectedWeaponId(forceWeaponId);
      } else if (next === 'relic') {
        const cur = WEAPONS_BY_ID[selectedWeaponId];
        if (!cur || cur.category !== 'relic') {
          setSelectedWeaponId(WEAPONS_RELICS[0].id);
        }
      } else if (next === 'progression') {
        const isProg = (PROGRESSION_WEAPON_IDS as readonly string[]).includes(
          selectedWeaponId,
        );
        if (!isProg) {
          setSelectedWeaponId('weaving');
        }
      }

      if (next === 'arrival') {
        setArrivalProgress(0);
      } else if (stageState === 'arrival') {
        setArrivalProgress(1);
      }

      setStageState(next);
    },
    [selectedWeaponId, stageState],
  );

  // Smooth arrival -> archive scroll wheel transition
  const handleStageWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (stageState === 'arrival') {
        const next = Math.min(1, Math.max(0, arrivalProgress + e.deltaY * 0.0022));
        setArrivalProgress(next);
        if (next >= 0.96) {
          setStageState('archive');
        }
      } else if (stageState === 'archive') {
        const dominant = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(dominant) > 22) {
          selectWeaponByOffset(dominant > 0 ? 1 : -1);
        }
      }
    },
    [stageState, arrivalProgress, selectWeaponByOffset],
  );

  // Keyboard shortcuts (safely disabled while typing in search input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') {
        if (e.key === 'Escape') {
          searchInputRef.current?.blur();
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectWeaponByOffset(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectWeaponByOffset(-1);
      } else if (
        (e.key === 'f' || e.key === 'F') &&
        (stageState === 'ability' || stageState === 'progression')
      ) {
        e.preventDefault();
        engine.activateByTrigger(e.shiftKey ? 'Shift + F' : 'F');
      } else if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        const target = STAGE_STATES[idx];
        if (target) {
          transitionToState(target.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine, selectWeaponByOffset, stageState, transitionToState]);

  // Pointer parallax & inertial archive horizontal drag
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    setPointerNdc({ x: nx, y: ny });

    if (dragStateRef.current.active && stageState === 'archive') {
      const dx = e.clientX - dragStateRef.current.startX;
      dragStateRef.current.startX = e.clientX;
      dragStateRef.current.accumDelta += dx;
      if (Math.abs(dragStateRef.current.accumDelta) >= 68) {
        selectWeaponByOffset(dragStateRef.current.accumDelta > 0 ? -1 : 1);
        dragStateRef.current.accumDelta = 0;
      }
    }
  };

  const handleArchivePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stageState !== 'archive') return;
    dragStateRef.current = { active: true, startX: e.clientX, accumDelta: 0 };
  };

  const handleArchivePointerUp = () => {
    dragStateRef.current.active = false;
    dragStateRef.current.accumDelta = 0;
  };

  const accentHex =
    stageState === 'arrival' ? '#F0B44E' : activeWeapon.visualFx.primaryHex;

  const isArenaMode = stageState === 'ability' || stageState === 'progression';
  const showProgressionControls =
    stageState === 'progression' ||
    (PROGRESSION_WEAPON_IDS as readonly string[]).includes(activeWeapon.id);

  // Sync target 0 range slider cleanly into engine
  const handleTargetRangeChange = (blocks: number) => {
    setTargetRangeBlocks(blocks);
    const worldX = engine.caster.x + blocks / 1.4;
    engine.setTargetPosition(0, worldX, 0);
  };

  return (
    <div
      ref={stageContainerRef}
      onWheel={handleStageWheel}
      onPointerMove={handlePointerMove}
      onPointerDown={handleArchivePointerDown}
      onPointerUp={handleArchivePointerUp}
      onPointerCancel={handleArchivePointerUp}
      className="relative w-full h-[100dvh] min-h-[640px] overflow-hidden bg-[#050508] text-[#F4F2F7] select-none"
    >
      {/* Persistent Single-Stage 3D WebGL Renderer */}
      <div className="absolute inset-0 z-0">
        <WeaponsStage3D
          stageState={stageState}
          activeWeapon={activeWeapon}
          filteredWeapons={filteredWeapons}
          filteredActiveIndex={filteredActiveIndex}
          arrivalProgress={arrivalProgress}
          pointerNdc={pointerNdc}
          engine={engine}
          skinVariant={skinVariant}
          inspectResetNonce={inspectResetNonce}
          inspectZoomDelta={inspectZoomDelta}
          onSelectWeaponFromArchive={(id) => {
            if (stageState === 'archive' && id === activeWeapon.id) {
              transitionToState('inspection');
            } else {
              setSelectedWeaponId(id);
            }
          }}
        />
      </div>

      {/* State 01 Arrival Spotlight Cone & Official Logo Reveal */}
      {stageState === 'arrival' && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center pointer-events-none"
          style={{
            opacity: Math.max(0, 1 - arrivalProgress * 1.15),
          }}
        >
          {/* Narrow directional spotlight sweep revealing silhouette */}
          <div
            className="absolute inset-0 transition-opacity duration-500"
            style={{
              background: `radial-gradient(circle 340px at ${50 + pointerNdc.x * 16}% ${46 - pointerNdc.y * 12}%, rgba(240, 180, 78, 0.16), rgba(5, 5, 8, 0.96) 72%)`,
            }}
          />

          <div
            className="relative flex flex-col items-center gap-8 pointer-events-auto"
            style={{
              transform: `translate3d(${pointerNdc.x * 10}px, ${-pointerNdc.y * 8}px, 0) scale(${1 + arrivalProgress * 0.45})`,
            }}
          >
            <ConceptMark
              id="weapons"
              sizeClassName="w-36 h-36 sm:w-44 sm:h-44 md:w-52 md:h-52"
            />
            <div className="text-center space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-[0.34em] text-[#C89B54]">
                Weapons SMP
              </div>
              <h1 className="font-display text-3xl sm:text-5xl tracking-[0.06em] uppercase text-[#F4F2F7]">
                The Arsenal
              </h1>
            </div>

            <button
              type="button"
              onClick={() => transitionToState('archive')}
              className="mt-2 px-6 py-2.5 border border-[#F0B44E]/45 bg-[#09080D]/90 text-[11px] font-mono uppercase tracking-[0.26em] text-[#F4E6CC] hover:border-[#F0B44E] hover:bg-[#141118] transition-colors cursor-pointer"
            >
              Enter Archive
            </button>
          </div>
        </div>
      )}

      {/* Architectural Top Bar: Mobile Stage Switcher + Global Mute + Search/Filter in Archive */}
      <div className="absolute top-[68px] inset-x-0 z-20 px-4 md:px-8 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        {/* Compact Horizontal Stage Nav on < lg screens */}
        <nav
          aria-label="Exhibition States"
          className="flex lg:hidden items-center overflow-x-auto max-w-full border border-white/10 bg-[#08070B]/92 pointer-events-auto"
        >
          {STAGE_STATES.map((st) => {
            const active = stageState === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => transitionToState(st.id)}
                className={`px-3 py-2 text-[10px] font-mono uppercase tracking-[0.16em] whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'text-[#F4F2F7] bg-white/[0.04]'
                    : 'text-[#847F8E] border-transparent hover:text-[#D4D0DC]'
                }`}
                style={{
                  borderBottomColor: active ? accentHex : 'transparent',
                }}
              >
                {st.num} {st.label}
              </button>
            );
          })}
        </nav>

        {/* Archive Search & Category Filters */}
        {stageState === 'archive' ? (
          <div className="ml-auto flex flex-wrap items-center gap-2 pointer-events-auto">
            <div className="relative flex items-center border border-white/12 bg-[#08070B]/92">
              <Search className="w-3.5 h-3.5 ml-2.5 text-[#7A7485]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 33 weapons..."
                className="w-36 sm:w-48 bg-transparent px-2.5 py-1.5 text-xs font-mono text-[#F4F2F7] placeholder:text-[#65606F] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="pr-2 text-[#7A7485] hover:text-[#F4F2F7]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center border border-white/12 bg-[#08070B]/92">
              {(
                [
                  { id: 'all', label: 'All (33)' },
                  { id: 'core', label: 'Core (25)' },
                  { id: 'season', label: 'Season (3)' },
                  { id: 'relic', label: 'Relics (5)' },
                ] as const
              ).map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-[0.14em] transition-colors ${
                      active
                        ? 'text-[#F4F2F7] bg-white/[0.08]'
                        : 'text-[#847F8E] hover:text-[#D5D0DC]'
                    }`}
                    style={
                      active
                        ? { boxShadow: `inset 0 -2px 0 ${accentHex}` }
                        : undefined
                    }
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="ml-auto flex items-center gap-2 pointer-events-auto">
            {stageState !== 'arrival' && (
              <div className="flex items-center border border-white/12 bg-[#08070B]/92">
                <button
                  type="button"
                  onClick={() => selectWeaponByOffset(-1)}
                  aria-label="Previous weapon"
                  className="p-1.5 text-[#A4A0AC] hover:text-[#F4F2F7]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#ECE9E3]">
                  {String(activeWeapon.index).padStart(2, '0')} · {activeWeapon.name}
                </span>
                <button
                  type="button"
                  onClick={() => selectWeaponByOffset(1)}
                  aria-label="Next weapon"
                  className="p-1.5 text-[#A4A0AC] hover:text-[#F4F2F7]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={toggleMute}
              aria-label={preferences.muted ? 'Enable SFX' : 'Mute SFX'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 border border-white/12 bg-[#08070B]/92 text-[10px] font-mono uppercase tracking-[0.16em] text-[#A4A0AC] hover:text-[#F4F2F7]"
            >
              {preferences.muted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" style={{ color: accentHex }} />
              )}
              <span className="hidden sm:inline">
                {preferences.muted ? 'SFX Off' : 'SFX On'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Desktop Left Architectural Index Rail */}
      <aside
        aria-label="Stage navigation"
        className="hidden lg:flex flex-col gap-1.5 fixed left-6 top-1/2 -translate-y-1/2 z-20 pointer-events-auto"
      >
        {STAGE_STATES.map((st) => {
          const active = stageState === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => transitionToState(st.id)}
              className={`group flex items-center gap-3 px-3 py-2 text-left border-l-2 transition-all ${
                active
                  ? 'bg-[#0C0B11]/92 text-[#F4F2F7]'
                  : 'border-white/10 text-[#726E7C] hover:text-[#D5D0DC] hover:border-white/30'
              }`}
              style={active ? { borderLeftColor: accentHex } : undefined}
            >
              <span className="text-[10px] font-mono tracking-[0.2em]">
                {st.num}
              </span>
              <span className="text-[11px] font-mono uppercase tracking-[0.16em]">
                {st.label}
              </span>
            </button>
          );
        })}
      </aside>

      {/* STATE 02: Archive Bottom Minimalist Identity & Navigation */}
      {stageState === 'archive' && (
        <div className="absolute bottom-6 inset-x-0 z-20 px-4 md:px-10 flex flex-col items-center gap-4 pointer-events-none">
          {filteredWeapons.length === 0 ? (
            <div className="px-5 py-3 border border-white/15 bg-[#08070B]/95 text-xs font-mono text-[#A4A0AC] pointer-events-auto">
              No weapons match "{searchQuery}".
            </div>
          ) : (
            <div className="w-full max-w-2xl flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-white/10 pt-4 pointer-events-auto bg-[#050508]/80 px-4 pb-2">
              <div className="space-y-1">
                <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-[0.24em] text-[#8E8999]">
                  <span>
                    {String(filteredActiveIndex + 1).padStart(2, '0')} /{' '}
                    {String(filteredWeapons.length).padStart(2, '0')}
                  </span>
                  <span style={{ color: accentHex }}>
                    {activeWeapon.category} · {activeWeapon.weaponClass}
                  </span>
                </div>
                <h2 className="font-display text-2xl sm:text-4xl tracking-[0.04em] text-[#F4F2F7]">
                  {activeWeapon.name}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectWeaponByOffset(-1)}
                  aria-label="Previous archive weapon"
                  className="p-2.5 border border-white/15 bg-[#09080D] hover:border-white/40 text-[#ECE9E3]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => selectWeaponByOffset(1)}
                  aria-label="Next archive weapon"
                  className="p-2.5 border border-white/15 bg-[#09080D] hover:border-white/40 text-[#ECE9E3]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => transitionToState('inspection')}
                  className="px-4 py-2.5 border border-white/20 bg-[#0D0C12] hover:border-white/45 text-[11px] font-mono uppercase tracking-[0.18em] text-[#F4F2F7]"
                >
                  Inspect
                </button>
                <button
                  type="button"
                  onClick={() => transitionToState('ability')}
                  className="px-4 py-2.5 border text-[11px] font-mono uppercase tracking-[0.18em] text-[#08070B] font-semibold"
                  style={{
                    backgroundColor: accentHex,
                    borderColor: accentHex,
                  }}
                >
                  Ability
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STATE 03: Weapon Inspection Controls & Contextual Disclosure Drawer */}
      {stageState === 'inspection' && (
        <>
          {/* Right Contextual Specifications Drawer */}
          {specsOpen && (
            <aside className="fixed right-4 md:right-8 top-32 z-20 w-[calc(100vw-2rem)] sm:w-80 border border-white/15 bg-[#08070C]/95 p-5 space-y-4 pointer-events-auto max-h-[65vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#8E8999]">
                  Verified Specifications
                </span>
                <button
                  type="button"
                  onClick={() => setSpecsOpen(false)}
                  aria-label="Close specifications"
                  className="text-[#8E8999] hover:text-[#F4F2F7]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7485]">
                    Damage
                  </div>
                  <div className="mt-1 font-mono text-[#ECE9E3]">
                    {activeWeapon.stats.damage}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7485]">
                    Speed
                  </div>
                  <div className="mt-1 font-mono text-[#ECE9E3]">
                    {activeWeapon.stats.attackSpeed}
                  </div>
                </div>
              </div>

              {activeWeapon.stats.enchantments.length > 0 && (
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7485]">
                    Enchantments
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {activeWeapon.stats.enchantments.map((enc) => (
                      <span
                        key={enc}
                        className="px-2 py-0.5 border border-white/15 bg-[#100E16] text-[11px] font-mono text-[#D5D0DC]"
                      >
                        {enc}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7485]">
                  Passive Effects
                </div>
                <ul className="mt-1.5 space-y-1 text-xs text-[#C6C1CE]">
                  {activeWeapon.stats.passiveEffects.map((eff) => (
                    <li key={eff} className="border-l border-white/20 pl-2">
                      {eff}
                    </li>
                  ))}
                </ul>
              </div>

              {activeWeapon.stats.unlockRequirement && (
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7485]">
                    Unlock Requirement
                  </div>
                  <div className="mt-1 text-xs font-mono text-[#F4D392]">
                    {activeWeapon.stats.unlockRequirement}
                  </div>
                </div>
              )}

              {activeWeapon.stats.upgradeCondition && (
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7485]">
                    Upgrade Condition
                  </div>
                  <div className="mt-1 text-xs font-mono text-[#B7E4CE]">
                    {activeWeapon.stats.upgradeCondition}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => transitionToState('ability')}
                className="w-full py-2.5 border text-[11px] font-mono uppercase tracking-[0.2em] text-[#08070B] font-semibold"
                style={{
                  backgroundColor: accentHex,
                  borderColor: accentHex,
                }}
              >
                Enter Ability Arena
              </button>
            </aside>
          )}

          {/* Bottom Inspection Toolbar */}
          <div className="absolute bottom-6 inset-x-0 z-20 px-4 md:px-10 flex justify-center pointer-events-none">
            <div className="flex flex-wrap items-center justify-center gap-2 border border-white/15 bg-[#08070C]/92 px-3 py-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setInspectZoomDelta((v) => Math.abs(v) + 1)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 border border-white/10 hover:border-white/35 text-[11px] font-mono uppercase tracking-[0.14em] text-[#D5D0DC]"
              >
                <ZoomIn className="w-3.5 h-3.5" /> Zoom In
              </button>
              <button
                type="button"
                onClick={() => setInspectZoomDelta((v) => -(Math.abs(v) + 1))}
                className="flex items-center gap-1.5 px-2.5 py-1.5 border border-white/10 hover:border-white/35 text-[11px] font-mono uppercase tracking-[0.14em] text-[#D5D0DC]"
              >
                <ZoomOut className="w-3.5 h-3.5" /> Zoom Out
              </button>
              <button
                type="button"
                onClick={() => setInspectResetNonce((n) => n + 1)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 border border-white/10 hover:border-white/35 text-[11px] font-mono uppercase tracking-[0.14em] text-[#D5D0DC]"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset View
              </button>
              <button
                type="button"
                onClick={() => setSpecsOpen((o) => !o)}
                className={`flex items-center gap-1.5 px-3 py-1.5 border text-[11px] font-mono uppercase tracking-[0.14em] ${
                  specsOpen
                    ? 'border-[#F4F2F7] bg-white/10 text-[#F4F2F7]'
                    : 'border-white/20 text-[#ECE9E3] hover:border-white/45'
                }`}
              >
                <Info className="w-3.5 h-3.5" /> Specifications
              </button>
              <button
                type="button"
                onClick={() => transitionToState('ability')}
                className="flex items-center gap-1.5 px-3.5 py-1.5 border text-[11px] font-mono uppercase tracking-[0.16em] text-[#08070B] font-semibold"
                style={{
                  backgroundColor: accentHex,
                  borderColor: accentHex,
                }}
              >
                <Swords className="w-3.5 h-3.5" /> Ability Experience
              </button>
            </div>
          </div>
        </>
      )}

      {/* STATE 04 + 05: Ability Experience & Progression Arena HUD */}
      {isArenaMode && (
        <>
          {/* Top-Right Live Health, Absorption & Target Prioritization Monitor */}
          <div className="fixed right-4 md:right-8 top-28 z-20 w-64 sm:w-72 border border-white/15 bg-[#08070C]/92 p-3.5 space-y-3 pointer-events-auto max-h-[38vh] overflow-y-auto">
            <MinecraftHeartsBar
              label={`Wielder · ${skinVariant === 'classic' ? 'Classic 4px' : 'Slim 3px'}`}
              healthHp={hud.caster.healthHp}
              maxHealthHp={hud.caster.maxHealthHp}
              absorptionHp={hud.caster.absorptionHp}
              witherCrashActive={hud.caster.symbioteCrashTicks > 0}
            />

            {hud.caster.effects.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {hud.caster.effects.map((eff) => (
                  <span
                    key={eff.id}
                    className="px-1.5 py-0.5 border border-white/15 text-[10px] font-mono text-[#ECE9E3]"
                    style={{ borderLeftColor: eff.colorHex, borderLeftWidth: 2 }}
                  >
                    {eff.label} {(eff.remainingTicks / 20).toFixed(1)}s
                  </span>
                ))}
              </div>
            )}

            <div className="border-t border-white/10 pt-2 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] text-[#8E8999]">
                <span>Arena Targets</span>
                <div className="flex border border-white/12">
                  <button
                    type="button"
                    onClick={() => engine.setTargetMode('duel')}
                    className={`px-2 py-0.5 ${
                      hud.targetMode === 'duel'
                        ? 'bg-white/12 text-[#F4F2F7]'
                        : 'text-[#787283]'
                    }`}
                  >
                    1
                  </button>
                  <button
                    type="button"
                    onClick={() => engine.setTargetMode('multi')}
                    className={`px-2 py-0.5 ${
                      hud.targetMode === 'multi'
                        ? 'bg-white/12 text-[#F4F2F7]'
                        : 'text-[#787283]'
                    }`}
                  >
                    4
                  </button>
                </div>
              </div>

              {hud.targets.map((t) => (
                <MinecraftHeartsBar
                  key={t.index}
                  compact
                  label={`${t.label}${t.infectedTicks > 0 ? ' [INFECTED]' : ''}${t.cobwebTicks > 0 ? ' [SNARED]' : ''}${t.omenMarkedTicks > 0 ? ' [OMEN]' : ''}`}
                  healthHp={t.healthHp}
                  maxHealthHp={t.maxHealthHp}
                />
              ))}
            </div>
          </div>

          {/* Progression Panel (shown in State 05 OR on weaving/strength/impact/ancient_blade) */}
          {showProgressionControls && (
            <div className="fixed left-4 lg:left-48 top-28 z-20 w-64 sm:w-72 border border-white/15 bg-[#08070C]/92 p-3.5 space-y-3 pointer-events-auto">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#8E8999]">
                  Combat Progression
                </span>
                <span
                  className="text-[11px] font-mono"
                  style={{ color: accentHex }}
                >
                  {hud.kills} Kills · {hud.streak} Streak
                </span>
              </div>

              {stageState === 'progression' && (
                <div className="grid grid-cols-2 gap-1">
                  {PROGRESSION_WEAPON_IDS.map((pid) => {
                    const pw = WEAPONS_BY_ID[pid];
                    const active = activeWeapon.id === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setSelectedWeaponId(pid)}
                        className={`px-2 py-1 text-[10px] font-mono text-left border truncate ${
                          active
                            ? 'text-[#F4F2F7] bg-white/10'
                            : 'border-white/10 text-[#847F8E] hover:text-[#ECE9E3]'
                        }`}
                        style={active ? { borderColor: accentHex } : undefined}
                      >
                        {pw.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeWeapon.progressionStages && (
                <div className="space-y-1 text-[11px] font-mono">
                  {activeWeapon.progressionStages.map((st) => {
                    const unlocked =
                      activeWeapon.id === 'impact'
                        ? hud.streak >= st.kills
                        : hud.kills >= st.kills;
                    return (
                      <div
                        key={st.label}
                        className={`flex items-center justify-between px-2 py-1 border-l-2 ${
                          unlocked
                            ? 'bg-white/[0.05] text-[#ECE9E3]'
                            : 'border-white/10 text-[#6F6A7A]'
                        }`}
                        style={
                          unlocked ? { borderLeftColor: accentHex } : undefined
                        }
                      >
                        <span>{st.label}</span>
                        <span className="text-[10px] truncate max-w-[120px]">
                          {st.effect}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => engine.incrementKills()}
                  className="flex-1 py-1.5 border border-white/20 bg-[#14121B] hover:border-white/45 text-[10px] font-mono uppercase tracking-[0.14em] text-[#F4F2F7]"
                >
                  +1 Kill
                </button>
                <button
                  type="button"
                  onClick={() => engine.simulateDeath()}
                  className="px-2.5 py-1.5 border border-[#C84C5B]/50 hover:border-[#C84C5B] text-[10px] font-mono uppercase tracking-[0.14em] text-[#F2A7B0]"
                >
                  Death
                </button>
                <button
                  type="button"
                  onClick={() => engine.resetProgression()}
                  className="px-2.5 py-1.5 border border-white/15 hover:border-white/40 text-[10px] font-mono uppercase tracking-[0.14em] text-[#A4A0AC]"
                >
                  0
                </button>
              </div>
            </div>
          )}

          {/* Bottom Ability Control Deck */}
          <div className="absolute bottom-4 inset-x-0 z-20 px-4 md:px-8 pointer-events-none">
            <div className="mx-auto max-w-5xl border border-white/15 bg-[#08070C]/94 p-3.5 sm:p-4 pointer-events-auto space-y-3 max-h-[38vh] overflow-y-auto">
              {/* Status Line + Simulation Toggles */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="text-xs font-mono text-[#D8D3E0] truncate max-w-full sm:max-w-[52%]">
                  {hud.statusMessage}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Authentic Rules vs Preview Animation Distinction */}
                  <button
                    type="button"
                    onClick={() => engine.setPreviewMode(!hud.previewMode)}
                    className={`px-2.5 py-1 border text-[10px] font-mono uppercase tracking-[0.14em] transition-colors ${
                      hud.previewMode
                        ? 'border-[#F0B44E] bg-[#F0B44E]/15 text-[#F6D59B]'
                        : 'border-white/15 text-[#A4A0AC] hover:text-[#F4F2F7]'
                    }`}
                  >
                    {hud.previewMode ? 'Preview Animation' : 'Authentic Cooldowns'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSkinVariant((v) =>
                        v === 'classic' ? 'slim' : 'classic',
                      )
                    }
                    className="px-2.5 py-1 border border-white/15 text-[10px] font-mono uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-[#F4F2F7]"
                  >
                    Rig: {skinVariant === 'classic' ? 'Classic 4px' : 'Slim 3px'}
                  </button>

                  <button
                    type="button"
                    onClick={() => engine.resetSimulation(false)}
                    className="px-2.5 py-1 border border-white/15 text-[10px] font-mono uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-[#F4F2F7]"
                  >
                    Reset Arena
                  </button>
                </div>
              </div>

              {/* Contextual Physics Controls (Pitch for Tidebreaker, Range for Void Sword) */}
              {(activeWeapon.id === 'tidebreaker' ||
                activeWeapon.id === 'voidfang') && (
                <div className="flex flex-wrap items-center gap-5 border-b border-white/10 pb-2.5 text-[11px] font-mono">
                  {activeWeapon.id === 'tidebreaker' && (
                    <label className="flex items-center gap-3 text-[#C5D8E8]">
                      <Crosshair className="w-3.5 h-3.5 text-[#42A8FF]" />
                      <span>
                        Aim Pitch: {hud.caster.pitchDeg}°{' '}
                        <span className="text-[#789AB8]">
                          ({hud.caster.pitchDeg <= -30 ? 'Skyward Launch' : 'Forward Wave'})
                        </span>
                      </span>
                      <input
                        type="range"
                        min={-85}
                        max={85}
                        value={hud.caster.pitchDeg}
                        onChange={(e) => engine.setPitchDeg(Number(e.target.value))}
                        className="w-28 accent-[#42A8FF]"
                      />
                    </label>
                  )}

                  {activeWeapon.id === 'voidfang' && (
                    <label className="flex items-center gap-3 text-[#D5BEEB]">
                      <span>
                        Target Range: {targetRangeBlocks.toFixed(1)}b{' '}
                        <span className="text-[#8E7AA4]">(10.0b Max)</span>
                      </span>
                      <input
                        type="range"
                        min={2}
                        max={13}
                        step={0.5}
                        value={targetRangeBlocks}
                        onChange={(e) =>
                          handleTargetRangeChange(Number(e.target.value))
                        }
                        className="w-28 accent-[#8A3CFF]"
                      />
                    </label>
                  )}
                </div>
              )}

              {/* Primary Melee Strike + Active Ability Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => engine.triggerPrimaryMelee()}
                  className="flex flex-col justify-between p-2.5 border border-white/15 bg-[#100E16] hover:border-white/40 text-left transition-colors"
                >
                  <div className="flex items-center justify-between w-full text-[10px] font-mono uppercase tracking-[0.16em] text-[#A4A0AC]">
                    <span>[LMB] Strike</span>
                    <span className="text-[#ECE9E3]">Primary</span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-[#F4F2F7]">
                    Melee / Arm Hit
                  </div>
                </button>

                {activeWeapon.abilities.map((ab) => {
                  const cdTicks = hud.cooldownsRemainingTicks[ab.id] ?? 0;
                  const totalCdTicks = hud.cooldownTotalsTicks[ab.id] ?? 1;
                  const onCooldown = !hud.previewMode && cdTicks > 0;
                  const reqKills = ab.unlockKillsRequired ?? 0;
                  const curVal =
                    activeWeapon.id === 'impact' ? hud.streak : hud.kills;
                  const locked = !hud.previewMode && reqKills > 0 && curVal < reqKills;
                  const fillPct = onCooldown
                    ? Math.min(100, (cdTicks / Math.max(1, totalCdTicks)) * 100)
                    : 0;

                  return (
                    <button
                      key={ab.id}
                      type="button"
                      onClick={() => engine.activateAbility(ab.id)}
                      className="relative overflow-hidden flex flex-col justify-between p-2.5 border text-left transition-colors"
                      style={{
                        borderColor: locked
                          ? 'rgba(200,76,91,0.4)'
                          : onCooldown
                            ? 'rgba(255,255,255,0.12)'
                            : `${accentHex}88`,
                        backgroundColor: '#100E16',
                      }}
                    >
                      {onCooldown && (
                        <div
                          className="absolute inset-y-0 left-0 pointer-events-none opacity-15"
                          style={{
                            width: `${fillPct}%`,
                            backgroundColor: accentHex,
                          }}
                        />
                      )}
                      <div className="relative z-10 flex items-center justify-between w-full text-[10px] font-mono uppercase tracking-[0.16em]">
                        <span style={{ color: accentHex }}>[{ab.trigger}]</span>
                        <span className="text-[#ECE9E3]">
                          {locked
                            ? `Req ${reqKills} ${activeWeapon.id === 'impact' ? 'Streak' : 'Kills'}`
                            : onCooldown
                              ? `${(cdTicks / 20).toFixed(1)}s`
                              : `${ab.cooldownSec}s CD · Ready`}
                        </span>
                      </div>
                      <div className="relative z-10 mt-1 text-xs font-medium text-[#F4F2F7]">
                        {ab.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {/* STATE 06: Relic Exhibition HUD */}
      {stageState === 'relic' && (
        <div className="absolute bottom-6 inset-x-0 z-20 px-4 md:px-10 flex flex-col items-center gap-4 pointer-events-none">
          <div className="w-full max-w-3xl border border-white/15 bg-[#08070C]/92 p-4 pointer-events-auto space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em]">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: accentHex }} />
                  <span style={{ color: accentHex }}>Relic Exhibition · Tier 0{WEAPONS_RELICS.findIndex((r) => r.id === activeWeapon.id) + 1}</span>
                </div>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl tracking-[0.04em] text-[#F4F2F7]">
                  {activeWeapon.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => transitionToState('ability', activeWeapon.id)}
                className="px-4 py-2.5 border text-[11px] font-mono uppercase tracking-[0.18em] text-[#08070B] font-semibold"
                style={{
                  backgroundColor: accentHex,
                  borderColor: accentHex,
                }}
              >
                Demonstrate Relic Ability
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 border-t border-white/10 pt-3">
              {WEAPONS_RELICS.map((relic) => {
                const active = relic.id === activeWeapon.id;
                return (
                  <button
                    key={relic.id}
                    type="button"
                    onClick={() => setSelectedWeaponId(relic.id)}
                    className={`px-2.5 py-2 border text-left text-[11px] font-mono truncate transition-colors ${
                      active
                        ? 'text-[#F4F2F7] bg-white/[0.08]'
                        : 'border-white/10 text-[#847F8E] hover:text-[#ECE9E3]'
                    }`}
                    style={
                      active
                        ? { borderColor: relic.visualFx.primaryHex }
                        : undefined
                    }
                  >
                    {relic.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
