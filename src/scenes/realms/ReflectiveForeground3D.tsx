import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import type { RealmPbrAtlas } from '../../design-system/materials/realmTextures';
import type { QualityLevel } from '../../types/brand';
import { createReflectiveTerrainMaterial } from './realmShaders';

interface ReflectiveForeground3DProps {
  quality: QualityLevel;
  atlas: RealmPbrAtlas;
  reflectorRes: number;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  introProgressRef: React.MutableRefObject<number>;
  corruptedHoverRef: React.MutableRefObject<number>;
  rankedHoverRef: React.MutableRefObject<number>;
  weaponsHoverRef: React.MutableRefObject<number>;
}

export const ReflectiveForeground3D: React.FC<ReflectiveForeground3DProps> = ({
  quality,
  atlas,
  reflectorRes,
  isSoftwareGl,
  reducedMotion,
  pointerRef,
  introProgressRef,
  corruptedHoverRef,
  rankedHoverRef,
  weaponsHoverRef,
}) => {
  const terrainMat = useMemo(() => createReflectiveTerrainMaterial(), []);

  useEffect(() => {
    return () => {
      terrainMat.dispose();
    };
  }, [terrainMat]);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const groundReveal = THREE.MathUtils.smoothstep(introP, 0.35, 0.85);

    terrainMat.uniforms.uTime.value = t;
    terrainMat.uniforms.uPointer.value.set(
      pointerRef.current.x,
      pointerRef.current.y,
    );
    terrainMat.uniforms.uCorruptedBoost.value = corruptedHoverRef.current;
    terrainMat.uniforms.uRankedBoost.value = rankedHoverRef.current;
    terrainMat.uniforms.uWeaponsBoost.value = weaponsHoverRef.current;
    terrainMat.uniforms.uIntensity.value = groundReveal;
  });

  const enablePlanarMirror =
    reflectorRes > 0 &&
    (quality === 'ultra' || quality === 'high') &&
    !isSoftwareGl;

  return (
    <group position={[0, -1.6, -4.0]}>
      {/* Unified carved obsidian stone terrain with realm fissures & directional ground bounce */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={terrainMat} receiveShadow>
        <planeGeometry args={[28, 19, 1, 1]} />
      </mesh>

      {/* High-resolution PBR wet-stone puddle planar reflection pass */}
      {enablePlanarMirror && (
        <mesh
          position={[0, 0.015, 0.45]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[19, 13]} />
          <MeshReflectorMaterial
            map={atlas.wetFloorMap}
            normalMap={atlas.wetFloorNormal}
            normalScale={new THREE.Vector2(0.55, 0.55)}
            roughnessMap={atlas.wetFloorRoughness}
            blur={[300, 90]}
            resolution={reflectorRes}
            mixBlur={0.78}
            mixStrength={1.65}
            roughness={0.85}
            depthScale={0.45}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.25}
            color="#100F18"
            metalness={0.28}
            mirror={0.52}
            transparent
            opacity={0.46}
          />
        </mesh>
      )}
    </group>
  );
};
