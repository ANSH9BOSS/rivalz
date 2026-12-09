import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  WEAPON_RECONSTRUCTIONS,
  type WeaponReconstructionSpec,
} from '../../../data/corruptedReconstructionRegistry';
import { type EmbeddedWeaponEntry } from '../../../data/weaponArsenalRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';
import { useCinematicDirector } from '../../../engine/director/CinematicDirectorContext';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import { usePerformance } from '../../../engine/performance/PerformanceContext';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';
import { MaskedSlideText } from '../corruptions/MaskedSlideText';
import {
  MythicalWeaponsStage3D,
  type WeaponLoadStatus,
  type WeaponsRuntimeState,
} from './MythicalWeaponsStage3D';

const WEAPONS = WEAPON_RECONSTRUCTIONS;

function modIndex(idx: number, len = WEAPONS.length): number {
  return ((idx % len) + len) % len;
}

function nearestEquivalentTarget(
  currentFloat: number,
  targetIdx: number,
  len = WEAPONS.length,
): number {
  const baseMod = ((currentFloat % len) + len) % len;
  let diff = targetIdx - baseMod;
  if (diff > len / 2) diff -= len;
  if (diff < -len / 2) diff += len;
  return currentFloat + diff;
}

function buildWeaponSwitchTimeline(
  weapon: WeaponReconstructionSpec,
  rt: WeaponsRuntimeState,
  reducedMotion: boolean,
): gsap.core.Timeline {
  const tl = gsap.timeline();

  rt.darken = 0;
  rt.displacement = 0;
  rt.shockwave = 0;
  rt.lightSweep = 0;
  rt.haloExpand = 0;
  rt.pedestalShake = 0;
  rt.daggerRotYOffset = 0;
  rt.bladeElevateY = 0;
  rt.maceDropY = 0;
  rt.camPushZ = 0;
  rt.camTiltY = 0;
  rt.camImpulseY = 0;

  if (reducedMotion) return tl;

  if (weapon.id === 'heavy_dagger') {
    rt.daggerRotYOffset = -0.68;
    tl.to(rt, { darken: 0.65, duration: 0.18, ease: 'power2.in' }, 0)
      .to(rt, { lightSweep: 1, haloExpand: 0.42, duration: 0.42, ease: 'power3.out' }, 0.08)
      .to(rt, { camPushZ: -0.45, daggerRotYOffset: 0, duration: 0.48, ease: 'expo.out' }, 0.08)
      .to(rt, { camPushZ: 0, darken: 0, haloExpand: 0, duration: 0.5, ease: 'power2.out' }, 0.46);
    return tl;
  }

  if (weapon.id === 'heavy_blade') {
    rt.bladeElevateY = -0.28;
    tl.to(rt, { displacement: 0.9, haloExpand: 0.72, duration: 0.46, ease: 'power2.out' }, 0)
      .to(rt, { bladeElevateY: 0, duration: 0.62, ease: 'power3.out' }, 0.1)
      .to(rt, { camTiltY: 0.22, camPushZ: -0.35, lightSweep: 1, duration: 0.54, ease: 'power2.out' }, 0.12)
      .to(
        rt,
        { displacement: 0, haloExpand: 0, camTiltY: 0, camPushZ: 0, duration: 0.56, ease: 'power3.out' },
        0.58,
      );
    return tl;
  }

  // Smooth weighted Mace reveal without jarring vertical shake or camera jitter
  rt.maceDropY = 0.65;
  tl.to(rt, { maceDropY: -0.04, duration: 0.42, ease: 'power3.out' }, 0.02)
    .to(rt, { maceDropY: 0, duration: 0.32, ease: 'sine.out' }, 0.44)
    .to(rt, { shockwave: 1, haloExpand: 0.42, duration: 0.62, ease: 'power3.out' }, 0.38)
    .to(rt, { haloExpand: 0, duration: 0.46, ease: 'power2.out' }, 0.72)
    .to(rt, { lightSweep: 1, duration: 0.5, ease: 'power2.out' }, 0.42);

  return tl;
}

export interface ArsenalChamberProps {
  isActive?: boolean;
  isInteractive?: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

export const MythicalWeaponsExhibition: React.FC<ArsenalChamberProps> = ({
  isActive = true,
  isInteractive = true,
  morphRef,
}) => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { preservedStateRef, updatePreservedState } = useCinematicDirector();

