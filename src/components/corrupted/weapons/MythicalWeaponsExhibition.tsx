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
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import { usePerformance } from '../../../engine/performance/PerformanceContext';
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

  // Heavy Mace seismic reveal
  rt.maceDropY = 1.45;
  tl.to(rt, { maceDropY: 0, duration: 0.46, ease: 'power4.in' }, 0.04)
    .to(rt, { shockwave: 1, pedestalShake: 0.85, haloExpand: 0.55, duration: 0.68, ease: 'power3.out' }, 0.46)
    .to(rt, { camImpulseY: -0.12, camPushZ: -0.22, duration: 0.12, ease: 'power2.out' }, 0.46)
    .to(rt, { camImpulseY: 0, camPushZ: 0, pedestalShake: 0, haloExpand: 0, duration: 0.48, ease: 'power3.out' }, 0.6)
    .to(rt, { lightSweep: 1, duration: 0.5, ease: 'power2.out' }, 0.48);

  return tl;
}

export const MythicalWeaponsExhibition: React.FC = () => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();

  const [activeIndex, setActiveIndex] = useState(0);
  const [inspectMode, setInspectMode] = useState(false);
  const [zoomDistance, setZoomDistance] = useState(3.25);
  const [resetCounter, setResetCounter] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [, setModelStatuses] = useState<
    Record<EmbeddedWeaponEntry['id'], WeaponLoadStatus>
  >({} as Record<EmbeddedWeaponEntry['id'], WeaponLoadStatus>);

  const sectionRef = useRef<HTMLElement>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    startFloat: 0,
    horizontalLocked: false,
  });

  const carouselTweenRef = useRef<gsap.core.Tween | null>(null);
  const weaponTlRef = useRef<gsap.core.Timeline | null>(null);

  const runtimeRef = useRef<WeaponsRuntimeState>({
    carouselFloat: 0,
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

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => setIsVisible(entries[0]?.isIntersecting ?? true),
      { threshold: 0.02 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
    [capabilities.reducedMotion, playWeaponAudioCue],
  );

  useEffect(() => {
    weaponTlRef.current = buildWeaponSwitchTimeline(
      WEAPONS[0],
      runtimeRef.current,
      capabilities.reducedMotion,
    );
    return () => {
      carouselTweenRef.current?.kill();
      weaponTlRef.current?.kill();
    };
  }, [capabilities.reducedMotion]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (inspectMode) return;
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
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
    setZoomDistance(2.45);
    setInspectMode(true);
  }, [playSfx]);

  const resetView = () => {
    playSfx('weapon-metallic');
    setInspectMode(false);
    setZoomDistance(3.25);
    setResetCounter((c) => c + 1);
  };

  return (
    <section
      id="chapter-arsenal"
      ref={sectionRef}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      aria-label="Mythical Arsenal 3D Exhibition"
      className="relative border-t border-white/[0.08] bg-[#050507] text-[#F0EDF5] outline-none py-10 md:py-14"
    >
      <div className="mx-auto w-full max-w-[1440px] px-5 md:px-10">
        {/* Continuous Single-Canvas 16:9 Architectural Frame */}
        <div
          ref={stageBoxRef}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onPointerLeave={() => {
            pointerRef.current.x = 0;
            pointerRef.current.y = 0;
            handleStagePointerUp();
          }}
          className={`relative w-full aspect-[16/10] sm:aspect-video max-h-[650px] min-h-[380px] border border-white/[0.1] bg-[#050507] overflow-hidden select-none touch-pan-y ${
            inspectMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-ew-resize'
          }`}
        >
          <MythicalWeaponsStage3D
            weapons={WEAPONS}
            activeIndex={activeIndex}
            isVisible={isVisible}
            inspectMode={inspectMode}
            autoRotateIdle
            zoomDistance={zoomDistance}
            resetCounter={resetCounter}
            isMobile={capabilities.isMobileViewport}
            isSoftwareGl={capabilities.isSoftwareGl}
            reducedMotion={capabilities.reducedMotion}
            pointerRef={pointerRef}
            runtimeRef={runtimeRef}
            onSelectSlot={(idx) => selectWeapon(idx, true)}
            onInspectSelected={enterInspectMode}
            onModelStatusesChange={setModelStatuses}
          />

          {/* Restrained Reference-Matched Perimeter SVG Hairline Frame & Center Purple Diamonds */}
          <svg
            viewBox="0 0 1200 680"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          >
            <path
              d="M 28 18 L 570 18 M 630 18 L 1172 18 L 1184 30 L 1184 650 L 1172 662 L 630 662 M 570 662 L 28 662 L 16 650 L 16 30 Z"
              fill="none"
              stroke="rgba(168, 85, 247, 0.28)"
              strokeWidth="1"
            />
            {/* Top Center Diamond Node */}
            <polygon points="600,11 607,18 600,25 593,18" fill="none" stroke="#A855F7" strokeWidth="1.2" />
            <polygon points="600,14 603,18 600,22 597,18" fill="#F0EDF5" />
            {/* Bottom Center Diamond Node */}
            <polygon points="600,655 607,662 600,669 593,662" fill="none" stroke="#A855F7" strokeWidth="1.2" />
            <polygon points="600,658 603,662 600,666 597,662" fill="#F0EDF5" />
          </svg>

          {/* Minimal Top HUD: Only small tracked category label */}
          <div className="pointer-events-none absolute top-5 inset-x-0 z-20 flex justify-center">
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.28em] text-[#C8C3D4]">
              Mythical Arsenal
            </span>
          </div>

          {/* Minimal Bottom HUD Overlay: Selected weapon title & compact diamond selector */}
          <div className="pointer-events-none absolute bottom-5 inset-x-4 sm:inset-x-8 z-20 flex flex-col items-center gap-3">
            <div className="text-center">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
                {activeWeapon.name}
              </h2>
            </div>

            {/* Interactive Controls Bar */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  if (inspectMode) setInspectMode(false);
                  selectWeapon(activeIndex - 1, true);
                }}
                aria-label="Previous weapon"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border border-white/[0.16] bg-[#08070D]/85 text-[#F0EDF5] hover:border-[#873CFF] transition-colors rivalz-focus"
              >
                <ChevronLeft size={13} />
                <span>Previous</span>
              </button>

              {/* 3 Diamond Weapon Slots */}
              <div
                role="tablist"
                aria-label="Mythical Arsenal weapons"
                className="flex items-center gap-2.5 px-2"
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
                      className="group relative flex items-center justify-center w-7 h-7 rivalz-focus"
                    >
                      <span
                        className="block w-3.5 h-3.5 rotate-45 border transition-all duration-300"
                        style={{
                          borderColor: selected ? w.presentation.accent : 'rgba(255,255,255,0.28)',
                          backgroundColor: selected ? w.presentation.accent : '#0B0A11',
                          transform: selected ? 'rotate(45deg) scale(1.18)' : 'rotate(45deg) scale(0.9)',
                          boxShadow: selected ? `0 0 12px ${w.presentation.accent}` : 'none',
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border border-white/[0.16] bg-[#08070D]/85 text-[#F0EDF5] hover:border-[#873CFF] transition-colors rivalz-focus"
              >
                <span>Next</span>
                <ChevronRight size={13} />
              </button>

              {!inspectMode ? (
                <button
                  type="button"
                  onClick={enterInspectMode}
                  className="px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border border-[#873CFF]/55 bg-[#120F1B]/90 text-[#F0EDF5] hover:border-[#873CFF] transition-colors rivalz-focus"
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
                    Exit Inspect
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={resetView}
                aria-label="Reset view"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border border-white/[0.14] bg-[#08070D]/85 text-[#9A96A3] hover:text-[#F0EDF5] hover:border-white/[0.3] transition-colors rivalz-focus"
              >
                <RotateCcw size={12} />
                <span>Reset view</span>
              </button>
            </div>
          </div>
        </div>

        {/* Verified Weapon Identity Bar (strictly factual, zero invented stats or error strings) */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center border border-white/[0.08] bg-[#0B0A10] px-5 py-4">
          <div className="md:col-span-5">
            <p className="text-sm text-[#A8A3B3] leading-relaxed">
              {activeWeapon.verifiedIdentity}
            </p>
          </div>
          <dl className="md:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-white/[0.08] pt-3 md:pt-0 md:pl-6 text-xs">
            <div>
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                Base item
              </dt>
              <dd className="mt-1 flex items-center gap-2 font-mono-tech text-[#F0EDF5]">
                <img
                  src={minecraftAssetEngine.getSpriteUrl(activeWeapon.baseMaterial)}
                  alt={activeWeapon.baseMaterial}
                  width={16}
                  height={16}
                  className="pixel-art w-4 h-4 shrink-0 select-none"
                />
                <span>{activeWeapon.baseMaterial}</span>
              </dd>
            </div>
            <div>
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                Original model
              </dt>
              <dd className="mt-1 font-mono-tech text-[#F0EDF5]">
                {activeWeapon.modelIdentifier}
              </dd>
            </div>
            <div>
              <dt className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                Custom Model Data
              </dt>
              <dd className="mt-1 font-mono-tech text-[#F0EDF5] tabular-nums">
                {activeWeapon.customModelData}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
};
