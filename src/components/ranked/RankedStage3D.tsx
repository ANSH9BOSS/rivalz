import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { RankTierSpec } from '../../data/rankedSmpRegistry';
import type { AbilitySimulationEngine } from '../../engine/abilities/AbilitySimulationEngine';
import { CinematicCameraDirector } from '../../engine/motion/CameraDirector';
import { globalMotionDirector } from '../../engine/motion/GlobalMotionDirector';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import { stepPointerAccentLight } from '../../engine/interaction/PointerLightingController';
import { StudioEnvironment, disposeObject3D } from '../../engine/rendering/StudioEnvironment';
import { attachWebGLContextSafety } from '../../engine/rendering/webglContextSafety';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import type { RankedDirectorState } from './rankedTimelineConfig';
import {
  buildRankedArchiveParams,
  computeRankedSlotTransform,
  dampRankPosition,
  RankedIntegratedScreenXTable,
  shortestRankLoopDelta,
  wrapRankRelativeIndex,
} from './rankedArchiveMath';
import { RANKED_BACKDROP_FRAG, RANKED_BACKDROP_VERT } from './rankedShaders';
import {
  DragonEggChapter3D,
  type DragonEggLiveFrame,
  type DragonEggViewMode,
} from './dragon-egg/DragonEggChapter3D';
import {
  createMinecraftPlayerRig,
  createPureRankNumeralTexture,
  createRankedShieldCrownEmblem,
  loadDebrisVariantMeshData,
  loadDiamondSpear3D,
  loadHierarchyHammer3D,
  loadRankDropItem3D,
} from './RankedAssetModels';

export interface HierarchyArchiveEngineState {
  s: number;
  T: number;
  dragging: boolean;
  dragVelocity: number;
  pointerNdc: { x: number; y: number };
  settledIndex: number;
  lastDirection: 1 | -1;
}

export function createInitialHierarchyEngineState(
  initialIndex = 0,
): HierarchyArchiveEngineState {
  return {
    s: initialIndex,
    T: initialIndex,
    dragging: false,
    dragVelocity: 0,
    pointerNdc: { x: 0, y: 0 },
    settledIndex: initialIndex,
    lastDirection: 1,
  };
}

export interface RankedStageInteractiveState {
  tiers: RankTierSpec[];
  selectedRankIndex: number;
  hammerView: 'inspect' | 'sentencing' | 'verdict' | 'smash' | 'skull';
  hammerZoom: number;
  spearInspectMode: boolean;
  spearInHandPreview: boolean;
  lungePulseTime: number;
  eggViewMode: DragonEggViewMode;
  eggSelectedPlayerIdx: number;
  eggHidePlayers: boolean;
  eggResetSignal: number;
  revealFrame: number;
  revealRunning: boolean;
  verdictShockwaveTime: number;
}

interface RankedStage3DProps {
  tiers: RankTierSpec[];
  directorRef: React.MutableRefObject<RankedDirectorState>;
  interactiveRef: React.MutableRefObject<RankedStageInteractiveState>;
  hierarchyEngineRef: React.MutableRefObject<HierarchyArchiveEngineState>;
  diamondRef: React.RefObject<HTMLDivElement | null>;
  simEngine: AbilitySimulationEngine;
  onSyncHudSnapshot: () => void;
  onSelectRankFrom3D: (index: number, direction: 1 | -1) => void;
  onSelectEggPlayerFrom3D?: (playerIdx: number) => void;
  onEggLocatorFrame?: (frame: DragonEggLiveFrame) => void;
  inspectOrbitActive: boolean;
  isVisible: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  zoomDistance: number;
}

const MAX_PARTICLES = 600;
const MAX_DEBRIS = 32;
const MAX_RING_POINTS = 140;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetAccent = new THREE.Color();
const _targetSecondary = new THREE.Color();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _lookWorld = new THREE.Vector3();
const _eggDesiredCamPos = new THREE.Vector3(0, 1.56, 2.32);
const _eggDesiredLook = new THREE.Vector3(0, 1.48, 0);
const rankedCameraDirector = new CinematicCameraDirector();
if (typeof window !== 'undefined') {
  globalMotionDirector.subscribeSceneExit((impulse) => {
    rankedCameraDirector.triggerExitImpulse(
      impulse.directionX,
      impulse.directionY,
      impulse.directionZ,
      0.55,
    );
  });
}

type DebrisVariantSet = {
  cobblestone: { geometry: THREE.BufferGeometry; material: THREE.Material };
  stone: { geometry: THREE.BufferGeometry; material: THREE.Material };
  dirt: { geometry: THREE.BufferGeometry; material: THREE.Material };
};

// ---------------------------------------------------------------------------
// Selective Bloom Composer
// ---------------------------------------------------------------------------
const RankedBloomComposer: React.FC = () => {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);

  useEffect(() => {
    const composer = new EffectComposer(gl);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      0.22,
      0.4,
      0.88,
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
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

// ---------------------------------------------------------------------------
// Adaptive Fullscreen Metallic Studio Shader Backdrop
// ---------------------------------------------------------------------------
const RankedStudioShaderBackdrop: React.FC<{
  directorRef: React.MutableRefObject<RankedDirectorState>;
  interactiveRef: React.MutableRefObject<RankedStageInteractiveState>;
  hierarchyEngineRef: React.MutableRefObject<HierarchyArchiveEngineState>;
  reducedMotion: boolean;
}> = ({ directorRef, interactiveRef, hierarchyEngineRef, reducedMotion }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color('#F2BC45') },
      uSecondary: { value: new THREE.Color('#E2E6EF') },
      uChapter: { value: 0 },
      uOpening: { value: 1 },
      uShockwave: { value: 0 },
      uLightSweep: { value: 0 },
      uMotion: { value: reducedMotion ? 0 : 1 },
    }),
    [],
  );

  useFrame((state, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const dir = directorRef.current;
    const inter = interactiveRef.current;
    const eng = hierarchyEngineRef.current;

    mat.uniforms.uTime.value = t;
    mat.uniforms.uMotion.value = reducedMotion ? 0 : 1;
    mat.uniforms.uPointer.value.x = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.x,
      eng.pointerNdc.x,
      dt * 6,
    );
    mat.uniforms.uPointer.value.y = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.y,
      eng.pointerNdc.y,
      dt * 6,
    );

    const chIdx = dir.activeChapterIndex;
    if (chIdx === 0) {
      _targetAccent.set('#F2BC45');
      _targetSecondary.set('#E2E6EF');
    } else if (chIdx === 1) {
      const idx = Math.max(0, Math.min(inter.tiers.length - 1, Math.round(eng.s)));
      const spec = inter.tiers[idx] ?? inter.tiers[0];
      _targetAccent.set(spec?.gradient.from ?? '#F2BC45');
      _targetSecondary.set(spec?.gradient.to ?? '#FF7A18');
    } else if (chIdx === 2) {
      _targetAccent.set('#F2BC45');
      _targetSecondary.set('#E2E6EF');
    } else if (chIdx === 3) {
      _targetAccent.set('#4AEDD9');
      _targetSecondary.set('#60A5FA');
    } else {
      _targetAccent.set('#8C4BE8');
      _targetSecondary.set('#14111D');
    }

    mat.uniforms.uAccent.value.lerp(_targetAccent, dt * 4.5);
    mat.uniforms.uSecondary.value.lerp(_targetSecondary, dt * 4.5);
    mat.uniforms.uChapter.value = THREE.MathUtils.lerp(
      mat.uniforms.uChapter.value,
      chIdx,
      dt * 5,
    );
    mat.uniforms.uOpening.value = dir.arrivalWeight;

    const autoSweep = reducedMotion ? 1.0 : Math.min(1.0, t / 2.2);
    const activeSweep = Math.max(autoSweep, dir.arrivalSweep, dir.conduitPulse);
    mat.uniforms.uLightSweep.value = activeSweep;

    const swAge = (performance.now() - inter.verdictShockwaveTime) / 1000;
    mat.uniforms.uShockwave.value =
      swAge >= 0 && swAge < 0.75 ? swAge / 0.75 : 0;
  });

  return (
    <mesh frustumCulled={false} renderOrder={-20}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={RANKED_BACKDROP_VERT}
        fragmentShader={RANKED_BACKDROP_FRAG}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
};

