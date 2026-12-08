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

export interface RivalzLogo3DProps {
  quality: QualityLevel;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollProgressRef: React.MutableRefObject<number>;
  introProgressRef: React.MutableRefObject<number>;
  hoveredRef: React.MutableRefObject<boolean>;
  sweepLightRef?: React.RefObject<THREE.PointLight | null>;
  onReady?: () => void;
}

export const RivalzLogo3D: React.FC<RivalzLogo3DProps> = ({
  quality,
  reducedMotion,
  pointerRef,
  scrollProgressRef,
  introProgressRef,
  hoveredRef,
  sweepLightRef,
  onReady,
}) => {
  const { gl } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const hoverMixRef = useRef(0);

  const maxAniso = useMemo(
    () => Math.min(gl.capabilities.getMaxAnisotropy(), 4),
    [gl],
  );

  const materials = useMemo(
    () => createRivalzLogoMaterials(quality, maxAniso),
    [quality, maxAniso],
  );

  // Moderate architectural extrusion depth & controlled bevels
  const geometries = useMemo(() => {
    const outerPurple = createOutlineExtrudeGeometry(
      RIVALZ_LOGO_VECTORS.outerPurpleShapes,
      {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.009,
        bevelSegments: 1,
        curveSegments: 1,
      },
    );

    const blackOutline = createOutlineExtrudeGeometry(
      RIVALZ_LOGO_VECTORS.blackOutlineShapes,
      {
        depth: 0.12,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 1,
        curveSegments: 1,
      },
    );

    const rivalzGeos = RIVALZ_LOGO_VECTORS.rivalzLetters.map((letter) =>
      buildTripletExtrudeGeometry(
        letter.shapes,
        {
          depth: 0.18,
          bevelEnabled: true,
          bevelThickness: 0.018,
          bevelSize: 0.013,
          bevelSegments: 1,
          curveSegments: 1,
        },
        RIVALZ_UV_BOUNDS,
      ),
    );

    const smpGeos = RIVALZ_LOGO_VECTORS.smpLetters.map((letter) =>
      buildTripletExtrudeGeometry(
        letter.shapes,
        {
          depth: 0.16,
          bevelEnabled: true,
          bevelThickness: 0.016,
          bevelSize: 0.012,
          bevelSegments: 1,
          curveSegments: 1,
        },
        SMP_UV_BOUNDS,
      ),
    );

    return { outerPurple, blackOutline, rivalzGeos, smpGeos };
  }, []);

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

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;
    const isHovered = hoveredRef.current;

    hoverMixRef.current = THREE.MathUtils.damp(
      hoverMixRef.current,
      isHovered ? 1 : 0,
      5.0,
      dt,
    );

    if (rootRef.current) {
      // Controlled silhouette reveal (0.18 -> 0.65), calm resting hero afterward
      const silhouetteReveal = THREE.MathUtils.smoothstep(introP, 0.15, 0.58);
      rootRef.current.visible = silhouetteReveal > 0.01;

      const heroInteract = THREE.MathUtils.smoothstep(introP, 0.78, 1.0);
      const targetRotY = THREE.MathUtils.clamp(px * 0.11 * heroInteract, -0.14, 0.14);
      const targetRotX = THREE.MathUtils.clamp(
        -py * 0.065 * heroInteract - scrollP * 0.14,
        -0.18,
        0.1,
      );

      const introZ = THREE.MathUtils.lerp(-0.4, 0, silhouetteReveal);
      const targetZ = introZ + hoverMixRef.current * 0.08 * heroInteract - scrollP * 1.35;
      const targetY = scrollP * 0.55;
      const scale = reducedMotion ? 1 : THREE.MathUtils.lerp(0.92, 1.0, silhouetteReveal);

      rootRef.current.scale.setScalar(scale);
      rootRef.current.rotation.y = THREE.MathUtils.damp(
        rootRef.current.rotation.y,
        targetRotY,
        5.0,
        dt,
      );
      rootRef.current.rotation.x = THREE.MathUtils.damp(
        rootRef.current.rotation.x,
        targetRotX,
        5.0,
        dt,
      );
      rootRef.current.position.z = THREE.MathUtils.damp(
        rootRef.current.position.z,
        targetZ,
        4.8,
        dt,
      );
      rootRef.current.position.y = THREE.MathUtils.damp(
        rootRef.current.position.y,
        targetY,
        4.8,
        dt,
      );
    }

    // Controlled soft moonlight sweep across the logo during reveal & subtle hover
    if (sweepLightRef?.current) {
      const introSweepX =
        introP >= 0.48 && introP <= 0.85
          ? THREE.MathUtils.lerp(-3.5, 3.2, (introP - 0.48) / 0.37)
          : px * 2.1 + 0.6;
      sweepLightRef.current.position.x = THREE.MathUtils.damp(
        sweepLightRef.current.position.x,
        introSweepX,
        3.8,
        dt,
      );
      sweepLightRef.current.position.y = THREE.MathUtils.damp(
        sweepLightRef.current.position.y,
        1.15 + py * 0.7,
        3.8,
        dt,
      );
      sweepLightRef.current.intensity = THREE.MathUtils.damp(
        sweepLightRef.current.intensity,
        (3.8 + hoverMixRef.current * 1.8) * (1 - scrollP * 0.6),
        4.0,
        dt,
      );
    }
  });

  return (
    <group ref={rootRef}>
      {/* Layer 1: Restrained Deep Violet Outer Rim */}
      <mesh
        geometry={geometries.outerPurple}
        material={materials.purpleBorder}
        position={[0, 0, -0.11]}
        receiveShadow
      />

      {/* Layer 2: Matte Obsidian Inner Outline */}
      <mesh
        geometry={geometries.blackOutline}
        material={materials.blackOutline}
        position={[0, 0, -0.05]}
        castShadow
        receiveShadow
      />

      {/* Layer 3: Extruded RIVALZ Letters */}
      {geometries.rivalzGeos.map((geo, idx) => (
        <mesh
          key={`rivalz-${RIVALZ_LOGO_VECTORS.rivalzLetters[idx].id}`}
          geometry={geo}
          material={materials.rivalzTriplet}
          position={[0, 0, 0.03]}
          castShadow
          receiveShadow
        />
      ))}

      {/* Layer 4: Extruded SMP Letters */}
      {geometries.smpGeos.map((geo, idx) => (
        <mesh
          key={`smp-${RIVALZ_LOGO_VECTORS.smpLetters[idx].id}`}
          geometry={geo}
          material={materials.smpTriplet}
          position={[0, 0, 0.09]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
};
