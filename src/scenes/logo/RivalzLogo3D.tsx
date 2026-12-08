import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createRivalzLogoMaterials } from '../../design-system/materials/logoMaterials';
import type { QualityLevel } from '../../types/brand';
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
  return geo;
}

// Per-letter staggered separation vectors for entrance & controlled click separation
const RIVALZ_LETTER_OFFSETS: Array<[number, number, number]> = [
  [-0.28, 0.14, 0.34], // R
  [-0.17, -0.09, 0.48], // I
  [-0.07, 0.16, 0.26], // V
  [0.06, -0.1, 0.44], // A
  [0.18, 0.14, 0.3], // L
  [0.3, -0.08, 0.38], // Z
];

const SMP_LETTER_OFFSETS: Array<[number, number, number]> = [
  [-0.22, -0.16, 0.42], // S
  [0.0, -0.22, 0.56], // M
  [0.22, -0.16, 0.42], // P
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
  hoveredRef: React.MutableRefObject<boolean>;
  dragRef: React.MutableRefObject<LogoDragControlState>;
  separatePulseRef: React.MutableRefObject<number>;
  sweepLightRef?: React.RefObject<THREE.PointLight | null>;
  onClickLogo?: () => void;
  onReady?: () => void;
}

export const RivalzLogo3D: React.FC<RivalzLogo3DProps> = ({
  quality,
  reducedMotion,
  pointerRef,
  scrollProgressRef,
  introProgressRef,
  hoveredRef,
  dragRef,
  separatePulseRef,
  sweepLightRef,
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
  const currentPitchRef = useRef(0.02);

  const maxAniso = useMemo(
    () => Math.min(gl.capabilities.getMaxAnisotropy(), 16),
    [gl],
  );

  const materials = useMemo(
    () => createRivalzLogoMaterials(quality, maxAniso),
    [quality, maxAniso],
  );

  const bevelSegments = quality === 'ultra' || quality === 'high' ? 3 : 2;

  // High-precision extruded 3D reconstruction of official Rivalz SMP vector contours
  const geometries = useMemo(() => {
    const outerPurple = createOutlineExtrudeGeometry(
      RIVALZ_LOGO_VECTORS.outerPurpleShapes,
      {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments,
        curveSegments: 1,
      },
    );

    const blackOutline = createOutlineExtrudeGeometry(
      RIVALZ_LOGO_VECTORS.blackOutlineShapes,
      {
        depth: 0.15,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.013,
        bevelSegments,
        curveSegments: 1,
      },
    );

    const rivalzGeos = RIVALZ_LOGO_VECTORS.rivalzLetters.map((letter) =>
      buildTripletExtrudeGeometry(
        letter.shapes,
        {
          depth: 0.22,
          bevelEnabled: true,
          bevelThickness: 0.022,
          bevelSize: 0.014,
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
          depth: 0.19,
          bevelEnabled: true,
          bevelThickness: 0.019,
          bevelSize: 0.013,
          bevelSegments,
          curveSegments: 1,
        },
        SMP_UV_BOUNDS,
      ),
    );

    return { outerPurple, blackOutline, rivalzGeos, smpGeos };
  }, [bevelSegments]);

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    return () => {
      materials.dispose();
      geometries.outerPurple.dispose();
      geometries.blackOutline.dispose();
      geometries.rivalzGeos.forEach((g) => g.dispose());
      geometries.smpGeos.forEach((g) => g.dispose());
    };
  }, [materials, geometries]);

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

    // Controlled click-to-separate pulse decays smoothly back to locked rest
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

    // Drag rotational inertia + automatic smooth return to resting orientation after inactivity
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
        drag.targetPitch = THREE.MathUtils.damp(drag.targetPitch, 0.02, 2.5, dt);
      }
    }

    // Entrance choreography:
    // Step 2 (0.14..0.52): Individual letters glide into lock
    // Step 3 (0.38..0.68): Backing outline & perimeter lock together
    const lettersReveal = THREE.MathUtils.smoothstep(introP, 0.14, 0.56);
    const backingReveal = THREE.MathUtils.smoothstep(introP, 0.38, 0.68);
    const surfaceLum = THREE.MathUtils.smoothstep(introP, 0.55, 0.9);
    const interactWeight = THREE.MathUtils.smoothstep(introP, 0.8, 1.0);

    // Subtle illumination build during entrance
    materials.rivalzFront.emissiveIntensity = 0.04 + 0.14 * surfaceLum;
    materials.rivalzBevel.emissiveIntensity = 0.03 + 0.12 * surfaceLum;
    materials.purpleBorderMat.emissiveIntensity = 0.04 + 0.15 * surfaceLum;

    // Update individual RIVALZ letters (entrance stagger + click separation pulse)
    RIVALZ_LETTER_OFFSETS.forEach((off, idx) => {
      const mesh = rivalzRefs.current[idx];
      if (!mesh) return;
      const staggerStart = 0.14 + idx * 0.035;
      const letterIn = THREE.MathUtils.smoothstep(
        introP,
        staggerStart,
        staggerStart + 0.34,
      );
      const easeIn = 1 - Math.pow(1 - letterIn, 3);
      const sepAmt = (1 - easeIn) * 1.45 + separateMixRef.current * 0.85;

      mesh.visible = introP > 0.12;
      mesh.position.set(
        off[0] * sepAmt,
        off[1] * sepAmt,
        0.03 + off[2] * sepAmt,
      );
      mesh.rotation.set(
        off[1] * 0.35 * sepAmt,
        off[0] * 0.42 * sepAmt,
        0,
      );
      const letterScale = reducedMotion ? 1 : 0.82 + 0.18 * easeIn;
      mesh.scale.setScalar(letterScale);
    });

    // Update individual SMP letters
    SMP_LETTER_OFFSETS.forEach((off, idx) => {
      const mesh = smpRefs.current[idx];
      if (!mesh) return;
      const staggerStart = 0.24 + idx * 0.04;
      const letterIn = THREE.MathUtils.smoothstep(
        introP,
        staggerStart,
        staggerStart + 0.34,
      );
      const easeIn = 1 - Math.pow(1 - letterIn, 3);
      const sepAmt = (1 - easeIn) * 1.35 + separateMixRef.current * 0.92;

      mesh.visible = introP > 0.18;
      mesh.position.set(
        off[0] * sepAmt,
        off[1] * sepAmt,
        0.11 + off[2] * sepAmt,
      );
      mesh.rotation.set(
        -off[1] * 0.3 * sepAmt,
        off[0] * 0.38 * sepAmt,
        0,
      );
      const letterScale = reducedMotion ? 1 : 0.82 + 0.18 * easeIn;
      mesh.scale.setScalar(letterScale);
    });

    // Lock backing outline & outer border cleanly after letters arrive
    if (frameGroupRef.current) {
      frameGroupRef.current.visible = backingReveal > 0.01;
      frameGroupRef.current.position.z =
        (1 - backingReveal) * -0.45 - separateMixRef.current * 0.08;
      const frameScale = reducedMotion ? 1 : 0.92 + 0.08 * backingReveal;
      frameGroupRef.current.scale.setScalar(frameScale);
    }

    if (rootRef.current) {
      rootRef.current.visible = lettersReveal > 0.01 || introP > 0.12;

      const pointerYaw = px * 0.16 * interactWeight;
      const pointerPitch = -py * 0.09 * interactWeight;

      currentYawRef.current = THREE.MathUtils.damp(
        currentYawRef.current,
        drag.targetYaw + pointerYaw,
        6.5,
        dt,
      );
      currentPitchRef.current = THREE.MathUtils.damp(
        currentPitchRef.current,
        drag.targetPitch + pointerPitch - scrollP * 0.12,
        6.5,
        dt,
      );

      const levitationY = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.032;
      const targetY = levitationY + scrollP * 0.35;
      const targetZ = hoverMixRef.current * 0.07 * interactWeight - scrollP * 1.1;

      rootRef.current.rotation.y = currentYawRef.current;
      rootRef.current.rotation.x = currentPitchRef.current;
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

    // Dynamic cursor-responsive studio light gliding across beveled edges
    if (sweepLightRef?.current) {
      const targetLx =
        introP < 0.82
          ? THREE.MathUtils.lerp(-2.8, 2.2, THREE.MathUtils.smoothstep(introP, 0.45, 0.82))
          : px * 2.4 + 0.3;
      const targetLy = 1.05 + py * 0.95;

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
        (3.4 + hoverMixRef.current * 1.6) * surfaceLum * (1 - scrollP * 0.55),
        4.5,
        dt,
      );
    }
  });

  return (
    <group
      ref={rootRef}
      onClick={(e) => {
        e.stopPropagation();
        onClickLogo?.();
      }}
    >
      {/* Backing Outline Assembly (Purple Perimeter + Matte Obsidian Inner Frame) */}
      <group ref={frameGroupRef}>
        <mesh
          geometry={geometries.outerPurple}
          material={materials.purpleBorder}
          position={[0, 0, -0.14]}
          receiveShadow
        />
        <mesh
          geometry={geometries.blackOutline}
          material={materials.blackOutline}
          position={[0, 0, -0.06]}
          castShadow
          receiveShadow
        />
      </group>

      {/* Extruded RIVALZ Letters (Individual articulated 3D letter meshes) */}
      {geometries.rivalzGeos.map((geo, idx) => (
        <mesh
          key={`rivalz-${RIVALZ_LOGO_VECTORS.rivalzLetters[idx].id}`}
          ref={(el) => {
            rivalzRefs.current[idx] = el;
          }}
          geometry={geo}
          material={materials.rivalzTriplet}
          position={[0, 0, 0.03]}
          castShadow
          receiveShadow
        />
      ))}

      {/* Extruded SMP Letters (Individual articulated 3D letter meshes) */}
      {geometries.smpGeos.map((geo, idx) => (
        <mesh
          key={`smp-${RIVALZ_LOGO_VECTORS.smpLetters[idx].id}`}
          ref={(el) => {
            smpRefs.current[idx] = el;
          }}
          geometry={geo}
          material={materials.smpTriplet}
          position={[0, 0, 0.11]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
};
