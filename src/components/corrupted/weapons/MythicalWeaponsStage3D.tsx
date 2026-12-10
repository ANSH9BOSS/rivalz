import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { interactionBus } from '../../../engine/interaction/InteractionDirector';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  getWeaponResolvedTextureMap,
  type EmbeddedWeaponEntry,
} from '../../../data/weaponArsenalRegistry';
import type { WeaponReconstructionSpec } from '../../../data/corruptedReconstructionRegistry';
import {
  applyMinecraftDisplayTransform,
  disposeWeaponModelGroup,
  loadMinecraftWeaponModel,
} from '../../../engine/minecraft/MinecraftModelLoader';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import { attachWebGLContextSafety } from '../../../engine/rendering/webglContextSafety';
import {
  PEDESTAL_VEIN_FRAG,
  PEDESTAL_VEIN_VERT,
  WEAPONS_BACKDROP_FRAG,
  WEAPONS_BACKDROP_VERT,
} from './weaponsShaders';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';

export interface WeaponLoadStatus {
  id: EmbeddedWeaponEntry['id'];
  status: 'loading' | 'loaded' | 'missing-json' | 'error';
  source?: 'glb' | 'minecraft-json';
  modelPath: string;
  elementCount?: number;
}

export interface WeaponsRuntimeState {
  carouselFloat: number;
  carouselVelocity: number;
  darken: number;
  displacement: number;
  shockwave: number;
  lightSweep: number;
  haloExpand: number;
  pedestalShake: number;
  daggerRotYOffset: number;
  bladeElevateY: number;
  maceDropY: number;
  camPushZ: number;
  camTiltY: number;
  camImpulseY: number;
}

interface MythicalWeaponsStage3DProps {
  weapons: WeaponReconstructionSpec[];
  activeIndex: number;
  isVisible: boolean;
  inspectMode: boolean;
  autoRotateIdle: boolean;
  zoomDistance: number;
  resetCounter: number;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<WeaponsRuntimeState>;
  onSelectSlot: (index: number) => void;
  onInspectSelected: () => void;
  onModelStatusesChange: (
    statuses: Record<EmbeddedWeaponEntry['id'], WeaponLoadStatus>,
  ) => void;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

function circularDelta(index: number, floatPos: number, count: number): number {
  let d = (((index - floatPos) % count) + count) % count;
  if (d > count / 2) d -= count;
  return d;
}

const HALO_SEGMENTS = 16;
const CRYSTAL_COUNT = 24;

const AtmosphericBackdrop: React.FC<{
  activeWeapon: WeaponReconstructionSpec;
  inspectMode: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<WeaponsRuntimeState>;
  reducedMotion: boolean;
}> = ({ activeWeapon, inspectMode, pointerRef, runtimeRef, reducedMotion }) => {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color(activeWeapon.presentation.accent) },
      uEnvMode: { value: 0 },
      uDarken: { value: 0 },
      uDisplacement: { value: 0 },
      uShockwave: { value: 0 },
      uLightSweep: { value: 0 },
      uSwipeVel: { value: 0 },
      uInspect: { value: 0 },
      uMotion: { value: reducedMotion ? 0 : 1 },
    }),
    [],
  );

  const targetAccent = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;
    const rt = runtimeRef.current;
    const dt = Math.min(delta, 0.05);

    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uMotion.value = reducedMotion ? 0 : 1;

    mat.uniforms.uPointer.value.x = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.x,
      pointerRef.current.x,
      dt * 6,
    );
    mat.uniforms.uPointer.value.y = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.y,
      pointerRef.current.y,
      dt * 6,
    );

    targetAccent.set(activeWeapon.presentation.accent);
    mat.uniforms.uAccent.value.lerp(targetAccent, dt * 6);

    const envTarget =
      activeWeapon.presentation.environment === 'obsidian'
        ? 0
        : activeWeapon.presentation.environment === 'dimensional-void'
          ? 1
          : 2;
    mat.uniforms.uEnvMode.value = THREE.MathUtils.lerp(
      mat.uniforms.uEnvMode.value,
      envTarget,
      dt * 4.5,
    );

    mat.uniforms.uInspect.value = THREE.MathUtils.lerp(
      mat.uniforms.uInspect.value,
      inspectMode ? 1 : 0,
      dt * 4.5,
    );

    mat.uniforms.uDarken.value = rt.darken;
    mat.uniforms.uDisplacement.value = rt.displacement;
    mat.uniforms.uShockwave.value = rt.shockwave;
    mat.uniforms.uLightSweep.value = rt.lightSweep;
    mat.uniforms.uSwipeVel.value = rt.carouselVelocity;
  });

  return (
    <mesh frustumCulled={false} renderOrder={-10}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={WEAPONS_BACKDROP_VERT}
        fragmentShader={WEAPONS_BACKDROP_FRAG}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
};

