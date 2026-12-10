import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ARCHIVE_CORRUPTIONS,
  ARCHIVE_COUNT,
  ARCHIVE_TOTAL_VIRTUAL,
  buildArchiveParams,
  computeArchiveSlotTransform,
  dampArchivePosition,
  IntegratedScreenXTable,
  normalizeScrollPair,
  projectObjectScreenRect,
  type ArchiveProjectedSlot,
  type CorruptionArchiveItem,
  type ScreenBoundingRect,
} from './corruptionArchiveMath';
import {
  CORRUPTION_STAGE_FRAG,
  CORRUPTION_STAGE_VERT,
} from './corruptionShaders';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import { stepPointerAccentLight } from '../../../engine/interaction/PointerLightingController';
import { attachWebGLContextSafety } from '../../../engine/rendering/webglContextSafety';
import {
  loadPixelExtrudedGeometry,
  type ExtrudedPixelResult,
} from '../../../engine/minecraft/PixelArtExtruder';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';

export interface ArchiveEngineState {
  s: number;
  T: number;
  dragging: boolean;
  dragVelocity: number;
  hoveredVirtualIndex: number | null;
  hoverLifts: Float32Array;
  pointerNdc: { x: number; y: number };
  inspectYaw: number;
  inspectPitch: number;
  settledIndex: number;
  lastDirection: 1 | -1;
  burst: number;
  locked: boolean;
  captureCenterRect: (() => ScreenBoundingRect | null) | null;
}

