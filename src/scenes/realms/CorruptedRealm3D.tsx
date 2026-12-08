import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RealmPbrAtlas } from '../../design-system/materials/realmTextures';
import { ensureIndexedTangents } from '../../engine/rendering/StudioEnvironment';
import type { QualityLevel } from '../../types/brand';
import {
  createCorruptedPortalMaterial,
  createMistLayerMaterial,
} from './realmShaders';

interface CorruptedRealm3DProps {
  quality: QualityLevel;
  atlas: RealmPbrAtlas;
  reducedMotion: boolean;
  introProgressRef: React.MutableRefObject<number>;
  hoverWeightRef: React.MutableRefObject<number>;
  warpWeightRef: React.MutableRefObject<number>;
}

const _dummyObj = new THREE.Object3D();

const SHARD_SEEDS = Array.from({ length: 32 }, (_, i) => {
  const angle = (i / 32) * Math.PI * 2 + (i % 3) * 0.4;
  const radius = 1.45 + (i % 5) * 0.4;
  return {
    baseX: Math.cos(angle) * radius * 0.96,
    baseY: 0.85 + (i % 7) * 0.54,
    baseZ: Math.sin(angle) * 0.72 - 0.1,
    scale: 0.065 + (i % 4) * 0.032,
    speed: 0.38 + (i % 5) * 0.12,
    phase: i * 1.17,
  };
});

const CRYSTAL_SPECS: Array<{
  pos: [number, number, number];
  rot: [number, number, number];
  radius: number;
  height: number;
}> = [
  { pos: [-1.82, 0.36, 0.62], rot: [0.16, 0.2, 0.34], radius: 0.22, height: 1.42 },
  { pos: [-1.52, 0.3, 0.88], rot: [0.28, -0.3, 0.18], radius: 0.15, height: 0.96 },
  { pos: [-2.06, 0.26, 0.28], rot: [-0.14, 0.4, 0.48], radius: 0.17, height: 1.05 },
  { pos: [-2.25, 0.42, 0.72], rot: [0.22, 0.6, 0.62], radius: 0.11, height: 0.68 },
  { pos: [1.66, 0.34, 0.66], rot: [0.18, -0.25, -0.36], radius: 0.2, height: 1.22 },
  { pos: [1.92, 0.24, 0.35], rot: [-0.12, 0.2, -0.5], radius: 0.14, height: 0.84 },
  { pos: [-0.98, 0.18, 1.22], rot: [0.34, 0.1, 0.15], radius: 0.12, height: 0.68 },
  { pos: [0.98, 0.18, 1.18], rot: [0.32, -0.22, -0.18], radius: 0.11, height: 0.62 },
];

