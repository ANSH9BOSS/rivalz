import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createRivalzLogoMaterials } from '../../design-system/materials/logoMaterials';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import { stepPointerAccentLight } from '../../engine/interaction/PointerLightingController';
import { slerpQuaternion } from '../../engine/motion/MotionQualityMath';
import { ensureIndexedTangents } from '../../engine/rendering/StudioEnvironment';
import type { QualityLevel } from '../../types/brand';
import {
  LOGO_MOTION_CONFIG,
  type HeroTimelineState,
} from '../hero/heroTimelineConfig';
import { RIVALZ_LOGO_VECTORS, type LogoVectorShape } from './rivalzLogoVectors';

interface UvBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const RIVALZ_UV_BOUNDS: UvBounds = {
  minX: -2.38,
  maxX: 2.44,
  minY: -0.26,
  maxY: 0.98,
};

const SMP_UV_BOUNDS: UvBounds = {
  minX: -1.2,
  maxX: 1.06,
  minY: -0.86,
  maxY: -0.2,
};

const LAYER_Z = {
  outerPurple: -0.15,
  blackOutline: -0.06,
  rivalz: 0.04,
  smp: 0.13,
} as const;

export interface LogoBoxBounds {
  width: number;
  height: number;
  depth: number;
  centerOffset: [number, number, number];
}