// ---------------------------------------------------------------------------
// Subtle Halftone "RANKED HIERARCHY" Depth Typography (Behind 3D Numerals)
// ---------------------------------------------------------------------------
const RankedHalftoneBackdropText: React.FC<{
  hierarchyEngineRef: React.MutableRefObject<HierarchyArchiveEngineState>;
  directorRef: React.MutableRefObject<RankedDirectorState>;
  reducedMotion: boolean;
}> = ({ hierarchyEngineRef, directorRef, reducedMotion }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 680;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#E2E6EF';
      ctx.font = '800 280px "Inter Tight", "Manrope", sans-serif';
      ctx.fillText('RANKED', canvas.width * 0.5, canvas.height * 0.36);
      ctx.font = '800 180px "Inter Tight", "Manrope", sans-serif';
      ctx.fillText('HIERARCHY', canvas.width * 0.5, canvas.height * 0.72);

      const patCanvas = document.createElement('canvas');
      patCanvas.width = 12;
      patCanvas.height = 12;
      const pCtx = patCanvas.getContext('2d');
      if (pCtx) {
        pCtx.fillStyle = 'rgba(255,255,255,0.22)';
        pCtx.fillRect(0, 0, 12, 12);
        pCtx.fillStyle = 'rgba(255,255,255,0.95)';
        pCtx.beginPath();
        pCtx.arc(6, 6, 3.2, 0, Math.PI * 2);
        pCtx.fill();
        const pattern = ctx.createPattern(patCanvas, 'repeat');
        if (pattern) {
          ctx.globalCompositeOperation = 'destination-in';
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }
      ctx.restore();
      tex.needsUpdate = true;
    };

    draw();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(draw);
    }
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  useFrame(() => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    const dir = directorRef.current;
    const eng = hierarchyEngineRef.current;
    const wHierarchy = dir.weights[1];
    mesh.visible = wHierarchy > 0.02;
    mat.opacity = 0.055 * wHierarchy;
    if (!reducedMotion) {
      const parallax = -eng.s * 0.14 - eng.pointerNdc.x * 0.18;
      mesh.position.x = Math.max(-2.6, Math.min(2.6, parallax));
    }
  });

  if (!texture) return null;

  return (
    <mesh
      ref={meshRef}
      position={[0, 1.35, -5.6]}
      renderOrder={-14}
      frustumCulled={false}
    >
      <planeGeometry args={[14.5, 6.2]} />
      <meshBasicMaterial
        ref={matRef}
        map={texture}
        transparent
        opacity={0.055}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
};