  const initialWeaponIdx = preservedStateRef.current.selectedWeaponIndex;
  const [activeIndex, setActiveIndex] = useState(initialWeaponIdx);
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [inspectMode, setInspectMode] = useState(
    () => preservedStateRef.current.weaponInspectMode,
  );
  const [zoomDistance, setZoomDistance] = useState(
    () => preservedStateRef.current.weaponZoomDistance,
  );
  const [resetCounter, setResetCounter] = useState(0);
  const [, setModelStatuses] = useState<
    Record<EmbeddedWeaponEntry['id'], WeaponLoadStatus>
  >({} as Record<EmbeddedWeaponEntry['id'], WeaponLoadStatus>);

  const stageBoxRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    startFloat: initialWeaponIdx,
    horizontalLocked: false,
  });

  const carouselTweenRef = useRef<gsap.core.Tween | null>(null);
  const weaponTlRef = useRef<gsap.core.Timeline | null>(null);

  const runtimeRef = useRef<WeaponsRuntimeState>({
    carouselFloat: initialWeaponIdx,
    carouselVelocity: 0,
    darken: 0,
    displacement: 0,
    shockwave: 0,
    lightSweep: 0,
    haloExpand: 0,
    pedestalShake: 0,
    daggerRotYOffset: 0,
    bladeElevateY: 0,
    maceDropY: 0,
    camPushZ: 0,
    camTiltY: 0,
    camImpulseY: 0,
  });

  const activeWeapon = WEAPONS[activeIndex] ?? WEAPONS[0];

  const playWeaponAudioCue = useCallback(
    (weaponId: EmbeddedWeaponEntry['id']) => {
      if (weaponId === 'heavy_dagger') playSfx('weapon-dagger');
      else if (weaponId === 'heavy_blade') playSfx('weapon-blade');
      else playSfx('weapon-mace');
    },
    [playSfx],
  );

  const selectWeapon = useCallback(
    (rawIndex: number, fromUser = true) => {
      const nextIdx = modIndex(rawIndex);
      const weapon = WEAPONS[nextIdx];
      const diff = (nextIdx - activeIndex + WEAPONS.length) % WEAPONS.length;
      setNavDirection(diff === WEAPONS.length - 1 ? -1 : 1);

      carouselTweenRef.current?.kill();
      weaponTlRef.current?.kill();

      setActiveIndex(nextIdx);

      const rt = runtimeRef.current;
      const targetFloat = nearestEquivalentTarget(rt.carouselFloat, nextIdx);

      carouselTweenRef.current = gsap.to(rt, {
        carouselFloat: targetFloat,
        duration: capabilities.reducedMotion ? 0.05 : 0.85,
        ease: 'power3.out',
        onUpdate: () => {
          rt.carouselVelocity *= 0.9;
        },
        onComplete: () => {
          rt.carouselVelocity = 0;
        },
      });

      weaponTlRef.current = buildWeaponSwitchTimeline(
        weapon,
        rt,
        capabilities.reducedMotion,
      );

      if (fromUser) playWeaponAudioCue(weapon.id);
    },
    [activeIndex, capabilities.reducedMotion, playWeaponAudioCue],
  );

  useEffect(() => {
    updatePreservedState({
      selectedWeaponIndex: activeIndex,
      weaponInspectMode: inspectMode,
      weaponZoomDistance: zoomDistance,
    });
  }, [activeIndex, inspectMode, zoomDistance, updatePreservedState]);

  useEffect(() => {
    weaponTlRef.current = buildWeaponSwitchTimeline(
      WEAPONS[activeIndex] ?? WEAPONS[0],
      runtimeRef.current,
      capabilities.reducedMotion,
    );
    return () => {
      carouselTweenRef.current?.kill();
      weaponTlRef.current?.kill();
    };
  }, [capabilities.reducedMotion]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isInteractive || inspectMode) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    carouselTweenRef.current?.kill();
    const d = dragStateRef.current;
    d.active = true;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.lastX = e.clientX;
    d.lastTime = performance.now();
    d.startFloat = runtimeRef.current.carouselFloat;
    d.horizontalLocked = false;
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stageBoxRef.current) {
      const rect = stageBoxRef.current.getBoundingClientRect();
      pointerRef.current.x =
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerRef.current.y = -(
        ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 -
        1
      );
    }

    const d = dragStateRef.current;
    if (!d.active || inspectMode) return;

    const dxTotal = e.clientX - d.startX;
    const dyTotal = e.clientY - d.startY;
    if (!d.horizontalLocked) {
      if (Math.abs(dyTotal) > Math.abs(dxTotal) * 1.1 && Math.abs(dyTotal) > 8) {
        d.active = false;
        return;
      }
      if (Math.abs(dxTotal) > 6) d.horizontalLocked = true;
      else return;
    }

    const width = Math.max(280, stageBoxRef.current?.clientWidth ?? 900);
    const now = performance.now();
    const dt = Math.max(8, now - d.lastTime);
    const instVel = ((e.clientX - d.lastX) / dt) * 16;

    d.lastX = e.clientX;
    d.lastTime = now;

    runtimeRef.current.carouselFloat = d.startFloat + (-dxTotal / width) * 1.65;
    runtimeRef.current.carouselVelocity = Math.max(-2.0, Math.min(2.0, -instVel * 0.08));
  };

  const handleStagePointerUp = () => {
    const d = dragStateRef.current;
    if (!d.active) return;
    d.active = false;
    if (!d.horizontalLocked) return;

    const rt = runtimeRef.current;
    const momentumIdx = Math.round(rt.carouselFloat + rt.carouselVelocity * 0.55);
    selectWeapon(momentumIdx, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (inspectMode) setInspectMode(false);
      selectWeapon(activeIndex + 1, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (inspectMode) setInspectMode(false);
      selectWeapon(activeIndex - 1, true);
    } else if (e.key === 'Escape' && inspectMode) {
      setInspectMode(false);
    }
  };

  const enterInspectMode = useCallback(() => {
    playSfx('weapon-metallic');
    setZoomDistance(3.05);
    setInspectMode(true);
  }, [playSfx]);

  const resetView = () => {
    playSfx('weapon-metallic');
    setInspectMode(false);
    setZoomDistance(3.25);
    setResetCounter((c) => c + 1);
  };

  return (
    <div
      id="chamber-arsenal"
      onKeyDown={handleKeyDown}
      tabIndex={isInteractive ? 0 : -1}
      aria-label="Chapter 03: Mythical Arsenal 3D Exhibition"
      className="relative h-full w-full overflow-hidden bg-[#050507] text-[#F0EDF5] outline-none"
    >
      {/* Full-Viewport Obsidian Hall & Three Pedestals */}
      <div
        ref={stageBoxRef}
        data-cursor={inspectMode && isInteractive ? 'drag' : 'inspect'}
        data-cursor-label={
          inspectMode && isInteractive
            ? `Rotate ${activeWeapon.name}`
            : `Inspect ${activeWeapon.name}`
        }
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onPointerLeave={() => {
          pointerRef.current.x = 0;
          pointerRef.current.y = 0;
          handleStagePointerUp();
        }}
        className="relative h-full w-full overflow-hidden select-none touch-pan-y"
      >
        <MythicalWeaponsStage3D
          weapons={WEAPONS}
          activeIndex={activeIndex}
          isVisible={isActive}
          inspectMode={inspectMode && isInteractive}
          autoRotateIdle
          zoomDistance={zoomDistance}
          resetCounter={resetCounter}
          isMobile={capabilities.isMobileViewport}
          isSoftwareGl={capabilities.isSoftwareGl}
          reducedMotion={capabilities.reducedMotion}
          pointerRef={pointerRef}
          runtimeRef={runtimeRef}
          morphRef={morphRef}
          onSelectSlot={(idx) => selectWeapon(idx, true)}
          onInspectSelected={enterInspectMode}
          onModelStatusesChange={setModelStatuses}
        />

        {/* Restrained Perimeter Hairline Frame & Center Purple Diamonds */}
        <svg
          viewBox="0 0 1200 680"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        >
          <path
            d="M 28 18 L 570 18 M 630 18 L 1172 18 L 1184 30 L 1184 650 L 1172 662 L 630 662 M 570 662 L 28 662 L 16 650 L 16 30 Z"
            fill="none"
            stroke="rgba(168, 85, 247, 0.22)"
            strokeWidth="1"
          />
        </svg>
      </div>

      {/* IN-STAGE TOP HUD: Active Weapon Title & Verified Identity */}
      <div className="pointer-events-none absolute top-[98px] lg:top-[82px] inset-x-0 z-20 px-4 sm:px-8 lg:px-14">
        <div className="mx-auto max-w-[1380px] flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#8D8996]">
              Chapter 03 · Mythical Arsenal ({String(activeIndex + 1).padStart(2, '0')} / 03)
            </p>
            <MaskedSlideText
              textKey={`ch3-title-${activeWeapon.id}`}
              direction={navDirection}
              reducedMotion={capabilities.reducedMotion}
            >
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
                {activeWeapon.name}
              </h2>
            </MaskedSlideText>
          </div>

          <MaskedSlideText
            textKey={`ch3-desc-${activeWeapon.id}`}
            direction={navDirection}
            reducedMotion={capabilities.reducedMotion}
            className="sm:max-w-[48ch] pr-0.5"
          >
            <p className="text-xs sm:text-sm text-[#A8A3B3] sm:text-right">
              {activeWeapon.verifiedIdentity}
            </p>
          </MaskedSlideText>
        </div>
      </div>

      {/* IN-STAGE BOTTOM HUD: Base Material Pixel Readout + Controls Bar */}
      <div
        className={`absolute bottom-4 sm:bottom-5 inset-x-0 z-20 px-4 sm:px-8 lg:px-14 ${
          isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="mx-auto max-w-[1380px] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Verified Metadata Strip */}
          <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/[0.1] pt-2 lg:border-t-0 lg:pt-0 text-xs">
            <div className="flex items-center gap-2">
              <img
                src={minecraftAssetEngine.getSpriteUrl(activeWeapon.baseMaterial)}
                alt={activeWeapon.baseMaterial}
                width={16}
                height={16}
                className="pixel-art w-4 h-4 shrink-0 select-none"
              />
              <dd className="font-mono-tech text-[#F0EDF5]">
                {activeWeapon.baseMaterial}
              </dd>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-[#8D8996]">
              <dt className="uppercase tracking-[0.12em]">Model</dt>
              <dd className="font-mono-tech text-[#D0CBD9]">
                {activeWeapon.modelIdentifier}
              </dd>
            </div>
            <div className="flex items-center gap-2 text-[#8D8996]">
              <dt className="uppercase tracking-[0.12em]">CMD</dt>
              <dd className="font-mono-tech text-[#F0EDF5] tabular-nums">
                {activeWeapon.customModelData}
              </dd>
            </div>
          </dl>

          {/* Interactive Controls Bar */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (inspectMode) setInspectMode(false);
                selectWeapon(activeIndex - 1, true);
              }}
              aria-label="Previous weapon"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border border-white/[0.16] bg-[#08070D]/90 text-[#F0EDF5] hover:border-[#873CFF] transition-colors rivalz-focus"
            >
              <ChevronLeft size={13} />
              <span>Prev</span>
            </button>

            <div
              role="tablist"
              aria-label="Mythical Arsenal weapons"
              className="flex items-center gap-2 px-1.5"
            >
              {WEAPONS.map((w, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={w.id}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-label={w.name}
                    onClick={() => {
                      if (inspectMode) setInspectMode(false);
                      selectWeapon(idx, true);
                    }}
                    className="group relative flex items-center justify-center w-6 h-6 rivalz-focus"
                  >
                    <span
                      className="block w-3 h-3 rotate-45 border transition-all duration-300"
                      style={{
                        borderColor: selected
                          ? w.presentation.accent
                          : 'rgba(255,255,255,0.28)',
                        backgroundColor: selected
                          ? w.presentation.accent
                          : '#0B0A11',
                        transform: selected
                          ? 'rotate(45deg) scale(1.18)'
                          : 'rotate(45deg) scale(0.9)',
                        boxShadow: selected
                          ? `0 0 10px ${w.presentation.accent}`
                          : 'none',
                      }}
                    />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (inspectMode) setInspectMode(false);
                selectWeapon(activeIndex + 1, true);
              }}
              aria-label="Next weapon"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border border-white/[0.16] bg-[#08070D]/90 text-[#F0EDF5] hover:border-[#873CFF] transition-colors rivalz-focus"
            >
              <span>Next</span>
              <ChevronRight size={13} />
            </button>

            {!inspectMode ? (
              <button
                type="button"
                onClick={enterInspectMode}
                className="px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border border-[#873CFF]/55 bg-[#120F1B]/90 text-[#F0EDF5] hover:border-[#873CFF] transition-colors rivalz-focus"
              >
                Inspect 360°
              </button>
            ) : (
              <div className="flex items-center gap-1 border border-[#873CFF]/65 bg-[#08070D]/90 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setZoomDistance((z) => Math.max(1.8, z - 0.35))}
                  aria-label="Zoom in"
                  className="p-1 text-[#9A96A3] hover:text-[#F0EDF5]"
                >
                  <ZoomIn size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomDistance((z) => Math.min(4.65, z + 0.35))}
                  aria-label="Zoom out"
                  className="p-1 text-[#9A96A3] hover:text-[#F0EDF5]"
                >
                  <ZoomOut size={13} />
                </button>
                <button
                  type="button"
                  onClick={resetView}
                  className="px-2 py-0.5 text-[10px] font-mono-tech uppercase text-[#F0EDF5] hover:text-[#873CFF]"
                >
                  Exit
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={resetView}
              aria-label="Reset view"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.12em] border border-white/[0.14] bg-[#08070D]/90 text-[#9A96A3] hover:text-[#F0EDF5] transition-colors rivalz-focus"
            >
              <RotateCcw size={12} />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