export function createInitialArchiveEngineState(
  initialIndex = 2,
): ArchiveEngineState {
  const startSlot = ARCHIVE_COUNT + ((initialIndex % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
  return {
    s: startSlot,
    T: startSlot,
    dragging: false,
    dragVelocity: 0,
    hoveredVirtualIndex: null,
    hoverLifts: new Float32Array(ARCHIVE_TOTAL_VIRTUAL),
    pointerNdc: { x: 0, y: 0 },
    inspectYaw: 0,
    inspectPitch: 0,
    settledIndex: initialIndex,
    lastDirection: 1,
    burst: 0,
    locked: false,
    captureCenterRect: null,
  };
}

interface CorruptionArchiveCanvasProps {
  engineRef: React.MutableRefObject<ArchiveEngineState>;
  diamondRef: React.RefObject<HTMLDivElement | null>;
  bgTextRef: React.RefObject<HTMLDivElement | null>;
  activeIndex: number;
  isVisible: boolean;
  detailActive: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  onActiveIndexChange: (nextIdx: number, direction: 1 | -1) => void;
  onHoverSlotChange: (
    slot: { virtualIndex: number; itemIndex: number; isCenter: boolean } | null,
  ) => void;
  onSlotClick: (slot: {
    virtualIndex: number;
    itemIndex: number;
    r: number;
    isSettledCenter: boolean;
  }) => void;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

const _particleDummy = new THREE.Object3D();
const _raycaster = new THREE.Raycaster();
const _ndcVec = new THREE.Vector2();
const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _secA = new THREE.Color();
const _secB = new THREE.Color();
const _glowA = new THREE.Color();
const _glowB = new THREE.Color();

/** Procedural 16x16 Minecraft lava texture for Fire embers */
function createLavaEmberTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const palette = ['#7C1E0B', '#C93A12', '#FF642E', '#FFA834', '#FFE38A'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const idx = Math.abs((x * 7 + y * 13 + ((x ^ y) * 3)) % palette.length);
      ctx.fillStyle = palette[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Enormous partially-cropped halftone lettering ("CORRUPTED" / "SMP") sitting
 * physically behind the 3D artifacts and reacting gently to carousel movement (§11).
 */
const HalftoneBackdropTypography: React.FC<{
  engineRef: React.MutableRefObject<ArchiveEngineState>;
  settledName: string;
  reducedMotion: boolean;
}> = ({ engineRef, settledName, reducedMotion }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    const draw = (subText: string) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F1EEF5';
      ctx.font = '800 280px "Inter Tight", "Manrope", sans-serif';
      ctx.fillText('CORRUPTED', canvas.width * 0.5, canvas.height * 0.37);

      ctx.font = '800 220px "Inter Tight", "Manrope", sans-serif';
      ctx.fillText(subText.toUpperCase(), canvas.width * 0.5, canvas.height * 0.72);

      // Apply subtle halftone dot mask using destination-in compositing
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

    draw(settledName ? `SMP · ${settledName}` : 'SMP');
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        draw(settledName ? `SMP · ${settledName}` : 'SMP');
      });
    }

    return tex;
  }, [settledName]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  useFrame(() => {
    if (!meshRef.current || reducedMotion) return;
    const eng = engineRef.current;
    const offset = -(eng.s - (ARCHIVE_COUNT + 2)) * 0.38 - eng.pointerNdc.x * 0.16;
    meshRef.current.position.x = Math.max(-2.4, Math.min(2.4, offset));
  });

  if (!texture) return null;

  return (
    <mesh
      ref={meshRef}
      position={[0, 0.08, -5.8]}
      renderOrder={-15}
      frustumCulled={false}
    >
      <planeGeometry args={[14.5, 6.5]} />
      <meshBasicMaterial
        ref={matRef}
        map={texture}
        transparent
        opacity={0.085}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
};

const ArchiveShaderBackdrop: React.FC<{
  engineRef: React.MutableRefObject<ArchiveEngineState>;
  reducedMotion: boolean;
}> = ({ engineRef, reducedMotion }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(() => {
    const init = ARCHIVE_CORRUPTIONS[2];
    return {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color(init.accentHex) },
      uSecondary: { value: new THREE.Color(init.secondaryHex) },
      uGlow: { value: new THREE.Color(init.glowHex) },
      uBurst: { value: 0 },
      uDarkenVeil: { value: 0 },
      uWarp: { value: 0 },
      uHeartbeat: { value: 0 },
      uModeA: { value: 2 },
      uModeB: { value: 2 },
      uModeBlend: { value: 0 },
      uReveal: { value: 1 },
      uMotion: { value: reducedMotion ? 0 : 1 },
    };
  }, []);

  useFrame((state, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const eng = engineRef.current;
    const dt = Math.min(delta, 0.05);

    mat.uniforms.uTime.value = state.clock.elapsedTime;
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

    const modS = ((eng.s % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
    const idxA = Math.floor(modS) % ARCHIVE_COUNT;
    const idxB = (idxA + 1) % ARCHIVE_COUNT;
    const frac = modS - Math.floor(modS);

    const itemA = ARCHIVE_CORRUPTIONS[idxA];
    const itemB = ARCHIVE_CORRUPTIONS[idxB];

    _colA.set(itemA.accentHex);
    _colB.set(itemB.accentHex);
    _colA.lerp(_colB, frac);

    _secA.set(itemA.secondaryHex);
    _secB.set(itemB.secondaryHex);
    _secA.lerp(_secB, frac);

    _glowA.set(itemA.glowHex);
    _glowB.set(itemB.glowHex);
    _glowA.lerp(_glowB, frac);

    mat.uniforms.uAccent.value.copy(_colA);
    mat.uniforms.uSecondary.value.copy(_secA);
    mat.uniforms.uGlow.value.copy(_glowA);
    mat.uniforms.uModeA.value = idxA;
    mat.uniforms.uModeB.value = idxB;
    mat.uniforms.uModeBlend.value = frac;
    mat.uniforms.uBurst.value = eng.burst;
    mat.uniforms.uDarkenVeil.value =
      idxA === 1 || idxB === 1
        ? (idxA === 1 ? 1 - frac : frac) * 0.45
        : 0;
  });

  return (
    <mesh frustumCulled={false} renderOrder={-20}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={CORRUPTION_STAGE_VERT}
        fragmentShader={CORRUPTION_STAGE_FRAG}
        uniforms={uniforms}
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
};

/**
 * Grounded Minecraft obsidian, blackstone, crying-obsidian & reinforced-deepslate
 * curved archive architecture sitting discreetly beneath & behind the 27 slots.
 */
const MinecraftCurvedVaultEnvironment: React.FC<{
  engineRef: React.MutableRefObject<ArchiveEngineState>;
  isMobile: boolean;
}> = ({ engineRef, isMobile }) => {
  const obsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [6, 1],
        roughness: 0.44,
        metalness: 0.56,
      }),
    [],
  );
  const blackstoneMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:blackstone', {
        repeat: [8, 1],
        roughness: 0.58,
        metalness: 0.34,
      }),
    [],
  );
  const deepslateMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:reinforced_deepslate', {
        repeat: [1, 2],
        roughness: 0.52,
        metalness: 0.42,
      }),
    [],
  );
  const cryingMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:crying_obsidian', {
        repeat: [1, 2],
        roughness: 0.34,
        metalness: 0.62,
        emissiveHex: '#9D4EDD',
        emissiveIntensity: 0.25,
      }),
    [],
  );

  const ringAccentMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(() => {
    if (!ringAccentMatRef.current) return;
    const modS = ((engineRef.current.s % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
    const idxA = Math.floor(modS) % ARCHIVE_COUNT;
    const idxB = (idxA + 1) % ARCHIVE_COUNT;
    const frac = modS - Math.floor(modS);
    _colA.set(ARCHIVE_CORRUPTIONS[idxA].accentHex);
    _colB.set(ARCHIVE_CORRUPTIONS[idxB].accentHex);
    _colA.lerp(_colB, frac);
    ringAccentMatRef.current.color.copy(_colA);
    ringAccentMatRef.current.emissive.copy(_colA);
    cryingMat.emissive.copy(_colA);
  });

  const baseY = isMobile ? -1.42 : -1.56;

  return (
    <group>
      {/* Curved obsidian & blackstone stepped exhibition arc beneath the carousel */}
      <group position={[0, baseY, -1.35]}>
        <mesh material={blackstoneMat} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[1.65, 5.2, 48, 1, Math.PI * 0.12, Math.PI * 0.76]} />
        </mesh>
        <mesh
          material={obsidianMat}
          position={[0, 0.04, 0.1]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <ringGeometry args={[2.1, 4.15, 48, 1, Math.PI * 0.16, Math.PI * 0.68]} />
        </mesh>
        <mesh position={[0, 0.055, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[2.08, 2.13, 48, 1, Math.PI * 0.16, Math.PI * 0.68]} />
          <meshStandardMaterial
            ref={ringAccentMatRef}
            color="#9D4EDD"
            emissive="#9D4EDD"
            emissiveIntensity={0.85}
            roughness={0.25}
            metalness={0.8}
          />
        </mesh>
      </group>

      {/* Distant flanking reinforced deepslate & crying obsidian archive anchors */}
      {!isMobile &&
        [-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 5.6, -0.35, -5.8]}
            rotation={[0, side * -0.28, 0]}
          >
            <mesh material={deepslateMat} position={[0, 0, 0]}>
              <boxGeometry args={[0.78, 3.6, 0.78]} />
            </mesh>
            <mesh material={cryingMat} position={[side * -0.26, 0.35, 0.3]}>
              <boxGeometry args={[0.32, 1.85, 0.32]} />
            </mesh>
          </group>
        ))}
    </group>
  );
};