/**
 * Symmetrical Minecraft obsidian architectural monoliths flanking the exhibition chamber,
 * framing the central pedestal faithfully to the uploaded visual direction.
 */
const ObsidianChamberWings: React.FC<{
  accentHex: string;
  inspectMode: boolean;
}> = ({ accentHex, inspectMode }) => {
  const columnMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [1, 4],
        roughness: 0.56,
        metalness: 0.42,
        tintHex: '#6c6382',
      }),
    [],
  );

  const wingMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:crying_obsidian', {
        repeat: [2, 2],
        roughness: 0.42,
        metalness: 0.52,
        emissiveHex: '#4E2A85',
        emissiveIntensity: 0.14,
        tintHex: '#8d7fb0',
      }),
    [],
  );

  return (
    <group position={[0, 0.15, -3.55]} scale={inspectMode ? 0.96 : 1}>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[side * 4.18, 0.12, 0]}
          rotation={[0, side * -0.26, side * -0.09]}
        >
          {/* Outer Angular Obsidian Monolith Column */}
          <mesh position={[0, 0.72, -0.2]} receiveShadow material={columnMat}>
            <boxGeometry args={[0.94, 4.2, 0.58]} />
          </mesh>
          {/* Mid Angled Crying Obsidian Wing Slab */}
          <mesh
            position={[-side * 0.54, 0.28, 0.24]}
            rotation={[0, 0, side * 0.22]}
            material={wingMat}
          >
            <boxGeometry args={[1.42, 1.5, 0.18]} />
          </mesh>
          {/* Recessed Edge Energy Vein */}
          <mesh position={[-side * 0.54, 0.28, 0.335]} rotation={[0, 0, side * 0.22]}>
            <boxGeometry args={[1.32, 0.022, 0.015]} />
            <meshBasicMaterial
              color={accentHex}
              transparent
              opacity={inspectMode ? 0.26 : 0.56}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/**
 * Tilted orbital obsidian halo ring & fine arc reticle behind foreground weapon.
 */
const SegmentedFloatingHalo: React.FC<{
  accentHex: string;
  runtimeRef: React.MutableRefObject<WeaponsRuntimeState>;
  reducedMotion: boolean;
}> = ({ accentHex, runtimeRef, reducedMotion }) => {
  const groupRef = useRef<THREE.Group>(null);
  const segRefs = useRef<Array<THREE.Mesh | null>>([]);
  const innerRingRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const rt = runtimeRef.current;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    if (groupRef.current) {
      groupRef.current.rotation.z += dt * (reducedMotion ? 0 : 0.045 + rt.haloExpand * 0.22);
    }
    if (innerRingRef.current && !reducedMotion) {
      innerRingRef.current.rotation.z -= dt * 0.08;
    }

    for (let i = 0; i < HALO_SEGMENTS; i++) {
      const seg = segRefs.current[i];
      const baseAngle = (i / HALO_SEGMENTS) * Math.PI * 2;
      const pulseRadius =
        1.28 +
        rt.haloExpand * 0.22 +
        (reducedMotion ? 0 : Math.sin(t * 1.4 + i * 0.85) * 0.025);

      if (seg) {
        seg.position.set(
          Math.cos(baseAngle) * pulseRadius,
          Math.sin(baseAngle) * pulseRadius,
          Math.sin(i * 1.4 + (reducedMotion ? 0 : t)) * 0.035,
        );
        seg.rotation.z = baseAngle + Math.PI * 0.5;
      }
    }
  });

  return (
    <group position={[0, 0.2, -0.78]} rotation={[0.14, -0.1, 0]}>
      <group ref={groupRef}>
        {Array.from({ length: HALO_SEGMENTS }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              segRefs.current[i] = el;
            }}
          >
            <boxGeometry args={[i % 4 === 0 ? 0.28 : 0.16, 0.032, 0.032]} />
            <meshStandardMaterial
              color={i % 2 === 0 ? '#181424' : '#261C38'}
              emissive={accentHex}
              emissiveIntensity={i % 4 === 0 ? 0.55 : 0.22}
              roughness={0.3}
              metalness={0.82}
            />
          </mesh>
        ))}
      </group>

      <mesh ref={innerRingRef}>
        <torusGeometry args={[1.04, 0.008, 8, 72]} />
        <meshBasicMaterial color={accentHex} transparent opacity={0.34} />
      </mesh>
    </group>
  );
};