export const CorruptedRealm3D: React.FC<CorruptedRealm3DProps> = ({
  quality,
  atlas,
  reducedMotion,
  introProgressRef,
  hoverWeightRef,
  warpWeightRef,
}) => {
  const shardsRef = useRef<THREE.InstancedMesh>(null);
  const portalLightRef = useRef<THREE.PointLight>(null);
  const crystalLightRef = useRef<THREE.PointLight>(null);

  const portalMat = useMemo(() => createCorruptedPortalMaterial(), []);
  const mistMat = useMemo(() => createMistLayerMaterial('#8A2CE2'), []);

  const {
    obsidianMat,
    cryingSeamMat,
    crystalMat,
    daisGeo,
    blockGeo,
    corbelGeo,
    pillarGeo,
    shardGeo,
    crystalGeos,
  } = useMemo(() => {
    const obsidianMat = new THREE.MeshStandardMaterial({
      map: atlas.obsidianMap,
      normalMap: atlas.obsidianNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: atlas.obsidianRoughness,
      roughness: 0.72,
      metalness: 0.24,
      envMapIntensity: 1.05,
    });
    const cryingSeamMat = new THREE.MeshStandardMaterial({
      map: atlas.obsidianMap,
      normalMap: atlas.obsidianNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      emissiveMap: atlas.cryingEmissive,
      emissive: new THREE.Color('#B24BFF'),
      emissiveIntensity: 1.45,
      roughness: 0.42,
      metalness: 0.25,
      envMapIntensity: 0.95,
    });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      normalMap: atlas.crystalNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: atlas.crystalRoughness,
      color: '#9D42F5',
      emissive: '#6B21A8',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      iridescence: 0.65,
      iridescenceIOR: 1.5,
      envMapIntensity: 1.35,
    });

    const daisShape = new THREE.Shape();
    daisShape.moveTo(-2.6, -1.35);
    daisShape.lineTo(2.45, -1.35);
    daisShape.lineTo(2.05, 1.25);
    daisShape.lineTo(-2.15, 1.25);
    daisShape.closePath();

    const daisGeo = new THREE.ExtrudeGeometry(daisShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.055,
      bevelSegments: 2,
    });
    daisGeo.rotateX(-Math.PI / 2);
    daisGeo.computeVertexNormals();
    ensureIndexedTangents(daisGeo);

    const blockGeo = new THREE.BoxGeometry(0.58, 0.58, 0.6);
    const corbelGeo = new THREE.BoxGeometry(0.74, 0.34, 0.72);
    const pillarGeo = new THREE.BoxGeometry(0.5, 2.6, 0.5);
    const shardGeo = new THREE.OctahedronGeometry(1, 0);

    const crystalGeos = CRYSTAL_SPECS.map((c) => {
      const geo = new THREE.ConeGeometry(c.radius, c.height, 6);
      geo.translate(0, c.height * 0.5, 0);
      geo.computeVertexNormals();
      return geo;
    });

    return {
      obsidianMat,
      cryingSeamMat,
      crystalMat,
      daisGeo,
      blockGeo,
      corbelGeo,
      pillarGeo,
      shardGeo,
      crystalGeos,
    };
  }, [atlas]);

  const shardCount =
    quality === 'ultra' ? 32 : quality === 'high' ? 24 : quality === 'balanced' ? 16 : 8;

  useEffect(() => {
    return () => {
      portalMat.dispose();
      mistMat.dispose();
      obsidianMat.dispose();
      cryingSeamMat.dispose();
      crystalMat.dispose();
      daisGeo.dispose();
      blockGeo.dispose();
      corbelGeo.dispose();
      pillarGeo.dispose();
      shardGeo.dispose();
      crystalGeos.forEach((g) => g.dispose());
    };
  }, [
    portalMat,
    mistMat,
    obsidianMat,
    cryingSeamMat,
    crystalMat,
    daisGeo,
    blockGeo,
    corbelGeo,
    pillarGeo,
    shardGeo,
    crystalGeos,
  ]);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const hoverW = hoverWeightRef.current;
    const warpW = warpWeightRef.current;

    const portalAwaken = THREE.MathUtils.smoothstep(introP, 0.04, 0.34);

    portalMat.uniforms.uTime.value = t;
    portalMat.uniforms.uIntensity.value =
      portalAwaken * (1.02 + hoverW * 0.38 + warpW * 0.5);
    portalMat.uniforms.uHover.value = hoverW;
    portalMat.uniforms.uWarp.value = warpW;

    mistMat.uniforms.uTime.value = t;
    mistMat.uniforms.uOpacity.value = (0.24 + hoverW * 0.14) * portalAwaken;

    const pulse = 0.5 + 0.5 * Math.sin(t * 1.45);
    crystalMat.emissiveIntensity =
      (0.48 + pulse * 0.24 + hoverW * 0.48) * portalAwaken;
    cryingSeamMat.emissiveIntensity =
      (1.1 + pulse * 0.42 + hoverW * 0.65) * portalAwaken;

    if (portalLightRef.current) {
      portalLightRef.current.intensity =
        (6.4 + hoverW * 4.8 + pulse * 0.9) * portalAwaken;
    }
    if (crystalLightRef.current) {
      crystalLightRef.current.intensity = (3.4 + hoverW * 2.5) * portalAwaken;
    }

    if (shardsRef.current) {
      for (let i = 0; i < shardCount; i++) {
        const s = SHARD_SEEDS[i];
        const bob = Math.sin(t * s.speed + s.phase) * 0.16;
        const driftX = Math.cos(t * 0.3 + s.phase) * 0.08;
        _dummyObj.position.set(
          s.baseX + driftX,
          s.baseY + bob + hoverW * 0.16,
          s.baseZ,
        );
        _dummyObj.rotation.set(
          t * 0.35 + s.phase,
          t * 0.48 + s.phase * 0.7,
          s.phase * 0.3,
        );
        const sc = s.scale * (0.65 + 0.35 * portalAwaken) * (1 + hoverW * 0.15);
        _dummyObj.scale.set(sc, sc * 1.5, sc);
        _dummyObj.updateMatrix();
        shardsRef.current.setMatrixAt(i, _dummyObj.matrix);
      }
      shardsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const frameBlocks: Array<{ pos: [number, number, number]; seam?: boolean }> = [
    { pos: [-1.28, 0.56, 0] },
    { pos: [-1.28, 1.15, 0], seam: true },
    { pos: [-1.28, 1.74, 0] },
    { pos: [-1.28, 2.33, 0], seam: true },
    { pos: [-1.28, 2.92, 0] },
    { pos: [1.28, 0.56, 0] },
    { pos: [1.28, 1.15, 0], seam: true },
    { pos: [1.28, 1.74, 0] },
    { pos: [1.28, 2.33, 0], seam: true },
    { pos: [1.28, 2.92, 0] },
    { pos: [-0.66, 3.44, 0], seam: true },
    { pos: [0, 3.52, 0] },
    { pos: [0.66, 3.44, 0], seam: true },
    { pos: [0, 0.25, 0.06] },
  ];

  const cast = quality === 'ultra' || quality === 'high';

  return (
    <group position={[-4.55, -1.58, -4.65]} rotation={[0, 0.26, 0]}>
      {/* Stepped fractured obsidian dais */}
      <mesh geometry={daisGeo} material={obsidianMat} receiveShadow />
      <mesh position={[0, 0.24, 0.18]} material={obsidianMat} receiveShadow>
        <boxGeometry args={[3.4, 0.24, 1.9]} />
      </mesh>

      {/* Terraced obsidian cliff outcrops flanking portal */}
      <mesh position={[-2.55, 1.45, -0.95]} material={obsidianMat} castShadow={cast} receiveShadow>
        <boxGeometry args={[1.35, 3.1, 1.55]} />
      </mesh>
      <mesh position={[-2.15, 2.75, -1.15]} material={obsidianMat} castShadow={cast}>
        <boxGeometry args={[0.85, 1.35, 0.95]} />
      </mesh>
      <mesh position={[2.35, 1.1, -1.05]} material={obsidianMat} castShadow={cast} receiveShadow>
        <boxGeometry args={[1.15, 2.25, 1.35]} />
      </mesh>

      {/* Monumental Obsidian Portal Arch + Stepped Corbels & Keystone */}
      <group>
        {frameBlocks.map((b, idx) => (
          <mesh
            key={idx}
            geometry={blockGeo}
            material={b.seam ? cryingSeamMat : obsidianMat}
            position={b.pos}
            castShadow={cast}
            receiveShadow
          />
        ))}
        {/* Carved corner corbel capitals & projecting lintel crest */}
        <mesh geometry={corbelGeo} material={obsidianMat} position={[-1.28, 3.36, 0.04]} castShadow={cast} />
        <mesh geometry={corbelGeo} material={obsidianMat} position={[1.28, 3.36, 0.04]} castShadow={cast} />
        <mesh position={[0, 3.88, 0.04]} material={cryingSeamMat} castShadow={cast}>
          <boxGeometry args={[0.72, 0.42, 0.72]} />
        </mesh>
        <mesh position={[0, 4.24, 0.04]} material={obsidianMat}>
          <boxGeometry args={[0.36, 0.42, 0.4]} />
        </mesh>
        {/* Crying obsidian inner energy strips */}
        <mesh position={[-0.96, 1.82, 0.02]} material={cryingSeamMat}>
          <boxGeometry args={[0.05, 2.65, 0.44]} />
        </mesh>
        <mesh position={[0.96, 1.82, 0.02]} material={cryingSeamMat}>
          <boxGeometry args={[0.05, 2.65, 0.44]} />
        </mesh>
      </group>

      {/* Animated HDR GLSL Portal Surface */}
      <mesh position={[0, 1.86, 0]} material={portalMat}>
        <planeGeometry args={[2.02, 2.95, 24, 28]} />
      </mesh>

      {/* Ruined fractured temple pillars */}
      <group position={[-2.25, 0, -0.45]}>
        <mesh geometry={pillarGeo} material={obsidianMat} position={[0, 1.3, 0]} castShadow={cast} />
        <mesh position={[0, 2.65, 0]} material={cryingSeamMat}>
          <boxGeometry args={[0.62, 0.22, 0.62]} />
        </mesh>
      </group>
      <group position={[2.05, 0, -0.78]} scale={[0.88, 0.76, 0.88]}>
        <mesh geometry={pillarGeo} material={obsidianMat} position={[0, 1.3, 0]} castShadow={cast} />
        <mesh position={[0, 2.65, 0]} material={cryingSeamMat}>
          <boxGeometry args={[0.62, 0.22, 0.62]} />
        </mesh>
      </group>

      {/* Clustered Amethyst Crystal Formations */}
      {CRYSTAL_SPECS.map((c, idx) => (
        <mesh
          key={idx}
          geometry={crystalGeos[idx]}
          material={crystalMat}
          position={c.pos}
          rotation={c.rot}
        />
      ))}

      {/* Ground-hugging volumetric purple chasm mist */}
      {quality !== 'low' && quality !== 'minimal' && (
        <mesh position={[0, 0.45, 0.85]} material={mistMat}>
          <planeGeometry args={[6.2, 2.2]} />
        </mesh>
      )}

      {/* Instanced Floating Obsidian Shards */}
      <instancedMesh
        ref={shardsRef}
        args={[shardGeo, obsidianMat, shardCount]}
        frustumCulled={false}
      />

      {/* Scoped HDR Violet Environmental Illumination */}
      <pointLight
        ref={portalLightRef}
        position={[0, 1.9, 1.2]}
        color="#A855F7"
        intensity={6.4}
        distance={10.5}
        decay={1.8}
      />
      <pointLight
        ref={crystalLightRef}
        position={[-1.65, 0.9, 1.25]}
        color="#D8B4FE"
        intensity={3.4}
        distance={6.2}
        decay={2}
      />
    </group>
  );
};