const ENVIRONMENTAL_MOTE_COUNT = 34;

/**
 * Continuous 9-mode environmental particle choreography reacting smoothly to s.
 * Uses authentic Minecraft lava texture tinting for Fire and obsidian/energy shards for others.
 */
const DynamicEnvironmentalParticles: React.FC<{
  engineRef: React.MutableRefObject<ArchiveEngineState>;
  reducedMotion: boolean;
}> = ({ engineRef, reducedMotion }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const lavaTex = useMemo(() => createLavaEmberTexture(), []);

  useEffect(() => {
    return () => {
      lavaTex?.dispose();
    };
  }, [lavaTex]);

  const seeds = useMemo(() => {
    return Array.from({ length: ENVIRONMENTAL_MOTE_COUNT }).map((_, i) => ({
      phase: (i / ENVIRONMENTAL_MOTE_COUNT) * Math.PI * 2,
      radius: 1.55 + (i % 6) * 0.34,
      yOffset: ((i % 9) - 4) * 0.25,
      scale: 0.022 + (i % 4) * 0.009,
      speed: 0.24 + (i % 5) * 0.11,
      bias: (i % 2 === 0 ? 1 : -1),
    }));
  }, []);

  useFrame((state) => {
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;

    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const modS =
      ((engineRef.current.s % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
    const idxA = Math.floor(modS) % ARCHIVE_COUNT;
    const idxB = (idxA + 1) % ARCHIVE_COUNT;
    const frac = modS - Math.floor(modS);

    const itemA = ARCHIVE_CORRUPTIONS[idxA];
    const itemB = ARCHIVE_CORRUPTIONS[idxB];

    _colA.set(itemA.accentHex);
    _colB.set(itemB.accentHex);
    _colA.lerp(_colB, frac);

    mat.color.copy(_colA);
    mat.emissive.copy(_colA);

    // Activate Minecraft lava ember texture when Fire (idx 4) is dominant
    const fireWeight =
      idxA === 4 ? 1 - frac : idxB === 4 ? frac : 0;
    const nextMap = fireWeight > 0.45 && lavaTex ? lavaTex : null;
    if (mat.map !== nextMap) {
      mat.map = nextMap;
      mat.needsUpdate = true;
    }
    mat.emissiveIntensity = 0.72 + fireWeight * 0.55;

    const velWeight = idxA === 5 ? 1 - frac : idxB === 5 ? frac : 0;
    const windWeight = idxA === 3 ? 1 - frac : idxB === 3 ? frac : 0;
    const oceanWeight = idxA === 8 ? 1 - frac : idxB === 8 ? frac : 0;
    const darkWeight = idxA === 1 ? 1 - frac : idxB === 1 ? frac : 0;

    for (let i = 0; i < ENVIRONMENTAL_MOTE_COUNT; i++) {
      const s = seeds[i];
      const ang =
        s.phase +
        t * s.speed * s.bias * (1 + velWeight * 1.4 + windWeight * 0.9);
      const rad = s.radius + engineRef.current.burst * 0.25 - darkWeight * 0.22;

      // Fire embers rise continuously; Ocean drifts lazily; Velocity stretches horizontally
      let y = s.yOffset + Math.sin(t * (0.9 + oceanWeight * 0.4) + i) * 0.14;
      if (fireWeight > 0.05) {
        const rise = ((t * (0.45 + (i % 3) * 0.18) + i * 0.19) % 2.4) - 1.2;
        y = THREE.MathUtils.lerp(y, rise, fireWeight);
      }

      const x = Math.cos(ang) * rad * (1 + velWeight * 0.35);
      const z = -0.75 + Math.sin(ang) * rad * 0.52;

      _particleDummy.position.set(x, y, z);
      _particleDummy.rotation.set(t * 0.3 + i, ang, t * 0.25);

      const stretchX = 1 + velWeight * 2.8 + windWeight * 1.1;
      const dim = 1 - darkWeight * 0.35;
      _particleDummy.scale.set(
        s.scale * stretchX * dim,
        s.scale * dim,
        s.scale * dim,
      );
      _particleDummy.updateMatrix();
      mesh.setMatrixAt(i, _particleDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, ENVIRONMENTAL_MOTE_COUNT]}
      frustumCulled={false}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        ref={matRef}
        color="#9D4EDD"
        emissive="#9D4EDD"
        emissiveIntensity={0.75}
        roughness={0.35}
        metalness={0.45}
      />
    </instancedMesh>
  );
};

const CurvedArchiveRig: React.FC<
  CorruptionArchiveCanvasProps & {
    extrudedMap: Map<string, ExtrudedPixelResult>;
  }
> = ({
  engineRef,
  diamondRef,
  bgTextRef,
  activeIndex,
  extrudedMap,
  detailActive,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  onActiveIndexChange,
  onHoverSlotChange,
  onSlotClick,
  morphRef,
}) => {
  const { camera, size, gl } = useThree();
  const slotGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const slotHitRefs = useRef<Array<THREE.Mesh | null>>([]);
  const slotMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);

  const lastReportedIndexRef = useRef<number>(activeIndex);
  const lastHoveredRef = useRef<number | null>(null);
  const lastRaycastTimeRef = useRef<number>(0);

  useEffect(() => {
    lastReportedIndexRef.current = activeIndex;
  }, [activeIndex]);

  const camDist = isMobile ? 4.4 : 4.2;
  const fovDeg = isMobile ? 44 : 36;

  const hitProxyGeo = useMemo(() => new THREE.BoxGeometry(1.04, 1.04, 0.24), []);
  const hitProxyMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      hitProxyGeo.dispose();
      hitProxyMat.dispose();
    };
  }, [hitProxyGeo, hitProxyMat]);

  // Quantize height bucket slightly so IntegratedScreenXTable only rebuilds on actual layout resizes
  const heightBucket = Math.round(size.height / 8) * 8;
  const widthBucket = Math.round(size.width / 8) * 8;

  const { params, table } = useMemo(() => {
    const p = buildArchiveParams(
      widthBucket,
      heightBucket,
      isMobile,
      fovDeg,
      camDist,
    );
    const t = new IntegratedScreenXTable(p.U, 12000);
    return { params: p, table: t };
  }, [widthBucket, heightBucket, isMobile, fovDeg, camDist]);

  // Register projected bounding rect capture for shared-element detail opening
  useEffect(() => {
    engineRef.current.captureCenterRect = () => {
      const eng = engineRef.current;
      let bestIdx = 0;
      let bestAbsR = Infinity;
      for (let v = 0; v < ARCHIVE_TOTAL_VIRTUAL; v++) {
        const grp = slotGroupRefs.current[v];
        if (!grp || !grp.visible) continue;
        const r = Math.abs(
          ((v - eng.s + ARCHIVE_TOTAL_VIRTUAL * 1.5) % ARCHIVE_TOTAL_VIRTUAL) -
            ARCHIVE_TOTAL_VIRTUAL * 0.5,
        );
        if (r < bestAbsR) {
          bestAbsR = r;
          bestIdx = v;
        }
      }
      const centerGroup = slotGroupRefs.current[bestIdx];
      if (!centerGroup) return null;
      const canvasRect = gl.domElement.getBoundingClientRect();
      return projectObjectScreenRect(
        centerGroup,
        camera,
        canvasRect,
        params.H * params.pxToWorld * 0.52,
      );
    };
    return () => {
      engineRef.current.captureCenterRect = null;
    };
  }, [camera, gl, engineRef, params.H, params.pxToWorld]);

  // Keep camera aligned
  useEffect(() => {
    camera.position.set(0, 0.04, camDist);
    camera.lookAt(0, 0, 0);
    if ((camera as THREE.PerspectiveCamera).fov !== fovDeg) {
      (camera as THREE.PerspectiveCamera).fov = fovDeg;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    }
  }, [camera, camDist, fovDeg]);

  // Raycast hit proxies on pointer move & click (throttled on move)
  useEffect(() => {
    const dom = gl.domElement;

    const runRaycast = (clientX: number, clientY: number) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndcVec, camera);
      const hitTargets = slotHitRefs.current.filter(Boolean) as THREE.Mesh[];
      const hits = _raycaster.intersectObjects(hitTargets, false);
      if (hits.length === 0) return null;
      const vIdx = hits[0].object.userData?.virtualIndex as number | undefined;
      if (typeof vIdx !== 'number') return null;
      return vIdx;
    };

    const onPointerMove = (e: PointerEvent) => {
      const eng = engineRef.current;
      const rect = dom.getBoundingClientRect();
      eng.pointerNdc.x =
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      eng.pointerNdc.y =
        -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);

      if (eng.dragging || eng.locked || detailActive) {
        if (lastHoveredRef.current !== null) {
          lastHoveredRef.current = null;
          eng.hoveredVirtualIndex = null;
          onHoverSlotChange(null);
        }
        return;
      }

      const now = performance.now();
      if (now - lastRaycastTimeRef.current < 32) return;
      lastRaycastTimeRef.current = now;

      const vIdx = runRaycast(e.clientX, e.clientY);
      if (vIdx !== lastHoveredRef.current) {
        lastHoveredRef.current = vIdx;
        eng.hoveredVirtualIndex = vIdx;
        if (vIdx === null) {
          onHoverSlotChange(null);
        } else {
          const slot = computeArchiveSlotTransform(
            vIdx,
            eng.s,
            0,
            table,
            params,
          );
          onHoverSlotChange({
            virtualIndex: vIdx,
            itemIndex: slot.itemIndex,
            isCenter: Math.abs(slot.r) < 0.36,
          });
        }
      }
    };

    const onPointerLeave = () => {
      const eng = engineRef.current;
      eng.pointerNdc.x = 0;
      eng.pointerNdc.y = 0;
      eng.hoveredVirtualIndex = null;
      if (lastHoveredRef.current !== null) {
        lastHoveredRef.current = null;
        onHoverSlotChange(null);
      }
    };

    // Custom event dispatched by outer drag container when a clean tap/click occurs
    const onArchiveTap = (ev: Event) => {
      const customEv = ev as CustomEvent<{ clientX: number; clientY: number }>;
      if (engineRef.current.locked || detailActive) return;
      const vIdx = runRaycast(customEv.detail.clientX, customEv.detail.clientY);
      if (vIdx === null) return;
      const eng = engineRef.current;
      const slot = computeArchiveSlotTransform(vIdx, eng.s, 0, table, params);
      const isSettledCenter =
        Math.abs(slot.r) < 0.36 && Math.abs(eng.T - eng.s) < 0.22;
      onSlotClick({
        virtualIndex: vIdx,
        itemIndex: slot.itemIndex,
        r: slot.r,
        isSettledCenter,
      });
    };

    dom.addEventListener('pointermove', onPointerMove, { passive: true });
    dom.addEventListener('pointerleave', onPointerLeave);
    dom.addEventListener('archive-tap', onArchiveTap);

    return () => {
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('archive-tap', onArchiveTap);
    };
  }, [
    gl,
    camera,
    engineRef,
    table,
    params,
    detailActive,
    onHoverSlotChange,
    onSlotClick,
  ]);

  const virtualSlots = useMemo(
    () =>
      Array.from({ length: ARCHIVE_TOTAL_VIRTUAL }).map((_, vIdx) => {
        const itemIdx = vIdx % ARCHIVE_COUNT;
        const item = ARCHIVE_CORRUPTIONS[itemIdx];
        return { vIdx, itemIdx, item };
      }),
    [],
  );

  // SINGLE COORDINATED RENDER & KINEMATICS LOOP (§07)
  useFrame((state, delta) => {
    const eng = engineRef.current;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // 1. Frame-rate independent position damping
    if (reducedMotion) {
      eng.s = eng.T;
    } else {
      eng.s = dampArchivePosition(eng.s, eng.T, dt, eng.dragging);
    }

    // 2. Periodic virtual-index normalization when settled
    if (!eng.dragging && Math.abs(eng.T - eng.s) < 0.0015) {
      eng.s = eng.T;
      const norm = normalizeScrollPair(eng.s, eng.T);
      eng.s = norm.s;
      eng.T = norm.T;
    }

    // 3. Decay subtle transition burst
    eng.burst = Math.max(0, eng.burst - dt * 1.9);

    // 4. Report index crossing when dragging or gliding freely toward T
    const targetInt =
      ((Math.round(eng.T) % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
    const centerInt =
      ((Math.round(eng.s) % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
    const reportIdx = eng.dragging ? centerInt : targetInt;
    if (reportIdx !== lastReportedIndexRef.current) {
      const prev = lastReportedIndexRef.current;
      lastReportedIndexRef.current = reportIdx;
      eng.settledIndex = reportIdx;
      const diff = (reportIdx - prev + ARCHIVE_COUNT) % ARCHIVE_COUNT;
      const dir: 1 | -1 = diff > 0 && diff <= 4 ? 1 : -1;
      eng.lastDirection = dir;
      eng.burst = 0.65;
      onActiveIndexChange(reportIdx, dir);
    }

    // 5. Smooth pointer-responsive central artifact inspection (±8° yaw, ±5° pitch)
    const hoveringCenter =
      eng.hoveredVirtualIndex !== null &&
      Math.abs(
        ((eng.hoveredVirtualIndex - eng.s + ARCHIVE_TOTAL_VIRTUAL * 1.5) %
          ARCHIVE_TOTAL_VIRTUAL) -
          ARCHIVE_TOTAL_VIRTUAL * 0.5,
      ) < 0.4;

    const targetYaw =
      hoveringCenter && !eng.dragging && !reducedMotion
        ? eng.pointerNdc.x * THREE.MathUtils.degToRad(8)
        : 0;
    const targetPitch =
      hoveringCenter && !eng.dragging && !reducedMotion
        ? -eng.pointerNdc.y * THREE.MathUtils.degToRad(5)
        : 0;

    const inspectEase = 1 - Math.exp(-9 * dt);
    eng.inspectYaw += (targetYaw - eng.inspectYaw) * inspectEase;
    eng.inspectPitch += (targetPitch - eng.inspectPitch) * inspectEase;

    // 6. Update dynamic environmental rim & key light colors + directional hover shift
    const modS = ((eng.s % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
    const idxA = Math.floor(modS) % ARCHIVE_COUNT;
    const idxB = (idxA + 1) % ARCHIVE_COUNT;
    const frac = modS - Math.floor(modS);
    _colA.set(ARCHIVE_CORRUPTIONS[idxA].accentHex);
    _colB.set(ARCHIVE_CORRUPTIONS[idxB].accentHex);
    _colA.lerp(_colB, frac);

    if (rimLightRef.current) {
      rimLightRef.current.color.copy(_colA);
      stepPointerAccentLight(
        rimLightRef.current,
        eng.pointerNdc.x,
        eng.pointerNdc.y,
        dt,
        {
          basePosition: [-2.1, 1.3, -1.5],
          spanX: 1.4,
          spanY: 0.7,
          baseIntensity: 3.6,
          hoverBoostIntensity: 1.1,
          reducedMotion,
        },
      );
    }
    if (keyLightRef.current) {
      keyLightRef.current.position.x = THREE.MathUtils.lerp(
        keyLightRef.current.position.x,
        2.2 + eng.pointerNdc.x * 1.4,
        dt * 5,
      );
      keyLightRef.current.position.y = THREE.MathUtils.lerp(
        keyLightRef.current.position.y,
        3.8 + eng.pointerNdc.y * 0.8,
        dt * 5,
      );
    }

    // 7. Synchronize Archive Ruler diamond indicator directly at 60 FPS
    if (diamondRef.current) {
      const pct =
        modS <= ARCHIVE_COUNT - 1
          ? (modS / (ARCHIVE_COUNT - 1)) * 100
          : modS < ARCHIVE_COUNT - 0.5
            ? 100
            : 0;
      const wrapOpacity =
        modS > ARCHIVE_COUNT - 1 ? Math.abs(modS - (ARCHIVE_COUNT - 0.5)) * 2 : 1;
      diamondRef.current.style.left = `${pct}%`;
      diamondRef.current.style.opacity = `${Math.min(1, wrapOpacity)}`;
    }

    // 8. Subtle horizontal parallax on background CORRUPTED / SMP typography
    if (bgTextRef.current && !reducedMotion) {
      const parallaxX =
        -(eng.s - (ARCHIVE_COUNT + 2)) * 18 - eng.pointerNdc.x * 14;
      bgTextRef.current.style.transform = `translate3d(${parallaxX.toFixed(2)}px, 0, 0)`;
    }

    // 9. Update all 27 curved archive slots from exact Leon Vasari math + chamber morph
    const baseWorldScale = params.H * params.pxToWorld;
    const liftEase = 1 - Math.exp(-11 * dt);
    const exitMorph = morphRef?.current.exit ?? 0;

    for (let vIdx = 0; vIdx < ARCHIVE_TOTAL_VIRTUAL; vIdx++) {
      const grp = slotGroupRefs.current[vIdx];
      if (!grp) continue;

      const targetLift =
        eng.hoveredVirtualIndex === vIdx && !eng.dragging ? 1 : 0;
      eng.hoverLifts[vIdx] += (targetLift - eng.hoverLifts[vIdx]) * liftEase;

      const slot: ArchiveProjectedSlot = computeArchiveSlotTransform(
        vIdx,
        eng.s,
        eng.hoverLifts[vIdx],
        table,
        params,
      );

      grp.visible = slot.visible;
      if (!slot.visible) continue;

      const centerFactor = slot.open;
      const morphX = slot.worldX * (1 - exitMorph * (0.35 + (1 - centerFactor) * 0.25));
      const morphY = slot.worldY - exitMorph * (0.28 + (1 - centerFactor) * 0.35);
      const morphZ = slot.worldZ - exitMorph * (1.8 + (1 - centerFactor) * 2.2);

      grp.position.set(morphX, morphY, morphZ);
      const hoverScaleBoost = (1 + eng.hoverLifts[vIdx] * 0.045) * (1 - exitMorph * 0.32);
      grp.scale.setScalar(baseWorldScale * hoverScaleBoost);

      const idleYaw = reducedMotion
        ? 0
        : slot.open * Math.sin(t * 0.68) * 0.11;
      const hoverTurn =
        slot.open < 0.5 ? -slot.yaw * eng.hoverLifts[vIdx] * 0.28 : 0;

      grp.rotation.y =
        slot.yaw + hoverTurn + idleYaw + slot.open * eng.inspectYaw;
      grp.rotation.x = slot.open * eng.inspectPitch;
      grp.rotation.z =
        reducedMotion || slot.open < 0.2
          ? 0
          : slot.open * Math.sin(t * 1.15) * 0.018;

      const mat = slotMatRefs.current[vIdx];
      if (mat) {
        const exitDim = 1 - exitMorph * (0.45 + (1 - centerFactor) * 0.52);
        const bright = Math.max(0.05, Math.min(1.12, slot.brightness) * exitDim);
        mat.color.setRGB(bright, bright, bright);
        mat.emissiveIntensity =
          (0.14 + 0.42 * slot.open + eng.hoverLifts[vIdx] * 0.28) * bright;
      }
    }
  });

  return (
    <>
      <fog attach="fog" args={['#050507', 4.6, 15.5]} />
      <StudioEnvironment />

      <ArchiveShaderBackdrop
        engineRef={engineRef}
        reducedMotion={reducedMotion}
      />

      <HalftoneBackdropTypography
        engineRef={engineRef}
        settledName={ARCHIVE_CORRUPTIONS[activeIndex]?.name ?? 'SMP'}
        reducedMotion={reducedMotion}
      />

      <hemisphereLight args={['#C4B5FD', '#110D1C', 0.78]} />
      <directionalLight
        ref={keyLightRef}
        position={[2.2, 3.8, 4.2]}
        intensity={2.05}
        color="#F4F1FA"
        castShadow={!isMobile && !isSoftwareGl}
      />
      <pointLight
        ref={rimLightRef}
        position={[-2.1, 1.3, -1.5]}
        intensity={4.2}
        distance={11}
        color="#9D4EDD"
      />

      <MinecraftCurvedVaultEnvironment
        engineRef={engineRef}
        isMobile={isMobile}
      />

      <DynamicEnvironmentalParticles
        engineRef={engineRef}
        reducedMotion={reducedMotion}
      />

      {/* 27 Virtual Curved Archive Slots */}
      {virtualSlots.map(({ vIdx, itemIdx, item }) => {
        const extruded = extrudedMap.get(item.id);
        return (
          <group
            key={vIdx}
            ref={(el) => {
              slotGroupRefs.current[vIdx] = el;
            }}
          >
            {extruded && (
              <mesh
                geometry={extruded.geometry}
                castShadow={!isMobile && !isSoftwareGl}
                receiveShadow={!isMobile && !isSoftwareGl}
              >
                <meshStandardMaterial
                  ref={(el) => {
                    slotMatRefs.current[vIdx] = el;
                  }}
                  map={extruded.texture}
                  emissiveMap={extruded.emissiveTexture}
                  emissive="#ffffff"
                  emissiveIntensity={0.35}
                  color="#ffffff"
                  vertexColors
                  alphaTest={0.5}
                  transparent={false}
                  roughness={0.32}
                  metalness={0.24}
                />
              </mesh>
            )}

            {/* Lightweight shared-geometry invisible hit proxy for fast raycasting */}
            <mesh
              ref={(el) => {
                slotHitRefs.current[vIdx] = el;
              }}
              geometry={hitProxyGeo}
              material={hitProxyMat}
              userData={{ virtualIndex: vIdx, itemIndex: itemIdx }}
            />
          </group>
        );
      })}
    </>
  );
};

class ArchiveCanvasErrorBoundary extends React.Component<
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

export const CorruptionArchiveCanvas: React.FC<CorruptionArchiveCanvasProps> = (
  props,
) => {
  const [extrudedMap, setExtrudedMap] = useState<
    Map<string, ExtrudedPixelResult>
  >(() => new Map());

  // Preload & cache all 9 original 24x24 pixel-art extrusions at unit height 1.0
  useEffect(() => {
    let alive = true;
    Promise.all(
      ARCHIVE_CORRUPTIONS.map(async (item: CorruptionArchiveItem) => {
        const res = await loadPixelExtrudedGeometry(item.texturePath, 1.0);
        return [item.id, res] as const;
      }),
    )
      .then((entries) => {
        if (!alive) return;
        setExtrudedMap(new Map(entries));
      })
      .catch(() => {
        // Fallback handled gracefully by canvas boundary / 2D icon fallback
      });
    return () => {
      alive = false;
    };
  }, []);

  const active =
    ARCHIVE_CORRUPTIONS[props.activeIndex] ?? ARCHIVE_CORRUPTIONS[0];

  const fallbackView = (
    <div className="flex h-full w-full items-center justify-center bg-[#050507] px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <img
          src={active.texturePath}
          alt={active.name}
          width={24}
          height={24}
          className="pixel-art h-28 w-28 select-none"
          style={{ filter: `drop-shadow(0 0 24px ${active.accentHex})` }}
        />
        <span className="font-tight text-2xl font-bold text-[#F1EEF5]">
          {active.name}
        </span>
      </div>
    </div>
  );

  return (
    <ArchiveCanvasErrorBoundary fallback={fallbackView}>
      <Canvas
        shadows={!props.isMobile && !props.isSoftwareGl}
        dpr={props.isSoftwareGl ? 1 : props.isMobile ? [1, 1.35] : [1, 2]}
        frameloop={props.isVisible && !props.detailActive ? 'always' : 'never'}
        camera={{
          fov: props.isMobile ? 44 : 36,
          near: 0.1,
          far: 60,
          position: [0, 0.04, props.isMobile ? 4.4 : 4.2],
        }}
        gl={{
          alpha: false,
          antialias: !props.isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          attachWebGLContextSafety(gl.domElement);
        }}
        className="block h-full w-full"
      >
        <CurvedArchiveRig {...props} extrudedMap={extrudedMap} />
      </Canvas>
    </ArchiveCanvasErrorBoundary>
  );
};