// ---------------------------------------------------------------------------
// Main Unified 3D Rig (6 Coordinated Chapters + Shared Asset Morphs + 20 TPS)
// ---------------------------------------------------------------------------
const RankedUnifiedRig: React.FC<{
  tiers: RankTierSpec[];
  directorRef: React.MutableRefObject<RankedDirectorState>;
  interactiveRef: React.MutableRefObject<RankedStageInteractiveState>;
  hierarchyEngineRef: React.MutableRefObject<HierarchyArchiveEngineState>;
  diamondRef: React.RefObject<HTMLDivElement | null>;
  simEngine: AbilitySimulationEngine;
  onSyncHudSnapshot: () => void;
  onSelectRankFrom3D: (index: number, direction: 1 | -1) => void;
  onSelectEggPlayerFrom3D?: (playerIdx: number) => void;
  onEggLocatorFrame?: (frame: DragonEggLiveFrame) => void;
  inspectOrbitActive: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  zoomDistance: number;
}> = ({
  tiers,
  directorRef,
  interactiveRef,
  hierarchyEngineRef,
  diamondRef,
  simEngine,
  onSyncHudSnapshot,
  onSelectRankFrom3D,
  onSelectEggPlayerFrom3D,
  onEggLocatorFrame,
  inspectOrbitActive,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  zoomDistance,
}) => {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const lastHudSyncRef = useRef(0);
  const lastReportedRankRef = useRef(interactiveRef.current.selectedRankIndex);
  const targetKoTiltRef = useRef(0);
  const pointerNdcRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [eggChapterVisuals, setEggChapterVisuals] = useState<{
    active: boolean;
    progress: number;
    enterWeight: number;
    viewMode: DragonEggViewMode;
    selectedPlayerIdx: number;
    hidePlayers: boolean;
    resetSignal: number;
  }>({
    active: false,
    progress: 0,
    enterWeight: 0,
    viewMode: 'world',
    selectedPlayerIdx: 0,
    hidePlayers: false,
    resetSignal: 0,
  });

  // Chapter Stage Groups
  const ch1ArrivalGroupRef = useRef<THREE.Group>(null);
  const ch2HierarchyGroupRef = useRef<THREE.Group>(null);
  const sharedHammerGroupRef = useRef<THREE.Group>(null);
  const ch3ArenaGroupRef = useRef<THREE.Group>(null);
  const ch4SpearGroupRef = useRef<THREE.Group>(null);
  const studioFloorGroupRef = useRef<THREE.Group>(null);

  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);

  // Curved Spatial Numeral Refs
  const numeralGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const numeralMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const rankDropItemMountRef = useRef<THREE.Group>(null);
  const numeralTextures = useMemo(
    () => tiers.map((tier) => createPureRankNumeralTexture(tier)),
    [tiers],
  );
  useEffect(() => {
    return () => {
      numeralTextures.forEach((t) => t.dispose());
    };
  }, [numeralTextures]);

  // Curved Archive Math Table
  const heightBucket = Math.round(size.height / 8) * 8;
  const widthBucket = Math.round(size.width / 8) * 8;
  const camDist = isMobile ? 5.6 : 4.9;
  const fovDeg = isMobile ? 46 : 38;
  const { archiveParams, archiveTable } = useMemo(() => {
    const p = buildRankedArchiveParams(
      widthBucket,
      heightBucket,
      isMobile,
      fovDeg,
      camDist,
    );
    const t = new RankedIntegratedScreenXTable(p.U, 12000);
    return { archiveParams: p, archiveTable: t };
  }, [widthBucket, heightBucket, isMobile, fovDeg, camDist]);

  // Chapter 01 Arrival Sculpted Shield-Crown Emblem
  const arrivalEmblemMountRef = useRef<THREE.Group>(null);
  const arrivalEmblem = useMemo(() => createRankedShieldCrownEmblem(), []);

  // Chapter 03 Arena Player Rigs (with headPivot + right-hand GLB hammer)
  const arenaAttackerMountRef = useRef<THREE.Group>(null);
  const arenaTargetMountRef = useRef<THREE.Group>(null);
  const arenaAttackerRig = useMemo(
    () =>
      createMinecraftPlayerRig({
        primaryHex: '#F2BC45',
        secondaryHex: '#78350F',
        visorHex: '#FEF08A',
      }),
    [],
  );
  const arenaTargetRig = useMemo(
    () =>
      createMinecraftPlayerRig({
        primaryHex: '#64748B',
        secondaryHex: '#1E293B',
        visorHex: '#CBD5E1',
      }),
    [],
  );

  // Loaded 3D GLB Mounts
  const hammerExhibitMountRef = useRef<THREE.Group>(null);
  const spearMountRef = useRef<THREE.Group>(null);
  const spearInHandMountRef = useRef<THREE.Group>(null);

  // Instanced VFX & 3 Authentic GLB Debris Pools
  const particleMeshRef = useRef<THREE.InstancedMesh>(null);
  const ringPointMeshRef = useRef<THREE.InstancedMesh>(null);
  const debrisCobbleRef = useRef<THREE.InstancedMesh>(null);
  const debrisStoneRef = useRef<THREE.InstancedMesh>(null);
  const debrisDirtRef = useRef<THREE.InstancedMesh>(null);
  const [debrisVariants, setDebrisVariants] = useState<DebrisVariantSet | null>(null);

  // Mount procedural rigs & load authentic GLB assets
  useEffect(() => {
    let cancelled = false;

    arrivalEmblemMountRef.current?.add(arrivalEmblem.group);
    arenaAttackerMountRef.current?.add(arenaAttackerRig.root);
    arenaTargetMountRef.current?.add(arenaTargetRig.root);

    const loadedGroups: THREE.Group[] = [];

    void loadHierarchyHammer3D().then(({ group }) => {
      if (cancelled) {
        disposeObject3D(group);
        return;
      }
      const gExhibit = group;
      const gArenaHand = group.clone(true);
      gArenaHand.scale.setScalar(0.55);
      gArenaHand.rotation.set(0.24, 0, -0.28);

      loadedGroups.push(gExhibit, gArenaHand);
      hammerExhibitMountRef.current?.add(gExhibit);
      arenaAttackerRig.handMount.add(gArenaHand);
    });

    void loadDiamondSpear3D(false).then(({ group }) => {
      if (cancelled) {
        disposeObject3D(group);
        return;
      }
      loadedGroups.push(group);
      spearMountRef.current?.add(group);
    });

    void loadDiamondSpear3D(true).then(({ group }) => {
      if (cancelled) {
        disposeObject3D(group);
        return;
      }
      loadedGroups.push(group);
      spearInHandMountRef.current?.add(group);
    });

    void loadRankDropItem3D().then((group) => {
      if (!group) return;
      if (cancelled) {
        disposeObject3D(group);
        return;
      }
      group.scale.setScalar(0.58);
      loadedGroups.push(group);
      rankDropItemMountRef.current?.add(group);
    });

    void loadDebrisVariantMeshData().then((variants) => {
      if (cancelled) {
        variants.cobblestone.geometry.dispose();
        variants.cobblestone.material.dispose();
        variants.stone.geometry.dispose();
        variants.stone.material.dispose();
        variants.dirt.geometry.dispose();
        variants.dirt.material.dispose();
        return;
      }
      setDebrisVariants(variants);
    });

    return () => {
      cancelled = true;
      interactionBus.clearTransientIfSource('ranked-numeral');
      interactionBus.clearTransientIfSource('ranked-orbit');
      loadedGroups.forEach((g) => disposeObject3D(g));
      disposeObject3D(arrivalEmblem.group);
      disposeObject3D(arenaAttackerRig.root);
      disposeObject3D(arenaTargetRig.root);
    };
  }, [arrivalEmblem, arenaAttackerRig, arenaTargetRig]);

  useEffect(() => {
    return () => {
      if (!debrisVariants) return;
      debrisVariants.cobblestone.geometry.dispose();
      debrisVariants.cobblestone.material.dispose();
      debrisVariants.stone.geometry.dispose();
      debrisVariants.stone.material.dispose();
      debrisVariants.dirt.geometry.dispose();
      debrisVariants.dirt.material.dispose();
    };
  }, [debrisVariants]);

  // Zoom adjustment during Inspect Orbit
  const lastZoomRef = useRef(zoomDistance);
  useEffect(() => {
    if (inspectOrbitActive && controlsRef.current && lastZoomRef.current !== zoomDistance) {
      lastZoomRef.current = zoomDistance;
      const dir = camera.position.clone().sub(controlsRef.current.target).normalize();
      camera.position.copy(
        controlsRef.current.target.clone().addScaledVector(dir, zoomDistance),
      );
      controlsRef.current.update();
    }
  }, [zoomDistance, inspectOrbitActive, camera]);

  // Main unified 60 FPS director + simulation loop
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const dir = directorRef.current;
    const inter = interactiveRef.current;
    const eng = hierarchyEngineRef.current;

    // 1. Advance 20 TPS Ability Simulation Engine
    const alpha = simEngine.advanceFrame(dt);

    // Sync HUD snapshot at ~20Hz when Hammer arena is active
    if (
      dir.weights[2] > 0.05 &&
      inter.hammerView !== 'inspect' &&
      t - lastHudSyncRef.current > 0.05
    ) {
      lastHudSyncRef.current = t;
      onSyncHudSnapshot();
    }

    const ch = dir.activeChapterIndex;
    const w = dir.weights;

    // Dynamic directional key light & studio rim illumination (handoff cleanly to Ch. 05 dedicated lighting)
    const eggWeight = w[4];
    const sharedLightMul = Math.max(0, 1 - eggWeight * 1.15);

    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = 0.56 * sharedLightMul;
    }

    if (studioFloorGroupRef.current) {
      studioFloorGroupRef.current.visible = eggWeight < 0.35;
    }

    if (keyLightRef.current) {
      if (ch === 0) {
        const autoSweep = reducedMotion ? 1.0 : Math.min(1.0, t / 2.2);
        const sweepT = Math.max(autoSweep, dir.arrivalSweep);
        const lightTravelX = THREE.MathUtils.lerp(-4.2, 2.8, sweepT);
        keyLightRef.current.position.x = lightTravelX + eng.pointerNdc.x * 0.9;
        keyLightRef.current.intensity = THREE.MathUtils.lerp(0.55, 2.6, sweepT);
      } else {
        keyLightRef.current.position.x = THREE.MathUtils.lerp(
          keyLightRef.current.position.x,
          2.6 + eng.pointerNdc.x * 1.4,
          dt * 4,
        );
        keyLightRef.current.intensity = THREE.MathUtils.lerp(
          keyLightRef.current.intensity,
          2.45 * sharedLightMul,
          dt * 5,
        );
      }
    }

    if (rimLightRef.current) {
      let rimHex = '#F2BC45';
      if (ch === 1) {
        const curIdx = Math.max(0, Math.min(tiers.length - 1, Math.round(eng.s)));
        rimHex = tiers[curIdx]?.gradient.from ?? '#F2BC45';
      } else if (ch === 3) {
        rimHex = '#4AEDD9';
      } else if (ch === 4) {
        rimHex = '#9D5CFF';
      }
      stepPointerAccentLight(
        rimLightRef.current,
        eng.pointerNdc.x,
        eng.pointerNdc.y,
        dt,
        {
          basePosition: [-2.6, 2.2, -2.0],
          spanX: 1.4,
          spanY: 0.7,
          baseIntensity: 3.6 * sharedLightMul,
          hoverBoostIntensity: 1.0 * sharedLightMul,
          targetColorHex: rimHex,
          reducedMotion,
          lambdaColor: 5.0,
        },
      );
    }

    // 2. CHAPTER 01 — ARRIVAL (Darkness -> Directional Reveal -> Morph to Hierarchy)
    if (ch1ArrivalGroupRef.current) {
      const arrivalW = dir.arrivalWeight;
      ch1ArrivalGroupRef.current.visible = arrivalW > 0.01;
      if (ch1ArrivalGroupRef.current.visible) {
        const autoSweep = reducedMotion ? 1.0 : Math.min(1.0, t / 2.2);
        const sweepT = Math.max(autoSweep, dir.arrivalSweep);

        // Staggered materialization of bezel -> crown -> spine
        arrivalEmblem.bezelMat.opacity =
          THREE.MathUtils.smoothstep(sweepT, 0.08, 0.52) * arrivalW;
        arrivalEmblem.crownMat.opacity =
          THREE.MathUtils.smoothstep(sweepT, 0.28, 0.72) * arrivalW;
        arrivalEmblem.spineMat.opacity =
          THREE.MathUtils.smoothstep(sweepT, 0.45, 0.92) * arrivalW;
        arrivalEmblem.crownMat.emissiveIntensity = 0.12 + sweepT * 0.24;

        const t12 = dir.t12;
        const driftZ = -t12 * 3.1;
        const driftY = 1.48 + t12 * 0.42 + (reducedMotion ? 0 : Math.sin(t * 1.1) * 0.035);
        ch1ArrivalGroupRef.current.position.set(0, driftY, driftZ);
        ch1ArrivalGroupRef.current.scale.setScalar(
          (isMobile ? 0.88 : 1.08) * (1 - t12 * 0.5),
        );
        ch1ArrivalGroupRef.current.rotation.y = THREE.MathUtils.damp(
          ch1ArrivalGroupRef.current.rotation.y,
          (reducedMotion ? 0 : Math.sin(t * 0.45) * 0.12) + eng.pointerNdc.x * 0.34,
          7,
          dt,
        );
        ch1ArrivalGroupRef.current.rotation.x = THREE.MathUtils.damp(
          ch1ArrivalGroupRef.current.rotation.x,
          -eng.pointerNdc.y * 0.18,
          7,
          dt,
        );
      }
    }

    // 3. CHAPTER 02 — HIERARCHY (30 Ranks + 0 + -1)
    const total = tiers.length;
    if (reducedMotion) {
      eng.s = eng.T;
    } else {
      eng.s = dampRankPosition(eng.s, eng.T, dt, eng.dragging);
    }
    if (!eng.dragging && Math.abs(eng.T - eng.s) < 0.0018) {
      eng.s = eng.T;
    }

    const targetMod = ((Math.round(eng.T) % total) + total) % total;
    const centerMod = ((Math.round(eng.s) % total) + total) % total;
    const activeReportIdx = eng.dragging ? centerMod : targetMod;
    if (activeReportIdx !== lastReportedRankRef.current) {
      const prevIdx = lastReportedRankRef.current;
      lastReportedRankRef.current = activeReportIdx;
      eng.settledIndex = activeReportIdx;
      const diff = (activeReportIdx - prevIdx + total) % total;
      const navDir: 1 | -1 = diff > 0 && diff <= total * 0.5 ? 1 : -1;
      eng.lastDirection = navDir;
      onSelectRankFrom3D(activeReportIdx, navDir);
    }

    // Sync bottom diamond indicator at 60 FPS
    if (diamondRef.current && total > 1) {
      const modS = ((eng.s % total) + total) % total;
      const pct = Math.min(100, Math.max(0, (modS / (total - 1)) * 100));
      diamondRef.current.style.left = `${pct}%`;
    }

    const rOne = wrapRankRelativeIndex(0, eng.s, total);
    const rankOneProximity = Math.max(0, 1 - Math.abs(rOne) * 1.75);

    if (ch2HierarchyGroupRef.current) {
      ch2HierarchyGroupRef.current.visible = w[1] > 0.01;
      if (ch2HierarchyGroupRef.current.visible) {
        const enterScale = 0.65 + 0.35 * dir.t12;
        const baseScale = archiveParams.H * archiveParams.pxToWorld * 1.15 * enterScale;
        const t23 = dir.t23;

        for (let i = 0; i < total; i++) {
          const grp = numeralGroupRefs.current[i];
          const mat = numeralMatRefs.current[i];
          if (!grp) continue;

          const slot = computeRankedSlotTransform(
            i,
            eng.s,
            total,
            0,
            archiveTable,
            archiveParams,
          );
          grp.visible = slot.visible;
          if (!slot.visible) continue;

          // On 02 -> 03 transition, numerals part outward and recede smoothly
          const partX = t23 * (slot.r >= 0 ? 1.85 : -1.85);
          const revealSpin = inter.revealRunning ? Math.sin(t * 14 + i) * 0.06 : 0;

          grp.position.set(
            slot.worldX + partX,
            1.35 + slot.worldY - t23 * 0.2 + revealSpin,
            slot.worldZ - t23 * 2.1 - (1 - dir.t12) * 1.8,
          );
          grp.rotation.y =
            slot.yaw +
            slot.open *
              (eng.pointerNdc.x * 0.14 +
                (reducedMotion ? 0 : Math.sin(t * 0.7) * 0.055));
          grp.rotation.x = slot.open * (-eng.pointerNdc.y * 0.08);
          grp.scale.setScalar(baseScale * (1 - t23 * 0.35));

          if (mat) {
            const alphaVal = Math.max(0.08, Math.min(1, slot.brightness)) * w[1];
            mat.opacity = alphaVal;
          }
        }

        if (rankDropItemMountRef.current) {
          rankDropItemMountRef.current.visible = inter.revealRunning && w[1] > 0.2;
          if (rankDropItemMountRef.current.visible) {
            rankDropItemMountRef.current.position.set(0, 2.35, 0.35);
            rankDropItemMountRef.current.rotation.y = t * 3.4;
          }
        }
      }
    }

    // 4. SHARED ELEMENT TRANSITION (Hierarchy Rank #1 <-> Hierarchy Hammer Hero Exhibition)
    const inHammerInspect = inter.hammerView === 'inspect';
    const hammerInHierarchy = w[1] * rankOneProximity;
    const hammerInChapter3 = w[2] * (inHammerInspect ? 1 : 0);
    const sharedHammerBlend = Math.max(hammerInHierarchy, hammerInChapter3);

    if (sharedHammerGroupRef.current) {
      sharedHammerGroupRef.current.visible = sharedHammerBlend > 0.02;
      if (sharedHammerGroupRef.current.visible) {
        const hoverY = reducedMotion ? 0 : Math.sin(t * 1.35) * 0.055;
        const exit34 = dir.t34;
        // Blend between Rank #1 side-stage coordinate and centered Chapter 03 Hero Exhibit
        const morphToCenter = THREE.MathUtils.clamp(
          dir.t23 + (1 - hammerInHierarchy) * hammerInChapter3,
          0,
          1,
        );
        const sideX = isMobile ? 0.92 : 1.24;
        const startPosX = sideX * (1 - morphToCenter);
        const startPosZ = 0.38 * (1 - morphToCenter) - exit34 * 2.5;

        sharedHammerGroupRef.current.position.set(
          startPosX - exit34 * 2.4,
          1.42 + hoverY - (1 - sharedHammerBlend) * 0.32,
          startPosZ,
        );
        const scaleMorph = THREE.MathUtils.lerp(0.68, 1.0, morphToCenter) * (1 - exit34 * 0.3);
        sharedHammerGroupRef.current.scale.setScalar(
          Math.max(0.01, scaleMorph * Math.min(1, sharedHammerBlend * 1.35)),
        );

        if (hammerExhibitMountRef.current) {
          if (!inspectOrbitActive && !reducedMotion) {
            hammerExhibitMountRef.current.rotation.y =
              t * 0.45 + eng.pointerNdc.x * 0.25 + exit34 * 1.65;
            hammerExhibitMountRef.current.rotation.x = -eng.pointerNdc.y * 0.12;
          }
        }
      }
    }

    // 5. CHAPTER 03 — HIERARCHY HAMMER ARENA (Playable Combat Abilities)
    const showHammerArena = w[2] > 0.05 && !inHammerInspect;
    if (ch3ArenaGroupRef.current) {
      ch3ArenaGroupRef.current.visible = showHammerArena;
      if (showHammerArena) {
        const att = simEngine.attacker;
        const tgt = simEngine.target;
        const ax = THREE.MathUtils.lerp(att.prevX, att.x, alpha);
        const ay = THREE.MathUtils.lerp(att.prevY, att.y, alpha);
        const az = THREE.MathUtils.lerp(att.prevZ, att.z, alpha);

        const tx = THREE.MathUtils.lerp(tgt.prevX, tgt.x, alpha);
        const ty = THREE.MathUtils.lerp(tgt.prevY, tgt.y, alpha);
        const tz = THREE.MathUtils.lerp(tgt.prevZ, tgt.z, alpha);

        if (arenaAttackerMountRef.current) {
          arenaAttackerMountRef.current.position.set(ax, ay, az);
          arenaAttackerMountRef.current.rotation.y = att.yaw;
          const swing =
            att.swingTicks > 0 ? Math.sin((att.swingTicks / 8) * Math.PI) * 1.25 : 0;
          arenaAttackerRig.rightArmPivot.rotation.x = -swing - (ay > 0.2 ? 0.45 : 0);

          // Attacker head tracks target's head
          _lookWorld.set(tx, ty + 1.56, tz);
          arenaAttackerRig.headPivot.lookAt(_lookWorld);
        }

        if (arenaTargetMountRef.current) {
          // Death / KO collapse tilt when target HP reaches 0
          const koTarget = tgt.healthHp <= 0 ? 1 : 0;
          targetKoTiltRef.current = THREE.MathUtils.damp(
            targetKoTiltRef.current,
            koTarget,
            7,
            dt,
          );
          arenaTargetMountRef.current.position.set(
            tx,
            ty - targetKoTiltRef.current * 0.16,
            tz,
          );
          arenaTargetMountRef.current.rotation.y = tgt.yaw;
          arenaTargetMountRef.current.rotation.z = -targetKoTiltRef.current * Math.PI * 0.44;

          if (tgt.levitationTicks > 0) {
            arenaTargetRig.rightArmPivot.rotation.z = 0.48;
            arenaTargetRig.leftArmPivot.rotation.z = -0.48;
          } else {
            arenaTargetRig.rightArmPivot.rotation.z = 0;
            arenaTargetRig.leftArmPivot.rotation.z = 0;
          }

          if (koTarget === 0) {
            _lookWorld.set(ax, ay + 1.56, az);
            arenaTargetRig.headPivot.lookAt(_lookWorld);
          }

          const flash = tgt.hurtFlashTicks > 0;
          for (const m of arenaTargetRig.materials) {
            m.emissive.set(flash ? '#EF4444' : '#000000');
            m.emissiveIntensity = flash ? 0.72 : 0;
          }
        }
      }
    }

    // 6. CHAPTER 04 — DIAMOND SPEAR (Free Floating Exhibit + Lunge III Visual)
    if (ch4SpearGroupRef.current) {
      ch4SpearGroupRef.current.visible = w[3] > 0.01;
      if (ch4SpearGroupRef.current.visible) {
        const enter = dir.t34;
        const exit = dir.t45;
        const lungeElapsed = (performance.now() - inter.lungePulseTime) / 1000;
        const lungeForward =
          lungeElapsed >= 0 && lungeElapsed < 0.8
            ? Math.sin((lungeElapsed / 0.8) * Math.PI) * 1.65
            : 0;

        ch4SpearGroupRef.current.position.set(
          (1 - enter) * 2.4 - exit * 2.2,
          0,
          -exit * 2.6,
        );
        ch4SpearGroupRef.current.scale.setScalar(
          Math.max(0.01, enter * (1 - exit * 0.45)),
        );

        if (spearMountRef.current && spearInHandMountRef.current) {
          spearMountRef.current.visible = !inter.spearInHandPreview;
          spearInHandMountRef.current.visible = inter.spearInHandPreview;
          const activeSpear = inter.spearInHandPreview
            ? spearInHandMountRef.current
            : spearMountRef.current;
          activeSpear.position.set(
            lungeForward,
            1.42 + (reducedMotion ? 0 : Math.sin(t * 1.3) * 0.05),
            0,
          );
          if (!inspectOrbitActive && !reducedMotion) {
            activeSpear.rotation.y =
              t * 0.48 + eng.pointerNdc.x * 0.25 + lungeForward * 0.22;
            activeSpear.rotation.x = -eng.pointerNdc.y * 0.1;
          }
        }
      }
    }

    // 7. Sync pointer & Dragon Egg Chapter 05 state
    pointerNdcRef.current.x = eng.pointerNdc.x;
    pointerNdcRef.current.y = eng.pointerNdc.y;
    const eggActiveNow = ch === 4;
    if (
      eggChapterVisuals.active !== eggActiveNow ||
      Math.abs(eggChapterVisuals.progress - dir.progress) > 0.002 ||
      Math.abs(eggChapterVisuals.enterWeight - w[4]) > 0.01 ||
      eggChapterVisuals.viewMode !== inter.eggViewMode ||
      eggChapterVisuals.selectedPlayerIdx !== inter.eggSelectedPlayerIdx ||
      eggChapterVisuals.hidePlayers !== inter.eggHidePlayers ||
      eggChapterVisuals.resetSignal !== inter.eggResetSignal
    ) {
      setEggChapterVisuals({
        active: eggActiveNow,
        progress: dir.progress,
        enterWeight: w[4],
        viewMode: inter.eggViewMode,
        selectedPlayerIdx: inter.eggSelectedPlayerIdx,
        hidePlayers: inter.eggHidePlayers,
        resetSignal: inter.eggResetSignal,
      });
    }

    // 9. Instanced VFX Particles
    if (particleMeshRef.current) {
      const pList = simEngine.particles;
      const activeCount = showHammerArena || w[3] > 0.01 ? pList.length : 0;
      particleMeshRef.current.count = Math.min(activeCount, MAX_PARTICLES);
      for (let i = 0; i < particleMeshRef.current.count; i++) {
        const p = pList[i];
        const px = THREE.MathUtils.lerp(p.prevX, p.x, alpha);
        const py = THREE.MathUtils.lerp(p.prevY, p.y, alpha);
        const pz = THREE.MathUtils.lerp(p.prevZ, p.z, alpha);
        const lifeFrac = 1 - p.ageTicks / Math.max(1, p.maxAgeTicks);
        const s = 0.055 * p.size * Math.max(0.15, lifeFrac);
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(t + i, i * 0.5, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        particleMeshRef.current.setMatrixAt(i, _dummy.matrix);
        _color.setRGB(p.r, p.g, p.b);
        particleMeshRef.current.setColorAt(i, _color);
      }
      particleMeshRef.current.instanceMatrix.needsUpdate = true;
      if (particleMeshRef.current.instanceColor) {
        particleMeshRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 10. Authentic GLB Instanced Debris Pools (Cobblestone / Stone / Dirt)
    if (debrisCobbleRef.current && debrisStoneRef.current && debrisDirtRef.current) {
      let cCount = 0;
      let sCount = 0;
      let dCount = 0;
      if (showHammerArena) {
        for (let i = 0; i < simEngine.debris.length; i++) {
          const d = simEngine.debris[i];
          const dx = THREE.MathUtils.lerp(d.prevX, d.x, alpha);
          const dy = THREE.MathUtils.lerp(d.prevY, d.y, alpha);
          const dz = THREE.MathUtils.lerp(d.prevZ, d.z, alpha);
          _dummy.position.set(dx, dy, dz);
          _dummy.rotation.set(d.rotX, d.rotY, d.rotZ);
          _dummy.scale.setScalar(0.26 * d.scale);
          _dummy.updateMatrix();

          if (d.variant === 'cobblestone' && cCount < MAX_DEBRIS) {
            debrisCobbleRef.current.setMatrixAt(cCount++, _dummy.matrix);
          } else if (d.variant === 'stone' && sCount < MAX_DEBRIS) {
            debrisStoneRef.current.setMatrixAt(sCount++, _dummy.matrix);
          } else if (dCount < MAX_DEBRIS) {
            debrisDirtRef.current.setMatrixAt(dCount++, _dummy.matrix);
          }
        }
      }
      debrisCobbleRef.current.count = cCount;
      debrisCobbleRef.current.instanceMatrix.needsUpdate = true;
      debrisStoneRef.current.count = sCount;
      debrisStoneRef.current.instanceMatrix.needsUpdate = true;
      debrisDirtRef.current.count = dCount;
      debrisDirtRef.current.instanceMatrix.needsUpdate = true;
    }

    // 11. Instanced Ground Rings
    if (ringPointMeshRef.current) {
      let ptr = 0;
      if (showHammerArena) {
        for (const r of simEngine.rings) {
          for (let k = 0; k < r.points && ptr < MAX_RING_POINTS; k++) {
            const ang = r.rotationRad + (k / r.points) * Math.PI * 2;
            const px = r.x + Math.cos(ang) * r.radius;
            const pz = r.z + Math.sin(ang) * r.radius;
            const fade = Math.max(0.15, 1 - r.ageTicks / Math.max(1, r.maxAgeTicks));
            _dummy.position.set(px, r.y, pz);
            _dummy.rotation.set(0, ang, 0);
            _dummy.scale.setScalar(0.05 * fade);
            _dummy.updateMatrix();
            ringPointMeshRef.current.setMatrixAt(ptr, _dummy.matrix);
            _color.setRGB(r.r, r.g, r.b);
            ringPointMeshRef.current.setColorAt(ptr, _color);
            ptr += 1;
          }
        }
      }
      ringPointMeshRef.current.count = ptr;
      ringPointMeshRef.current.instanceMatrix.needsUpdate = true;
      if (ringPointMeshRef.current.instanceColor) {
        ringPointMeshRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 12. Quaternion Camera Choreography + Route Exit Vector Impulse
    if (!inspectOrbitActive) {
      const distMul = isMobile ? 1.24 : 1.0;

      if (ch === 0) {
        _targetCamPos.set(
          eng.pointerNdc.x * 0.18,
          1.48 - eng.pointerNdc.y * 0.1,
          (4.15 - dir.arrivalSweep * 0.25) * distMul,
        );
        _targetLook.set(0, 1.44, 0);
      } else if (ch === 1) {
        _targetCamPos.set(0, 1.42, camDist);
        _targetLook.set(0, 1.32, 0);
      } else if (ch === 2) {
        if (!inHammerInspect) {
          const att = simEngine.attacker;
          const tgt = simEngine.target;
          if (simEngine.sentencingActiveTicks > 65) {
            const ax = THREE.MathUtils.lerp(att.prevX, att.x, alpha);
            const ay = THREE.MathUtils.lerp(att.prevY, att.y, alpha);
            _targetCamPos.set(ax - 2.6, 2.22 + ay * 0.52, 4.95 * distMul);
            _targetLook.set(ax + 1.0, 1.15 + ay * 0.5, 0);
          } else if (tgt.levitationTicks > 0 || att.y > 0.35) {
            const ty = THREE.MathUtils.lerp(tgt.prevY, tgt.y, alpha);
            const ay = THREE.MathUtils.lerp(att.prevY, att.y, alpha);
            const focusY = Math.max(ty, ay);
            _targetCamPos.set(0.45, 2.05 + focusY * 0.55, 5.45 * distMul);
            _targetLook.set(tgt.x * 0.4, 1.25 + focusY * 0.62, 0);
          } else {
            _targetCamPos.set(0, 2.35, 6.0 * distMul);
            _targetLook.set(0, 1.15, 0);
          }
        } else {
          _targetCamPos.set(0, 1.56, 3.85 * distMul);
          _targetLook.set(0, 1.4, 0);
        }
      } else if (ch === 3) {
        _targetCamPos.set(0.16, 1.56, 3.95 * distMul);
        _targetLook.set(0, 1.4, 0);
      } else {
        _targetCamPos.copy(_eggDesiredCamPos);
        _targetLook.copy(_eggDesiredLook);
      }

      const camLambda = ch === 4 ? 7.2 : 5.5;
      const lookLambda = ch === 4 ? 8.2 : 6.0;
      rankedCameraDirector.stepCameraRig(
        camera,
        dt,
        {
          position: _targetCamPos,
          lookAt: _targetLook,
          bankRadians: ch === 1 ? -eng.dragVelocity * 0.008 : 0,
          positionLambda: camLambda,
          orientationLambda: lookLambda,
        },
        reducedMotion,
      );
    } else if (controlsRef.current) {
      controlsRef.current.target.set(0, 1.42, 0);
      controlsRef.current.update();
    }
  });

  return (
    <>
      <fog attach="fog" args={['#050507', 6.4, 21.0]} />
      <StudioEnvironment />

      <RankedStudioShaderBackdrop
        directorRef={directorRef}
        interactiveRef={interactiveRef}
        hierarchyEngineRef={hierarchyEngineRef}
        reducedMotion={reducedMotion}
      />

      <RankedHalftoneBackdropText
        hierarchyEngineRef={hierarchyEngineRef}
        directorRef={directorRef}
        reducedMotion={reducedMotion}
      />

      {/* Studio Lighting: Cool Silver Fill + Traveling Key + Adaptive Rim */}
      <hemisphereLight ref={hemiLightRef} args={['#CBD5E1', '#07080B', 0.56]} />
      <directionalLight
        ref={keyLightRef}
        position={[2.8, 5.6, 4.4]}
        intensity={2.45}
        color="#FFF5DE"
        castShadow={!isMobile && !isSoftwareGl}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
      />
      <pointLight
        ref={rimLightRef}
        position={[-2.6, 2.2, -2.0]}
        intensity={4.2}
        distance={13}
        color="#F2BC45"
      />

      {/* Reflective brushed metallic studio floor (hidden in Chapter 05 Dragon Egg void/diorama) */}
      <group ref={studioFloorGroupRef}>
        <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[12, 64]} />
          <meshStandardMaterial color="#090A0E" roughness={0.22} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[3.55, 3.6, 72]} />
          <meshBasicMaterial color="#E2E6EF" transparent opacity={0.12} />
        </mesh>
      </group>

      {/* CHAPTER 01 — ARRIVAL: RANKED SMP SCULPTED EMBLEM */}
      <group ref={ch1ArrivalGroupRef} position={[0, 1.48, 0]}>
        <group ref={arrivalEmblemMountRef} />
      </group>

      {/* CHAPTER 02 — CURVED SPATIAL 3D NUMERAL HIERARCHY (#1–#30, 0, -1) */}
      <group ref={ch2HierarchyGroupRef}>
        {tiers.map((tier, idx) => (
          <group
            key={tier.key}
            ref={(el) => {
              numeralGroupRefs.current[idx] = el;
            }}
            onClick={(e) => {
              e.stopPropagation();
              const eng = hierarchyEngineRef.current;
              const delta = shortestRankLoopDelta(eng.s, idx, tiers.length);
              const dir: 1 | -1 = delta >= 0 ? 1 : -1;
              eng.T = Math.round(eng.s + delta);
              eng.lastDirection = dir;
              onSelectRankFrom3D(idx, dir);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              interactionBus.setTransientInteraction({
                mode: 'button-hover',
                accentHex: tier.gradient.from,
                label: tier.rank > 0 ? `#${tier.rank}` : String(tier.rank),
                source: 'ranked-numeral',
              });
            }}
            onPointerOut={() => {
              interactionBus.clearTransientIfSource('ranked-numeral');
            }}
          >
            <mesh>
              <planeGeometry args={[1.45, 1.45]} />
              <meshBasicMaterial
                ref={(el) => {
                  numeralMatRefs.current[idx] = el;
                }}
                map={numeralTextures[idx]}
                transparent
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        ))}

        {/* Optional authentic rank_drop_item.glb accent during Rank Reveal */}
        <group ref={rankDropItemMountRef} visible={false} />
      </group>

      {/* SHARED ELEMENT — HIERARCHY HAMMER (Connects Rank #1 in Ch. 02 -> Ch. 03 Exhibit) */}
      <group ref={sharedHammerGroupRef} visible={false}>
        <group ref={hammerExhibitMountRef} />
      </group>

      {/* CHAPTER 03 — HIERARCHY HAMMER 20 TPS COMBAT ARENA */}
      <group ref={ch3ArenaGroupRef} visible={false}>
        <group ref={arenaAttackerMountRef} position={[-2.4, 0, 0]} />
        <group ref={arenaTargetMountRef} position={[2.0, 0, 0]} />
      </group>

      {/* CHAPTER 04 — DIAMOND SPEAR (Free Floating Exhibit, Zero Cages) */}
      <group ref={ch4SpearGroupRef} visible={false}>
        <group ref={spearMountRef} position={[0, 1.42, 0]} />
        <group ref={spearInHandMountRef} position={[0, 1.42, 0]} visible={false} />
      </group>

      {/* CHAPTER 05 — RECONSTRUCTED DRAGON EGG STUDIO EXHIBITION & MINIATURE WORLD */}
      <DragonEggChapter3D
        active={eggChapterVisuals.active}
        progress={eggChapterVisuals.progress}
        enterWeight={eggChapterVisuals.enterWeight}
        viewMode={eggChapterVisuals.viewMode}
        selectedPlayerIdx={eggChapterVisuals.selectedPlayerIdx}
        hidePlayers={eggChapterVisuals.hidePlayers}
        resetSignal={eggChapterVisuals.resetSignal}
        pointerNdcRef={pointerNdcRef}
        isMobile={isMobile}
        isSoftwareGl={isSoftwareGl}
        reducedMotion={reducedMotion}
        onSelectPlayerFrom3D={(idx) => onSelectEggPlayerFrom3D?.(idx)}
        onLocatorFrame={(frame) => onEggLocatorFrame?.(frame)}
        desiredCamPosOut={_eggDesiredCamPos}
        desiredLookOut={_eggDesiredLook}
      />

      {/* SHARED INSTANCED VFX BUFFERS */}
      <instancedMesh
        ref={particleMeshRef}
        args={[undefined, undefined, MAX_PARTICLES]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* AUTHENTIC GLB DEBRIS POOLS (Cobblestone, Stone, Dirt) */}
      <instancedMesh
        ref={debrisCobbleRef}
        args={[debrisVariants?.cobblestone.geometry, debrisVariants?.cobblestone.material, MAX_DEBRIS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={debrisStoneRef}
        args={[debrisVariants?.stone.geometry, debrisVariants?.stone.material, MAX_DEBRIS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={debrisDirtRef}
        args={[debrisVariants?.dirt.geometry, debrisVariants?.dirt.material, MAX_DEBRIS]}
        frustumCulled={false}
        castShadow
      />

      <instancedMesh
        ref={ringPointMeshRef}
        args={[undefined, undefined, MAX_RING_POINTS]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 0.35, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {inspectOrbitActive && (
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping
          dampingFactor={0.07}
          minDistance={2.2}
          maxDistance={6.0}
          onStart={() => {
            interactionBus.setTransientInteraction({
              mode: 'model-rotation',
              label: 'Orbit',
              source: 'ranked-orbit',
            });
          }}
          onEnd={() => {
            interactionBus.clearTransientIfSource('ranked-orbit');
          }}
        />
      )}
    </>
  );
};

export const RankedStage3D: React.FC<RankedStage3DProps> = (props) => {
  const { isVisible, isMobile, isSoftwareGl, reducedMotion } = props;

  const fallback = (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#050507] text-center px-6">
      <p className="font-tight text-2xl font-bold tracking-tight text-[#E2E6EF]">
        RANKED SMP
      </p>
    </div>
  );

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <Canvas
        shadows={!isMobile && !isSoftwareGl}
        dpr={isSoftwareGl ? 1 : isMobile ? [1, 1.35] : [1, 2]}
        frameloop={isVisible ? 'always' : 'never'}
        camera={{
          fov: isMobile ? 46 : 38,
          near: 0.1,
          far: 45,
          position: [0, 1.48, isMobile ? 5.1 : 4.15],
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
        <RankedUnifiedRig
          tiers={props.tiers}
          directorRef={props.directorRef}
          interactiveRef={props.interactiveRef}
          hierarchyEngineRef={props.hierarchyEngineRef}
          diamondRef={props.diamondRef}
          simEngine={props.simEngine}
          onSyncHudSnapshot={props.onSyncHudSnapshot}
          onSelectRankFrom3D={props.onSelectRankFrom3D}
          onSelectEggPlayerFrom3D={props.onSelectEggPlayerFrom3D}
          onEggLocatorFrame={props.onEggLocatorFrame}
          inspectOrbitActive={props.inspectOrbitActive}
          isMobile={isMobile}
          isSoftwareGl={isSoftwareGl}
          reducedMotion={reducedMotion}
          zoomDistance={props.zoomDistance}
        />
        {!isMobile && !isSoftwareGl && !reducedMotion && <RankedBloomComposer />}
      </Canvas>
    </WebGLErrorBoundary>
  );
};