const FloatingCrystalClusters: React.FC<{
  accentHex: string;
  runtimeRef: React.MutableRefObject<WeaponsRuntimeState>;
  reducedMotion: boolean;
}> = ({ accentHex, runtimeRef, reducedMotion }) => {
  const instRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => {
    return Array.from({ length: CRYSTAL_COUNT }).map((_, i) => {
      const a = (i / CRYSTAL_COUNT) * Math.PI * 2 + (i % 3) * 0.18;
      const r = 1.48 + (i % 5) * 0.38;
      const yBase = -0.58 + (((i * 37) % 100) / 100) * 1.5;
      const sx = 0.032 + ((i * 19) % 10) * 0.006;
      const sy = sx * (1.85 + ((i * 7) % 3) * 0.45);
      return { a, r, yBase, sx, sy, speed: 0.4 + (i % 4) * 0.15 };
    });
  }, []);

  useFrame((state) => {
    const mesh = instRef.current;
    if (!mesh) return;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const boost = runtimeRef.current.haloExpand + runtimeRef.current.shockwave * 0.7;

    for (let i = 0; i < CRYSTAL_COUNT; i++) {
      const s = seeds[i];
      const ang = s.a + t * 0.055 * (i % 2 === 0 ? 1 : -1);
      const rad = s.r + boost * 0.2;
      const yFloat = s.yBase + Math.sin(t * s.speed + i) * 0.065 + boost * 0.1;
      const zPos = Math.min(0.45, Math.sin(ang) * rad - 0.75);
      dummy.position.set(Math.cos(ang) * rad, yFloat, zPos);
      dummy.rotation.set(t * 0.22 + i, ang, Math.cos(t * 0.18 + i) * 0.25);
      dummy.scale.set(s.sx, s.sy, s.sx);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={instRef}
      args={[undefined, undefined, CRYSTAL_COUNT]}
      frustumCulled={false}
    >
      <octahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color={accentHex}
        emissive={accentHex}
        emissiveIntensity={0.62}
        roughness={0.2}
        metalness={0.45}
      />
    </instancedMesh>
  );
};

interface WeaponPedestalSlotProps {
  weapon: WeaponReconstructionSpec;
  slotIndex: number;
  total: number;
  isSelected: boolean;
  inspectMode: boolean;
  autoRotateIdle: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<WeaponsRuntimeState>;
  onSelectSlot: (index: number) => void;
  onInspectSelected: () => void;
  onLoadedStatus: (status: WeaponLoadStatus) => void;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

const WeaponPedestalSlot: React.FC<WeaponPedestalSlotProps> = ({
  weapon,
  slotIndex,
  total,
  isSelected,
  inspectMode,
  autoRotateIdle,
  isMobile,
  reducedMotion,
  pointerRef,
  runtimeRef,
  onSelectSlot,
  onInspectSelected,
  onLoadedStatus,
  morphRef,
}) => {
  const outerRef = useRef<THREE.Group>(null);
  const specimenRef = useRef<THREE.Group>(null);
  const pedestalShaderRef = useRef<THREE.ShaderMaterial>(null);
  const gyroOuterRef = useRef<THREE.Mesh>(null);
  const gyroInnerRef = useRef<THREE.Mesh>(null);
  const loadedGroupRef = useRef<THREE.Group | null>(null);
  const [hasModel, setHasModel] = useState(false);

  // Crisp Minecraft stone & obsidian materials for altar plinths
  const lowerObsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [3, 1],
        roughness: 0.44,
        metalness: 0.58,
        tintHex: isSelected ? '#b9b0cf' : inspectMode ? '#2f2b3a' : '#58516b',
      }),
    [isSelected, inspectMode],
  );

  const upperBlackstoneMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:blackstone', {
        repeat: [2, 1],
        roughness: 0.34,
        metalness: 0.68,
        tintHex: isSelected ? '#ded9ea' : inspectMode ? '#2a2634' : '#544e64',
      }),
    [isSelected, inspectMode],
  );

  const prismCrystalMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:crying_obsidian', {
        repeat: [1, 1],
        roughness: 0.22,
        metalness: 0.72,
        emissiveHex: weapon.presentation.accent,
        emissiveIntensity: isSelected ? 0.34 : inspectMode ? 0.04 : 0.1,
        tintHex: isSelected ? '#e8dcf7' : inspectMode ? '#3b344c' : '#746794',
      }),
    [weapon.presentation.accent, isSelected, inspectMode],
  );

  const veinUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(weapon.presentation.accent) },
      uShockwave: { value: 0 },
      uIntensity: { value: isSelected ? 1.0 : 0.24 },
      uMotion: { value: reducedMotion ? 0 : 1 },
    }),
    [],
  );

  // Try GLB first, then official Minecraft JSON + pixel UV maps. Never fabricates weapon geometry on 404.
  useEffect(() => {
    let cancelled = false;
    onLoadedStatus({
      id: weapon.id,
      status: 'loading',
      modelPath: weapon.modelPath,
    });

    const load = async () => {
      const result = await loadMinecraftWeaponModel(
        weapon.modelPath,
        getWeaponResolvedTextureMap(weapon),
        weapon.textureSize,
        weapon.glbPath,
      );
      if (cancelled) {
        if (result.status === 'loaded') disposeWeaponModelGroup(result.group);
        return;
      }

      if (result.status === 'loaded') {
        if (result.source === 'minecraft-json') {
          applyMinecraftDisplayTransform(result.group, result.display, 'ground');
        }
        if (specimenRef.current) {
          if (loadedGroupRef.current) {
            specimenRef.current.remove(loadedGroupRef.current);
            disposeWeaponModelGroup(loadedGroupRef.current);
          }
          loadedGroupRef.current = result.group;
          specimenRef.current.add(result.group);
        }
        setHasModel(true);
        onLoadedStatus({
          id: weapon.id,
          status: 'loaded',
          source: result.source,
          modelPath: weapon.modelPath,
          elementCount: result.elementCount,
        });
      } else {
        console.warn(
          `[MythicalArsenal] Asset pending for ${weapon.name}:`,
          result.reason,
        );
        setHasModel(false);
        onLoadedStatus({
          id: weapon.id,
          status: 'missing-json',
          modelPath: weapon.modelPath,
        });
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (loadedGroupRef.current && specimenRef.current) {
        specimenRef.current.remove(loadedGroupRef.current);
        disposeWeaponModelGroup(loadedGroupRef.current);
        loadedGroupRef.current = null;
      }
    };
  }, [weapon, onLoadedStatus]);

  useFrame((state, delta) => {
    const outer = outerRef.current;
    const spec = specimenRef.current;
    if (!outer || !spec) return;

    const rt = runtimeRef.current;
    const d = circularDelta(slotIndex, rt.carouselFloat, total);
    const absD = Math.abs(d);
    const dt = Math.min(delta, 0.05);

    if (pedestalShaderRef.current) {
      pedestalShaderRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      pedestalShaderRef.current.uniforms.uShockwave.value = isSelected ? rt.shockwave : 0;
      const targetIntensity = isSelected ? 1.0 : inspectMode ? 0.04 : 0.22;
      pedestalShaderRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
        pedestalShaderRef.current.uniforms.uIntensity.value,
        targetIntensity,
        dt * 5,
      );
      pedestalShaderRef.current.uniforms.uMotion.value = reducedMotion ? 0 : 1;
    }

    const chamberEnter = morphRef?.current.enter ?? 1;
    const chamberExit = morphRef?.current.exit ?? 0;

    // Center pedestal fills ~68-74% frame presence; background side slots sit clearly behind & smaller
    const lateralSpread = (isMobile ? 2.15 : 2.85) + (inspectMode && !isSelected ? 0.85 : 0);
    const targetX = d * lateralSpread;
    const targetZ =
      -absD * (isMobile ? 2.3 : 2.55) -
      (inspectMode && !isSelected ? 1.8 : 0) -
      chamberExit * 2.8;
    const desiredScale =
      (isSelected ? 1.08 : Math.max(inspectMode ? 0.42 : 0.54, 0.68 - absD * 0.14)) *
      (0.5 + 0.5 * chamberEnter) *
      (1 - chamberExit * 0.25);

    const revealOffsetY =
      weapon.id === 'heavy_blade'
        ? rt.bladeElevateY
        : weapon.id === 'heavy_mace'
          ? rt.maceDropY
          : 0;
    const extraRotY = weapon.id === 'heavy_dagger' ? rt.daggerRotYOffset : 0;

    const hoverFloat =
      !reducedMotion && isSelected
        ? Math.sin(state.clock.elapsedTime * 1.15 + slotIndex) * 0.024
        : 0;

    const elevationY =
      (isSelected ? -0.04 : 0.08) -
      (1 - chamberEnter) * 1.15 -
      chamberExit * 0.55;
    outer.position.x = THREE.MathUtils.damp(outer.position.x, targetX, 8, dt);
    outer.position.y = THREE.MathUtils.damp(
      outer.position.y,
      elevationY + revealOffsetY + hoverFloat,
      12,
      dt,
    );
    outer.position.z = THREE.MathUtils.damp(outer.position.z, targetZ, 8, dt);
    const nextScale = THREE.MathUtils.damp(outer.scale.x, desiredScale, 8, dt);
    outer.scale.setScalar(nextScale);

    if (!inspectMode) {
      const hoverRotY = isSelected && !isMobile ? pointerRef.current.x * 0.34 : 0;
      const hoverRotX = isSelected && !isMobile ? -pointerRef.current.y * 0.14 : 0;
      const idleSpin =
        !reducedMotion && autoRotateIdle && isSelected
          ? state.clock.elapsedTime * 0.24
          : 0;

      // Orient broad blade side of dagger/blade (~60 deg) toward camera instead of thin edge-on
      const heroYawOffset = weapon.id === 'heavy_mace' ? 0.32 : 1.04;
      const baseAngle = heroYawOffset - d * 0.32;
      spec.rotation.y = THREE.MathUtils.damp(
        spec.rotation.y,
        baseAngle + hoverRotY + idleSpin + extraRotY,
        7.5,
        dt,
      );
      spec.rotation.x = THREE.MathUtils.damp(
        spec.rotation.x,
        hoverRotX,
        7.5,
        dt,
      );
    }

    if (gyroOuterRef.current && !reducedMotion) {
      gyroOuterRef.current.rotation.z += dt * (isSelected ? 0.24 : 0.08);
      gyroOuterRef.current.rotation.y += dt * (isSelected ? 0.32 : 0.1);
    }
    if (gyroInnerRef.current && !reducedMotion) {
      gyroInnerRef.current.rotation.x -= dt * 0.22;
      gyroInnerRef.current.rotation.z -= dt * 0.16;
    }
  });

  const accentColor = weapon.presentation.accent;

  return (
    <group
      ref={outerRef}
      onClick={(e) => {
        if (inspectMode) return;
        e.stopPropagation();
        if (!isSelected) {
          onSelectSlot(slotIndex);
        } else {
          onInspectSelected();
        }
      }}
      onPointerOver={(e) => {
        if (!inspectMode) {
          e.stopPropagation();
          interactionBus.setTransientInteraction({
            mode: 'weapon-selection',
            accentHex: weapon.presentation.accent,
            label: isSelected ? 'Inspect' : weapon.name,
            source: 'corrupted-weapon-pedestal',
          });
        }
      }}
      onPointerOut={() => {
        interactionBus.clearTransientIfSource('corrupted-weapon-pedestal');
      }}
    >
      {/* Multi-Tiered Minecraft Obsidian & Blackstone Stone Altar Pedestal */}
      <group position={[0, -0.82, 0]}>
        <mesh receiveShadow position={[0, -0.02, 0]} material={lowerObsidianMat}>
          <cylinderGeometry args={[1.14, 1.32, 0.12, 8]} />
        </mesh>

        <mesh receiveShadow position={[0, 0.08, 0]} material={upperBlackstoneMat}>
          <cylinderGeometry args={[0.9, 1.04, 0.095, 8]} />
        </mesh>

        {/* Illuminated Rune & Channel Shader Core */}
        <mesh position={[0, 0.132, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.88, 32]} />
          <shaderMaterial
            ref={pedestalShaderRef}
            vertexShader={PEDESTAL_VEIN_VERT}
            fragmentShader={PEDESTAL_VEIN_FRAG}
            uniforms={veinUniforms}
            transparent
          />
        </mesh>

        {/* Crisp Beveled Rim Ring */}
        <mesh position={[0, 0.136, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.83, 0.885, 8]} />
          <meshStandardMaterial
            color="#9C84B8"
            emissive={accentColor}
            emissiveIntensity={isSelected ? 0.72 : inspectMode ? 0.04 : 0.14}
            roughness={0.28}
            metalness={0.88}
          />
        </mesh>

        {/* Ground Reflection Halo beneath Active Foreground Pedestal */}
        {isSelected && (
          <mesh position={[0, -0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.15, 1.85, 32]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={0.14}
            />
          </mesh>
        )}
      </group>

      {/* Authentic GLB/JSON Weapon Group OR Sculpted Crying-Obsidian Containment Seal */}
      <group ref={specimenRef} position={[0, 0.19, 0]}>
        {!hasModel && (
          <group>
            {/* Central Sculpted Crying-Obsidian Prism (matching reference crystal motif without fabricating sword primitives) */}
            <mesh
              castShadow
              receiveShadow
              scale={[0.45, 0.74, 0.45]}
              material={prismCrystalMat}
            >
              <octahedronGeometry args={[1, 0]} />
            </mesh>

            {/* Orbital Metallic Containment Gyro Rings */}
            <mesh ref={gyroOuterRef} rotation={[0.42, 0.3, 0]}>
              <torusGeometry args={[0.72, 0.015, 10, 48]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={isSelected ? 0.72 : inspectMode ? 0.05 : 0.18}
                roughness={0.24}
                metalness={0.84}
              />
            </mesh>

            <mesh ref={gyroInnerRef} rotation={[-0.65, 0.4, 0.3]}>
              <torusGeometry args={[0.55, 0.011, 8, 40]} />
              <meshStandardMaterial
                color="#E4DCF2"
                emissive={accentColor}
                emissiveIntensity={isSelected ? 0.34 : inspectMode ? 0.02 : 0.06}
                roughness={0.2}
                metalness={0.92}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
};

/**
 * Adaptive Post-Processing Composer adding subtle bloom glow on obsidian channels when GPU hardware is available.
 * Automatically bypassed on software WebGL / mobile / reduced-motion to preserve rock-solid framerate.
 */
const ActiveBloomComposer: React.FC = () => {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);

  useEffect(() => {
    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      0.32,
      0.48,
      0.84,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composerRef.current = composer;

    return () => {
      composer.dispose();
      composerRef.current = null;
    };
  }, [gl, scene, camera]);

  useEffect(() => {
    composerRef.current?.setSize(Math.max(1, size.width), Math.max(1, size.height));
  }, [size.width, size.height]);

  useFrame(() => {
    if (composerRef.current) {
      composerRef.current.render();
    } else {
      gl.render(scene, camera);
    }
  }, 1);

  return null;
};

const AdaptiveBloomRig: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  if (!enabled) return null;
  return <ActiveBloomComposer />;
};

const ArsenalRigAndLights: React.FC<{
  weapons: WeaponReconstructionSpec[];
  activeIndex: number;
  inspectMode: boolean;
  autoRotateIdle: boolean;
  zoomDistance: number;
  resetCounter: number;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<WeaponsRuntimeState>;
  onSelectSlot: (index: number) => void;
  onInspectSelected: () => void;
  onLoadedStatus: (status: WeaponLoadStatus) => void;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}> = ({
  weapons,
  activeIndex,
  inspectMode,
  autoRotateIdle,
  zoomDistance,
  resetCounter,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  pointerRef,
  runtimeRef,
  onSelectSlot,
  onInspectSelected,
  onLoadedStatus,
  morphRef,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const lastZoomPropRef = useRef(zoomDistance);
  const targetZoomRef = useRef<number | null>(null);

  const activeWeapon = weapons[activeIndex] ?? weapons[0];
  const targetColor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    if (lastZoomPropRef.current !== zoomDistance) {
      lastZoomPropRef.current = zoomDistance;
      targetZoomRef.current = zoomDistance;
    }
  }, [zoomDistance]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.04, 0);
      controlsRef.current.update();
    }
    if (!inspectMode && resetCounter > 0) {
      camera.position.set(0, 0.24, isMobile ? 4.35 : 3.85);
      camera.lookAt(0, 0.04, 0);
    }
  }, [resetCounter, inspectMode, camera, isMobile]);

  useFrame((_, delta) => {
    const rt = runtimeRef.current;
    const dt = Math.min(delta, 0.05);

    if (rimLightRef.current) {
      targetColor.set(activeWeapon.presentation.accent);
      rimLightRef.current.color.lerp(targetColor, 1 - Math.exp(-6 * dt));
      rimLightRef.current.position.x = THREE.MathUtils.damp(
        rimLightRef.current.position.x,
        -1.9 + pointerRef.current.x * 1.25,
        5,
        dt,
      );
    }

    if (keyLightRef.current) {
      keyLightRef.current.position.x = THREE.MathUtils.damp(
        keyLightRef.current.position.x,
        2.5 + pointerRef.current.x * 0.85,
        5,
        dt,
      );
    }

    if (!inspectMode) {
      const baseZ = isMobile ? 4.35 : 3.85;
      const targetCamZ = baseZ + rt.camPushZ;
      const targetCamY = 0.24 + rt.camTiltY + rt.camImpulseY;
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        pointerRef.current.x * 0.14,
        5,
        dt,
      );
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 6, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 6, dt);
      camera.lookAt(0, 0.04 + rt.camImpulseY * 0.5, 0);
    } else if (controlsRef.current) {
      if (targetZoomRef.current !== null) {
        const curDist = camera.position.distanceTo(controlsRef.current.target);
        if (Math.abs(curDist - targetZoomRef.current) > 0.02) {
          const dir = camera.position
            .clone()
            .sub(controlsRef.current.target)
            .normalize();
          const nextDist = THREE.MathUtils.damp(curDist, targetZoomRef.current, 7, dt);
          camera.position.copy(
            controlsRef.current.target.clone().addScaledVector(dir, nextDist),
          );
        } else {
          targetZoomRef.current = null;
        }
      }
      controlsRef.current.update();
    }
  });

  return (
    <>
      <fog attach="fog" args={['#050508', 4.6, 12.5]} />
      <StudioEnvironment />

      <AtmosphericBackdrop
        activeWeapon={activeWeapon}
        inspectMode={inspectMode}
        pointerRef={pointerRef}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
      />

      <hemisphereLight args={['#B99EFF', '#08070E', 0.48]} />
      <directionalLight
        ref={keyLightRef}
        position={[2.6, 4.4, 3.4]}
        intensity={2.35}
        color="#f5f3fa"
        castShadow={!isMobile}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
      />
      <pointLight
        ref={rimLightRef}
        position={[-1.9, 1.5, -1.7]}
        intensity={4.5}
        distance={10.5}
        color={activeWeapon.presentation.accent}
      />

      <ObsidianChamberWings
        accentHex={activeWeapon.presentation.accent}
        inspectMode={inspectMode}
      />

      <SegmentedFloatingHalo
        accentHex={activeWeapon.presentation.accent}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
      />

      <FloatingCrystalClusters
        accentHex={activeWeapon.presentation.accent}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
      />

      {/* Reflective dark ground plane beneath all three obsidian pedestals */}
      <mesh position={[0, -0.9, -0.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[20, 14]} />
        <meshStandardMaterial
          color="#050409"
          roughness={0.22}
          metalness={0.88}
          transparent
          opacity={0.9}
        />
      </mesh>

      {weapons.map((weapon, idx) => (
        <WeaponPedestalSlot
          key={weapon.id}
          weapon={weapon}
          slotIndex={idx}
          total={weapons.length}
          isSelected={idx === activeIndex}
          inspectMode={inspectMode}
          autoRotateIdle={autoRotateIdle}
          isMobile={isMobile}
          reducedMotion={reducedMotion}
          pointerRef={pointerRef}
          runtimeRef={runtimeRef}
          onSelectSlot={onSelectSlot}
          onInspectSelected={onInspectSelected}
          onLoadedStatus={onLoadedStatus}
          morphRef={morphRef}
        />
      ))}

      {inspectMode && (
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping
          dampingFactor={0.07}
          minDistance={2.25}
          maxDistance={5.0}
          autoRotate={!reducedMotion && autoRotateIdle}
          autoRotateSpeed={0.95}
        />
      )}

      <AdaptiveBloomRig enabled={!isMobile && !isSoftwareGl && !reducedMotion} />
    </>
  );
};

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const MythicalWeaponsStage3D: React.FC<MythicalWeaponsStage3DProps> = ({
  weapons,
  activeIndex,
  isVisible,
  inspectMode,
  autoRotateIdle,
  zoomDistance,
  resetCounter,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  pointerRef,
  runtimeRef,
  onSelectSlot,
  onInspectSelected,
  onModelStatusesChange,
  morphRef,
}) => {
  const statusMapRef = useRef<Record<string, WeaponLoadStatus>>({});
  const handleLoadedStatus = React.useCallback(
    (st: WeaponLoadStatus) => {
      statusMapRef.current = { ...statusMapRef.current, [st.id]: st };
      onModelStatusesChange(
        statusMapRef.current as Record<
          EmbeddedWeaponEntry['id'],
          WeaponLoadStatus
        >,
      );
    },
    [onModelStatusesChange],
  );

  const activeWeapon = weapons[activeIndex] ?? weapons[0];

  const fallbackView = (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#050507] px-6 text-center">
      <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-[#873CFF]">
        Mythical Arsenal
      </p>
      <p className="mt-2 font-display text-2xl font-bold text-[#F0EDF5]">
        {activeWeapon.name}
      </p>
      <p className="mt-1 font-mono-tech text-xs text-[#9A96A3]">
        {activeWeapon.baseMaterial} · Custom Model Data {activeWeapon.customModelData}
      </p>
    </div>
  );

  return (
    <WebGLErrorBoundary fallback={fallbackView}>
      <Canvas
        shadows={!isMobile && !isSoftwareGl}
        dpr={isSoftwareGl ? 1 : isMobile ? [1, 1.35] : [1, 2]}
        frameloop={isVisible ? 'always' : 'never'}
        camera={{
          fov: isMobile ? 45 : 37,
          near: 0.1,
          far: 45,
          position: [0, 0.24, isMobile ? 4.35 : 3.85],
        }}
        gl={{
          alpha: false,
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          attachWebGLContextSafety(gl.domElement);
        }}
        className="block h-full w-full"
      >
        <ArsenalRigAndLights
          weapons={weapons}
          activeIndex={activeIndex}
          inspectMode={inspectMode}
          autoRotateIdle={autoRotateIdle}
          zoomDistance={zoomDistance}
          resetCounter={resetCounter}
          isMobile={isMobile}
          isSoftwareGl={isSoftwareGl}
          reducedMotion={reducedMotion}
          pointerRef={pointerRef}
          runtimeRef={runtimeRef}
          onSelectSlot={onSelectSlot}
          onInspectSelected={onInspectSelected}
          onLoadedStatus={handleLoadedStatus}
          morphRef={morphRef}
        />
      </Canvas>
    </WebGLErrorBoundary>
  );
};