function buildThreeShapes(shapeDefs: LogoVectorShape[]): THREE.Shape[] {
  return shapeDefs.map((def) => {
    const shape = new THREE.Shape();
    def.outer.forEach(([x, y], idx) => {
      if (idx === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();

    def.holes.forEach((holePts) => {
      if (holePts.length < 3) return;
      const hole = new THREE.Path();
      holePts.forEach(([x, y], idx) => {
        if (idx === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      });
      hole.closePath();
      shape.holes.push(hole);
    });

    return shape;
  });
}

function normalizeUvsToBounds(
  geometry: THREE.BufferGeometry,
  bounds: UvBounds,
): void {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;

  const spanX = Math.max(0.001, bounds.maxX - bounds.minX);
  const spanY = Math.max(0.001, bounds.maxY - bounds.minY);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(
      i,
      THREE.MathUtils.clamp((x - bounds.minX) / spanX, 0, 1),
      THREE.MathUtils.clamp((y - bounds.minY) / spanY, 0, 1),
    );
  }
  uv.needsUpdate = true;
}

function buildTripletExtrudeGeometry(
  shapeDefs: LogoVectorShape[],
  options: THREE.ExtrudeGeometryOptions,
  uvBounds: UvBounds,
): THREE.BufferGeometry {
  const shapes = buildThreeShapes(shapeDefs);
  const source = new THREE.ExtrudeGeometry(shapes, options);
  normalizeUvsToBounds(source, uvBounds);

  const nonIndexed = source.index ? source.toNonIndexed() : source;
  const srcPos = nonIndexed.attributes.position;
  const srcUv = nonIndexed.attributes.uv;

  const buckets: [number[], number[], number[]] = [[], [], []];
  const uvBuckets: [number[], number[], number[]] = [[], [], []];
  const normBuckets: [number[], number[], number[]] = [[], [], []];

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const faceNormal = new THREE.Vector3();

  for (let i = 0; i < srcPos.count; i += 3) {
    a.fromBufferAttribute(srcPos, i);
    b.fromBufferAttribute(srcPos, i + 1);
    c.fromBufferAttribute(srcPos, i + 2);

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    faceNormal.crossVectors(ab, ac);
    if (faceNormal.lengthSq() < 1e-12) continue;
    faceNormal.normalize();

    const absNz = Math.abs(faceNormal.z);
    const groupIdx: 0 | 1 | 2 = absNz > 0.92 ? 0 : absNz < 0.25 ? 1 : 2;

    buckets[groupIdx].push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    normBuckets[groupIdx].push(
      faceNormal.x,
      faceNormal.y,
      faceNormal.z,
      faceNormal.x,
      faceNormal.y,
      faceNormal.z,
      faceNormal.x,
      faceNormal.y,
      faceNormal.z,
    );
    uvBuckets[groupIdx].push(
      srcUv.getX(i),
      srcUv.getY(i),
      srcUv.getX(i + 1),
      srcUv.getY(i + 1),
      srcUv.getX(i + 2),
      srcUv.getY(i + 2),
    );
  }

  const totalPositions = new Float32Array(
    buckets[0].length + buckets[1].length + buckets[2].length,
  );
  const totalNormals = new Float32Array(totalPositions.length);
  const totalUvs = new Float32Array(
    uvBuckets[0].length + uvBuckets[1].length + uvBuckets[2].length,
  );

  const out = new THREE.BufferGeometry();
  let vOffset = 0;
  let posCursor = 0;
  let uvCursor = 0;

  ([0, 1, 2] as const).forEach((gIdx) => {
    const pArr = buckets[gIdx];
    const nArr = normBuckets[gIdx];
    const uArr = uvBuckets[gIdx];
    const vertCount = pArr.length / 3;

    totalPositions.set(pArr, posCursor);
    totalNormals.set(nArr, posCursor);
    totalUvs.set(uArr, uvCursor);

    if (vertCount > 0) {
      out.addGroup(vOffset, vertCount, gIdx);
    }

    vOffset += vertCount;
    posCursor += pArr.length;
    uvCursor += uArr.length;
  });

  out.setAttribute('position', new THREE.BufferAttribute(totalPositions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(totalNormals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(totalUvs, 2));
  ensureIndexedTangents(out);
  out.computeBoundingBox();
  out.computeBoundingSphere();

  if (nonIndexed !== source) nonIndexed.dispose();
  source.dispose();

  return out;
}

function createOutlineExtrudeGeometry(
  shapeDefs: LogoVectorShape[],
  options: THREE.ExtrudeGeometryOptions,
): THREE.BufferGeometry {
  const shapes = buildThreeShapes(shapeDefs);
  const geo = new THREE.ExtrudeGeometry(shapes, options);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/**
 * Pure Box3 builder & normalizer: constructs all extruded geometries, computes the
 * true combined Three.js Box3 at resting positions, and translates every geometry
 * so the assembled sculpture's origin & pivot sit exactly at (0, 0, 0).
 */
export function buildNormalizedRivalzLogoGeometries(bevelSegments: number): {
  outerPurple: THREE.BufferGeometry;
  blackOutline: THREE.BufferGeometry;
  rivalzGeos: THREE.BufferGeometry[];
  smpGeos: THREE.BufferGeometry[];
  bounds: LogoBoxBounds;
  restZ: {
    outerPurple: number;
    blackOutline: number;
    rivalz: number;
    smp: number;
  };
} {
  const outerPurple = createOutlineExtrudeGeometry(
    RIVALZ_LOGO_VECTORS.outerPurpleShapes,
    {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.013,
      bevelSegments,
      curveSegments: 1,
    },
  );

  const blackOutline = createOutlineExtrudeGeometry(
    RIVALZ_LOGO_VECTORS.blackOutlineShapes,
    {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.017,
      bevelSize: 0.014,
      bevelSegments,
      curveSegments: 1,
    },
  );

  const rivalzGeos = RIVALZ_LOGO_VECTORS.rivalzLetters.map((letter) =>
    buildTripletExtrudeGeometry(
      letter.shapes,
      {
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.015,
        bevelSegments,
        curveSegments: 1,
      },
      RIVALZ_UV_BOUNDS,
    ),
  );

  const smpGeos = RIVALZ_LOGO_VECTORS.smpLetters.map((letter) =>
    buildTripletExtrudeGeometry(
      letter.shapes,
      {
        depth: 0.21,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.014,
        bevelSegments,
        curveSegments: 1,
      },
      SMP_UV_BOUNDS,
    ),
  );

  // Measure the true combined Box3 in resting 3D coordinates
  const combinedBox = new THREE.Box3();
  const tempBox = new THREE.Box3();

  const expandWithZ = (geo: THREE.BufferGeometry, zOffset: number) => {
    if (!geo.boundingBox) geo.computeBoundingBox();
    tempBox.copy(geo.boundingBox!);
    tempBox.min.z += zOffset;
    tempBox.max.z += zOffset;
    combinedBox.union(tempBox);
  };

  expandWithZ(outerPurple, LAYER_Z.outerPurple);
  expandWithZ(blackOutline, LAYER_Z.blackOutline);
  rivalzGeos.forEach((g) => expandWithZ(g, LAYER_Z.rivalz));
  smpGeos.forEach((g) => expandWithZ(g, LAYER_Z.smp));

  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  combinedBox.getCenter(center);
  combinedBox.getSize(size);

  // Normalize X & Y onto (0, 0) pivot and center Z thickness cleanly around z=0
  outerPurple.translate(-center.x, -center.y, 0);
  blackOutline.translate(-center.x, -center.y, 0);
  rivalzGeos.forEach((g) => g.translate(-center.x, -center.y, 0));
  smpGeos.forEach((g) => g.translate(-center.x, -center.y, 0));

  return {
    outerPurple,
    blackOutline,
    rivalzGeos,
    smpGeos,
    bounds: {
      width: size.x,
      height: size.y,
      depth: size.z,
      centerOffset: [center.x, center.y, center.z],
    },
    restZ: {
      outerPurple: LAYER_Z.outerPurple - center.z,
      blackOutline: LAYER_Z.blackOutline - center.z,
      rivalz: LAYER_Z.rivalz - center.z,
      smp: LAYER_Z.smp - center.z,
    },
  };
}

// Per-letter staggered separation vectors for entrance & controlled click separation
const RIVALZ_LETTER_OFFSETS: Array<[number, number, number]> = [
  [-0.28, 0.14, 0.34],
  [-0.17, -0.09, 0.48],
  [-0.07, 0.16, 0.26],
  [0.06, -0.1, 0.44],
  [0.18, 0.14, 0.3],
  [0.3, -0.08, 0.38],
];

const SMP_LETTER_OFFSETS: Array<[number, number, number]> = [
  [-0.22, -0.16, 0.42],
  [0.0, -0.22, 0.56],
  [0.22, -0.16, 0.42],
];

export interface LogoDragControlState {
  dragging: boolean;
  targetYaw: number;
  targetPitch: number;
  velYaw: number;
  velPitch: number;
  lastInteractionTime: number;
}

export interface RivalzLogo3DProps {
  quality: QualityLevel;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollProgressRef: React.MutableRefObject<number>;
  introProgressRef: React.MutableRefObject<number>;
  shaderSweepRef?: React.MutableRefObject<number>;
  hoveredRef: React.MutableRefObject<boolean>;
  dragRef: React.MutableRefObject<LogoDragControlState>;
  separatePulseRef: React.MutableRefObject<number>;
  heroTimelineRef?: React.MutableRefObject<HeroTimelineState>;
  isMobileViewport?: boolean;
  sweepLightRef?: React.RefObject<THREE.PointLight | null>;
  onBoundsReady?: (bounds: LogoBoxBounds) => void;
  onMaterialsReady?: () => void;
  onClickLogo?: () => void;
  onReady?: () => void;
}

export const RivalzLogo3D: React.FC<RivalzLogo3DProps> = ({
  quality,
  reducedMotion,
  pointerRef,
  scrollProgressRef,
  introProgressRef,
  shaderSweepRef,
  hoveredRef,
  dragRef,
  separatePulseRef,
  heroTimelineRef,
  isMobileViewport = false,
  sweepLightRef,
  onBoundsReady,
  onMaterialsReady,
  onClickLogo,
  onReady,
}) => {
  const { gl } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const frameGroupRef = useRef<THREE.Group>(null);
  const rivalzRefs = useRef<Array<THREE.Mesh | null>>([]);
  const smpRefs = useRef<Array<THREE.Mesh | null>>([]);

  const hoverMixRef = useRef(0);
  const separateMixRef = useRef(0);
  const currentYawRef = useRef(0);
  const currentPitchRef = useRef(0.015);
  const currentRollRef = useRef(0);
  const scratchEulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const scratchTargetQuatRef = useRef(new THREE.Quaternion());

  const maxAniso = useMemo(
    () => Math.min(gl.capabilities.getMaxAnisotropy(), 16),
    [gl],
  );

  const materials = useMemo(
    () => createRivalzLogoMaterials(quality, maxAniso),
    [quality, maxAniso],
  );

  const bevelSegments =
    quality === 'ultra' ? 4 : quality === 'high' ? 3 : 2;

  const built = useMemo(
    () => buildNormalizedRivalzLogoGeometries(bevelSegments),
    [bevelSegments],
  );

  useEffect(() => {
    onMaterialsReady?.();
    onBoundsReady?.(built.bounds);
    onReady?.();
  }, [built.bounds, materials, onBoundsReady, onMaterialsReady, onReady]);

  useEffect(() => {
    return () => {
      materials.dispose();
      built.outerPurple.dispose();
      built.blackOutline.dispose();
      built.rivalzGeos.forEach((g) => g.dispose());
      built.smpGeos.forEach((g) => g.dispose());
    };
  }, [materials, built]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;
    const isHovered = hoveredRef.current;
    const drag = dragRef.current;

    hoverMixRef.current = THREE.MathUtils.damp(
      hoverMixRef.current,
      isHovered ? 1 : 0,
      5.2,
      dt,
    );

    if (separatePulseRef.current > 0.001) {
      separatePulseRef.current = THREE.MathUtils.damp(
        separatePulseRef.current,
        0,
        3.2,
        dt,
      );
    } else {
      separatePulseRef.current = 0;
    }

    separateMixRef.current = THREE.MathUtils.damp(
      separateMixRef.current,
      separatePulseRef.current,
      8.5,
      dt,
    );

    if (!drag.dragging) {
      drag.targetYaw += drag.velYaw * dt * 60;
      drag.targetPitch += drag.velPitch * dt * 60;
      drag.velYaw *= Math.pow(0.89, dt * 60);
      drag.velPitch *= Math.pow(0.89, dt * 60);

      drag.targetYaw = THREE.MathUtils.clamp(drag.targetYaw, -0.62, 0.62);
      drag.targetPitch = THREE.MathUtils.clamp(drag.targetPitch, -0.32, 0.34);

      const idleMs = performance.now() - drag.lastInteractionTime;
      if (idleMs > 1750) {
        drag.targetYaw = THREE.MathUtils.damp(drag.targetYaw, 0, 2.5, dt);
        drag.targetPitch = THREE.MathUtils.damp(drag.targetPitch, 0.015, 2.5, dt);
      }
    }

    // Drive GPU shader reconstruction uniforms across Awakening (0..0.28) -> Materialization (0.28..0.82) -> Reveal (0.82..1)
    const reconUniforms = materials.reconstructionUniforms;
    const shaderReveal = reducedMotion
      ? introP > 0.05 ? 1.0 : 0.0
      : THREE.MathUtils.smoothstep(introP, 0.2, 0.84);
    const wakeEdgeEnergy =
      introP < 0.05
        ? 0
        : THREE.MathUtils.smoothstep(introP, 0.05, 0.24) *
          (1 - THREE.MathUtils.smoothstep(introP, 0.72, 0.92));
    const dispAmount = reducedMotion
      ? 0
      : (1 - THREE.MathUtils.smoothstep(introP, 0.22, 0.78)) * 0.65;

    reconUniforms.uReveal.value = introP >= 0.96 ? 1.0 : shaderReveal;
    reconUniforms.uEdgeEnergy.value = wakeEdgeEnergy;
    reconUniforms.uDispAmt.value = introP >= 0.88 ? 0 : dispAmount;
    reconUniforms.uSweep.value = shaderSweepRef ? shaderSweepRef.current : 0;
    reconUniforms.uTime.value = t;

    const lettersReveal = THREE.MathUtils.smoothstep(introP, 0.08, 0.36);
    const backingReveal = THREE.MathUtils.smoothstep(introP, 0.36, 0.76);
    const surfaceLum = THREE.MathUtils.smoothstep(introP, 0.14, 0.86);
    // Gentle pointer parallax response active softly during Stage 02-03, full power at Stage 04
    const pointerWeight = isMobileViewport
      ? THREE.MathUtils.smoothstep(introP, 0.88, 1.0)
      : THREE.MathUtils.lerp(0.28, 1.0, THREE.MathUtils.smoothstep(introP, 0.55, 1.0)) *
        THREE.MathUtils.smoothstep(introP, 0.15, 0.45);
    const interactWeight = THREE.MathUtils.smoothstep(introP, 0.82, 1.0);

    // Subtle scroll-aware lighting & Phase Two obsidian edge glow evolution
    const heroSt = heroTimelineRef?.current;
    const rimMul = heroSt ? heroSt.logoRimIntensity : 1 - scrollP * 0.45;
    materials.rivalzFront.emissiveIntensity = (0.06 + 0.16 * surfaceLum) * rimMul;
    materials.rivalzBevel.emissiveIntensity = (0.05 + 0.15 * surfaceLum) * rimMul;
    materials.purpleBorderMat.emissiveIntensity = (0.06 + 0.18 * surfaceLum) * rimMul;

    RIVALZ_LETTER_OFFSETS.forEach((off, idx) => {
      const mesh = rivalzRefs.current[idx];
      if (!mesh) return;
      const staggerStart = 0.22 + idx * 0.032;
      const letterIn = THREE.MathUtils.smoothstep(
        introP,
        staggerStart,
        staggerStart + 0.32,
      );
      const easeIn = 1 - Math.pow(1 - letterIn, 3);
      const sepAmt = (1 - easeIn) * 0.92 + separateMixRef.current * 0.85;

      mesh.visible = introP > 0.06;
      mesh.position.set(
        off[0] * sepAmt,
        off[1] * sepAmt,
        built.restZ.rivalz + off[2] * sepAmt,
      );
      mesh.rotation.set(
        off[1] * 0.24 * sepAmt,
        off[0] * 0.28 * sepAmt,
        0,
      );
      const letterScale = reducedMotion ? 1 : 0.88 + 0.12 * easeIn;
      mesh.scale.setScalar(letterScale);
    });

    SMP_LETTER_OFFSETS.forEach((off, idx) => {
      const mesh = smpRefs.current[idx];
      if (!mesh) return;
      const staggerStart = 0.32 + idx * 0.035;
      const letterIn = THREE.MathUtils.smoothstep(
        introP,
        staggerStart,
        staggerStart + 0.28,
      );
      const easeIn = 1 - Math.pow(1 - letterIn, 3);
      const sepAmt = (1 - easeIn) * 0.88 + separateMixRef.current * 0.92;

      mesh.visible = introP > 0.1;
      mesh.position.set(
        off[0] * sepAmt,
        off[1] * sepAmt,
        built.restZ.smp + off[2] * sepAmt,
      );
      mesh.rotation.set(
        -off[1] * 0.22 * sepAmt,
        off[0] * 0.26 * sepAmt,
        0,
      );
      const letterScale = reducedMotion ? 1 : 0.88 + 0.12 * easeIn;
      mesh.scale.setScalar(letterScale);
    });

    if (frameGroupRef.current) {
      frameGroupRef.current.visible = introP > 0.16;
      frameGroupRef.current.position.z =
        (1 - backingReveal) * -0.35 - separateMixRef.current * 0.08;
      const frameScale = reducedMotion ? 1 : 0.94 + 0.06 * backingReveal;
      frameGroupRef.current.scale.setScalar(frameScale);
    }

    if (rootRef.current) {
      rootRef.current.visible = lettersReveal > 0.005 || introP > 0.06;

      if (heroSt) {
        const ptrInf = LOGO_MOTION_CONFIG.pointerInfluence;
        const pointerYaw = px * ptrInf.yaw * pointerWeight;
        const pointerPitch = -py * ptrInf.pitch * pointerWeight;
        const idleRoll = reducedMotion
          ? 0
          : Math.sin(t * 0.45) * LOGO_MOTION_CONFIG.idleRollAmplitude;
        const scrollRoll = reducedMotion
          ? 0
          : Math.sin(heroSt.progress * Math.PI * 2.0) *
            LOGO_MOTION_CONFIG.scrollRollAmplitude;

        currentYawRef.current = THREE.MathUtils.damp(
          currentYawRef.current,
          drag.targetYaw * interactWeight + pointerYaw,
          6.5,
          dt,
        );
        currentPitchRef.current = THREE.MathUtils.damp(
          currentPitchRef.current,
          drag.targetPitch * interactWeight + pointerPitch,
          6.5,
          dt,
        );

        const bobY = reducedMotion
          ? 0
          : Math.sin(t * LOGO_MOTION_CONFIG.bobFrequency) *
            LOGO_MOTION_CONFIG.bobAmplitude;
        const panelPresence = Math.max(
          heroSt.firstPanelOpacity,
          heroSt.secondPanelOpacity,
        );
        const sideShiftX = isMobileViewport
          ? 0
          : heroSt.logoOffsetRatio * LOGO_MOTION_CONFIG.panelSideOffset * 6.2;
        const mobileLiftY = isMobileViewport ? panelPresence * 0.62 : 0;

        const targetX = sideShiftX + px * ptrInf.x * pointerWeight;
        const targetY = bobY + mobileLiftY + py * ptrInf.y * pointerWeight;
        const targetZ =
          hoverMixRef.current * 0.07 * interactWeight +
          py * ptrInf.z * pointerWeight -
          heroSt.logoDepthRecede * 6.8;

        const targetScale = isMobileViewport
          ? 1 + (heroSt.logoScale - 1) * 0.65
          : heroSt.logoScale;

        rootRef.current.rotation.z = THREE.MathUtils.damp(
          currentRollRef.current,
          idleRoll + scrollRoll,
          5.0,
          dt,
        );
        currentRollRef.current = rootRef.current.rotation.z;
        scratchEulerRef.current.set(
          currentPitchRef.current,
          currentYawRef.current,
          currentRollRef.current,
          'YXZ',
        );
        scratchTargetQuatRef.current.setFromEuler(scratchEulerRef.current);
        slerpQuaternion(
          rootRef.current.quaternion,
          scratchTargetQuatRef.current,
          14,
          dt,
        );
        rootRef.current.position.x = THREE.MathUtils.damp(
          rootRef.current.position.x,
          targetX,
          5.6,
          dt,
        );
        rootRef.current.position.y = THREE.MathUtils.damp(
          rootRef.current.position.y,
          targetY,
          5.6,
          dt,
        );
        rootRef.current.position.z = THREE.MathUtils.damp(
          rootRef.current.position.z,
          targetZ,
          5.6,
          dt,
        );
        const nextScale = THREE.MathUtils.damp(
          rootRef.current.scale.x,
          targetScale,
          5.6,
          dt,
        );
        rootRef.current.scale.setScalar(nextScale);
      } else {
        const pointerYaw = px * 0.14 * pointerWeight;
        const pointerPitch = -py * 0.08 * pointerWeight;

        currentYawRef.current = THREE.MathUtils.damp(
          currentYawRef.current,
          drag.targetYaw * interactWeight + pointerYaw,
          6.5,
          dt,
        );
        currentPitchRef.current = THREE.MathUtils.damp(
          currentPitchRef.current,
          drag.targetPitch * interactWeight + pointerPitch - scrollP * 0.16,
          6.5,
          dt,
        );

        const levitationY = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.025;
        const targetY = levitationY + scrollP * 0.42;
        const targetZ = hoverMixRef.current * 0.07 * interactWeight - scrollP * 2.1;

        scratchEulerRef.current.set(
          currentPitchRef.current,
          currentYawRef.current,
          0,
          'YXZ',
        );
        scratchTargetQuatRef.current.setFromEuler(scratchEulerRef.current);
        slerpQuaternion(
          rootRef.current.quaternion,
          scratchTargetQuatRef.current,
          14,
          dt,
        );
        rootRef.current.position.y = THREE.MathUtils.damp(
          rootRef.current.position.y,
          targetY,
          5.0,
          dt,
        );
        rootRef.current.position.z = THREE.MathUtils.damp(
          rootRef.current.position.z,
          targetZ,
          5.0,
          dt,
        );
      }
    }

    if (sweepLightRef?.current) {
      if (introP < 0.85) {
        const targetLx = THREE.MathUtils.lerp(
          -3.2,
          2.8,
          THREE.MathUtils.smoothstep(introP, 0.08, 0.82),
        );
        const targetLy = THREE.MathUtils.lerp(
          -0.4,
          0.8,
          THREE.MathUtils.smoothstep(introP, 0.1, 0.8),
        );
        sweepLightRef.current.position.x = THREE.MathUtils.damp(
          sweepLightRef.current.position.x,
          targetLx,
          4.6,
          dt,
        );
        sweepLightRef.current.position.y = THREE.MathUtils.damp(
          sweepLightRef.current.position.y,
          targetLy,
          4.6,
          dt,
        );
        sweepLightRef.current.intensity = THREE.MathUtils.damp(
          sweepLightRef.current.intensity,
          (3.8 + hoverMixRef.current * 1.6) *
            (0.28 + 0.72 * surfaceLum) *
            (heroSt ? heroSt.logoRimIntensity : 1 - scrollP * 0.6),
          4.5,
          dt,
        );
      } else {
        const rimScale = heroSt ? heroSt.logoRimIntensity : 1 - scrollP * 0.6;
        stepPointerAccentLight(sweepLightRef.current, px, py, dt, {
          basePosition: [0.3, 1.0, sweepLightRef.current.position.z],
          spanX: 2.4,
          spanY: 0.95,
          baseIntensity: (3.6 + hoverMixRef.current * 1.5) * rimScale,
          hoverBoostIntensity: 1.2 * rimScale,
          reducedMotion,
          lambdaPos: 5.8,
        });
      }
    }
  });

  return (
    <group
      ref={rootRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        hoveredRef.current = true;
        interactionBus.setTransientInteraction({
          mode: 'logo-interaction',
          source: 'rivalz-logo-3d',
        });
      }}
      onPointerOut={() => {
        hoveredRef.current = false;
        interactionBus.clearTransientIfSource('rivalz-logo-3d');
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClickLogo?.();
      }}
    >
      <group ref={frameGroupRef}>
        <mesh
          geometry={built.outerPurple}
          material={materials.purpleBorder}
          position={[0, 0, built.restZ.outerPurple]}
          receiveShadow
        />
        <mesh
          geometry={built.blackOutline}
          material={materials.blackOutline}
          position={[0, 0, built.restZ.blackOutline]}
          castShadow
          receiveShadow
        />
      </group>

      {built.rivalzGeos.map((geo, idx) => (
        <mesh
          key={`rivalz-${RIVALZ_LOGO_VECTORS.rivalzLetters[idx].id}`}
          ref={(el) => {
            rivalzRefs.current[idx] = el;
          }}
          geometry={geo}
          material={materials.rivalzTriplet}
          position={[0, 0, built.restZ.rivalz]}
          castShadow
          receiveShadow
        />
      ))}

      {built.smpGeos.map((geo, idx) => (
        <mesh
          key={`smp-${RIVALZ_LOGO_VECTORS.smpLetters[idx].id}`}
          ref={(el) => {
            smpRefs.current[idx] = el;
          }}
          geometry={geo}
          material={materials.smpTriplet}
          position={[0, 0, built.restZ.smp]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
};
