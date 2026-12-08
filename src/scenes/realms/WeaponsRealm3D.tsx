import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RealmPbrAtlas } from '../../design-system/materials/realmTextures';
import { ensureIndexedTangents } from '../../engine/rendering/StudioEnvironment';
import type { QualityLevel } from '../../types/brand';
import {
  createBannerClothMaterial,
  createEmberParticleMaterial,
  createHeatDistortionMaterial,
  createMistLayerMaterial,
  createVolcanicLavaMaterial,
} from './realmShaders';

interface WeaponsRealm3DProps {
  quality: QualityLevel;
  atlas: RealmPbrAtlas;
  reducedMotion: boolean;
  dpr: number;
  introProgressRef: React.MutableRefObject<number>;
  hoverWeightRef: React.MutableRefObject<number>;
}

export const WeaponsRealm3D: React.FC<WeaponsRealm3DProps> = ({
  quality,
  atlas,
  reducedMotion,
  dpr,
  introProgressRef,
  hoverWeightRef,
}) => {
  const swordLightRef = useRef<THREE.PointLight>(null);
  const lavaLightRef = useRef<THREE.PointLight>(null);

  const lavaMat = useMemo(() => createVolcanicLavaMaterial(), []);
  const heatMat = useMemo(() => createHeatDistortionMaterial(), []);
  const emberMat = useMemo(() => createEmberParticleMaterial(), []);
  const ashMistMat = useMemo(() => createMistLayerMaterial('#E85A20'), []);
  const bannerMatA = useMemo(
    () => createBannerClothMaterial('#171216', '#D4483B'),
    [],
  );
  const bannerMatB = useMemo(
    () => createBannerClothMaterial('#171216', '#E56D28'),
    [],
  );

  const emberCount =
    quality === 'ultra' ? 128 : quality === 'high' ? 88 : quality === 'balanced' ? 54 : 24;

  const {
    basaltMat,
    forgedIronMat,
    bladeSteelMat,
    emberEdgeMat,
    bladeGeo,
    fullerGeo,
    guardGeo,
    anvilGeo,
    shieldGeo,
    bannerGeo,
    emberGeo,
  } = useMemo(() => {
    const basaltMat = new THREE.MeshStandardMaterial({
      map: atlas.basaltMap,
      normalMap: atlas.basaltNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: atlas.basaltRoughness,
      emissiveMap: atlas.basaltEmissive,
      emissive: new THREE.Color('#FF5A1F'),
      emissiveIntensity: 0.78,
      roughness: 0.82,
      metalness: 0.18,
      envMapIntensity: 0.9,
    });
    const forgedIronMat = new THREE.MeshStandardMaterial({
      normalMap: atlas.steelNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: atlas.steelRoughness,
      color: '#2A232E',
      roughness: 0.42,
      metalness: 0.84,
      envMapIntensity: 1.15,
    });
    const bladeSteelMat = new THREE.MeshPhysicalMaterial({
      normalMap: atlas.steelNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: atlas.steelRoughness,
      color: '#7A8196',
      roughness: 0.22,
      metalness: 0.92,
      clearcoat: 0.55,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
    });
    const emberEdgeMat = new THREE.MeshStandardMaterial({
      color: '#FF7024',
      emissive: '#FF5410',
      emissiveIntensity: 1.55,
      roughness: 0.28,
      metalness: 0.35,
    });

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -1.72);
    bladeShape.lineTo(-0.36, -1.08);
    bladeShape.lineTo(-0.36, 1.4);
    bladeShape.lineTo(0.36, 1.4);
    bladeShape.lineTo(0.36, -1.08);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    bladeGeo.translate(0, 0, -0.075);
    bladeGeo.computeVertexNormals();
    ensureIndexedTangents(bladeGeo);

    const fullerGeo = new THREE.BoxGeometry(0.11, 2.32, 0.25);
    const guardGeo = new THREE.BoxGeometry(1.52, 0.24, 0.34);

    const anvilShape = new THREE.Shape();
    anvilShape.moveTo(-0.48, 0);
    anvilShape.lineTo(0.48, 0);
    anvilShape.lineTo(0.36, 0.2);
    anvilShape.lineTo(0.22, 0.2);
    anvilShape.lineTo(0.24, 0.52);
    anvilShape.lineTo(0.58, 0.58);
    anvilShape.lineTo(0.58, 0.78);
    anvilShape.lineTo(-0.36, 0.78);
    anvilShape.lineTo(-0.7, 0.64);
    anvilShape.lineTo(-0.24, 0.52);
    anvilShape.lineTo(-0.22, 0.2);
    anvilShape.lineTo(-0.36, 0.2);
    anvilShape.closePath();

    const anvilGeo = new THREE.ExtrudeGeometry(anvilShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    anvilGeo.translate(0, 0, -0.22);
    anvilGeo.computeVertexNormals();
    ensureIndexedTangents(anvilGeo);

    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.32, 0.42);
    shieldShape.lineTo(0.32, 0.42);
    shieldShape.lineTo(0.32, -0.08);
    shieldShape.lineTo(0, -0.46);
    shieldShape.lineTo(-0.32, -0.08);
    shieldShape.closePath();

    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    shieldGeo.computeVertexNormals();

    const bannerGeo = new THREE.PlaneGeometry(0.46, 1.65, 6, 12);
    bannerMatA.uniforms.uPhaseOffset.value = 0.7;
    bannerMatB.uniforms.uPhaseOffset.value = 2.3;

    const emberGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(emberCount * 3);
    const seeds = new Float32Array(emberCount);
    const sizes = new Float32Array(emberCount);

    for (let i = 0; i < emberCount; i++) {
      const s1 = ((i * 73 + 17) % 100) / 100;
      const s2 = ((i * 41 + 29) % 100) / 100;
      const s3 = ((i * 89 + 11) % 100) / 100;
      positions[i * 3] = (s1 - 0.5) * 4.6;
      positions[i * 3 + 1] = 0.1 + s2 * 0.55;
      positions[i * 3 + 2] = (s3 - 0.5) * 2.8;
      seeds[i] = (i * 0.6180339887) % 1;
      sizes[i] = 1.65 + s2 * 2.3;
    }

    emberGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    emberGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    return {
      basaltMat,
      forgedIronMat,
      bladeSteelMat,
      emberEdgeMat,
      bladeGeo,
      fullerGeo,
      guardGeo,
      anvilGeo,
      shieldGeo,
      bannerGeo,
      emberGeo,
    };
  }, [atlas, emberCount, bannerMatA, bannerMatB]);

  useEffect(() => {
    return () => {
      lavaMat.dispose();
      heatMat.dispose();
      emberMat.dispose();
      ashMistMat.dispose();
      bannerMatA.dispose();
      bannerMatB.dispose();
      basaltMat.dispose();
      forgedIronMat.dispose();
      bladeSteelMat.dispose();
      emberEdgeMat.dispose();
      bladeGeo.dispose();
      fullerGeo.dispose();
      guardGeo.dispose();
      anvilGeo.dispose();
      shieldGeo.dispose();
      bannerGeo.dispose();
      emberGeo.dispose();
    };
  }, [
    lavaMat,
    heatMat,
    emberMat,
    ashMistMat,
    bannerMatA,
    bannerMatB,
    basaltMat,
    forgedIronMat,
    bladeSteelMat,
    emberEdgeMat,
    bladeGeo,
    fullerGeo,
    guardGeo,
    anvilGeo,
    shieldGeo,
    bannerGeo,
    emberGeo,
  ]);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const hoverW = hoverWeightRef.current;

    const volcanicAwaken = THREE.MathUtils.smoothstep(introP, 0.22, 0.52);

    lavaMat.uniforms.uTime.value = t;
    lavaMat.uniforms.uIntensity.value = volcanicAwaken * (1.02 + hoverW * 0.35);
    lavaMat.uniforms.uHover.value = hoverW;

    heatMat.uniforms.uTime.value = t;
    heatMat.uniforms.uIntensity.value = volcanicAwaken;
    heatMat.uniforms.uHover.value = hoverW;

    ashMistMat.uniforms.uTime.value = t;
    ashMistMat.uniforms.uOpacity.value = (0.18 + hoverW * 0.12) * volcanicAwaken;

    emberMat.uniforms.uTime.value = t;
    emberMat.uniforms.uIntensity.value = volcanicAwaken;
    emberMat.uniforms.uHover.value = hoverW;
    emberMat.uniforms.uPixelRatio.value = dpr;

    bannerMatA.uniforms.uTime.value = t;
    bannerMatA.uniforms.uIntensity.value =
      0.84 + volcanicAwaken * 0.25 + hoverW * 0.2;
    bannerMatB.uniforms.uTime.value = t;
    bannerMatB.uniforms.uIntensity.value =
      0.84 + volcanicAwaken * 0.25 + hoverW * 0.2;

    const flicker = 0.92 + 0.08 * Math.sin(t * 4.2);
    basaltMat.emissiveIntensity = (0.62 + hoverW * 0.4) * flicker * volcanicAwaken;
    emberEdgeMat.emissiveIntensity =
      (1.25 + hoverW * 0.72) * flicker * volcanicAwaken;

    if (swordLightRef.current) {
      swordLightRef.current.intensity =
        (4.4 + hoverW * 3.8) * flicker * volcanicAwaken;
    }
    if (lavaLightRef.current) {
      lavaLightRef.current.intensity =
        (5.4 + hoverW * 3.0) * flicker * volcanicAwaken;
    }
  });

  const cast = quality === 'ultra' || quality === 'high';

  return (
    <group position={[4.55, -1.58, -4.65]} rotation={[0, -0.26, 0]}>
      {/* Stepped fractured volcanic basalt rock tiers & distant ridge spires */}
      <mesh position={[0, 0.24, 0]} material={basaltMat} receiveShadow>
        <boxGeometry args={[4.2, 0.48, 2.9]} />
      </mesh>
      <mesh position={[0.45, 0.64, -0.35]} material={basaltMat} castShadow={cast} receiveShadow>
        <boxGeometry args={[2.7, 0.46, 2.0]} />
      </mesh>
      <mesh position={[-1.25, 0.46, 0.58]} material={basaltMat} receiveShadow>
        <boxGeometry args={[1.45, 0.36, 1.25]} />
      </mesh>
      <mesh position={[2.25, 1.5, -1.1]} material={basaltMat} castShadow={cast}>
        <boxGeometry args={[1.45, 3.1, 1.55]} />
      </mesh>
      <mesh position={[1.85, 2.6, -1.25]} material={basaltMat}>
        <boxGeometry args={[0.9, 1.35, 0.95]} />
      </mesh>

      {/* Monumental Damascus Forged Broadsword */}
      <group position={[0.25, 2.22, 0.15]} rotation={[0.08, -0.18, 0.22]}>
        <mesh
          geometry={bladeGeo}
          material={bladeSteelMat}
          castShadow={cast}
        />
        <mesh geometry={fullerGeo} material={emberEdgeMat} position={[0, 0.1, 0]} />
        <mesh geometry={guardGeo} material={forgedIronMat} position={[0, 1.52, 0]} castShadow={cast} />
        <mesh position={[-0.76, 1.52, 0]} material={forgedIronMat}>
          <octahedronGeometry args={[0.17, 0]} />
        </mesh>
        <mesh position={[0.76, 1.52, 0]} material={forgedIronMat}>
          <octahedronGeometry args={[0.17, 0]} />
        </mesh>
        <mesh position={[0, 2.02, 0]} material={basaltMat}>
          <boxGeometry args={[0.18, 0.82, 0.18]} />
        </mesh>
        <mesh position={[0, 2.52, 0]} material={emberEdgeMat}>
          <octahedronGeometry args={[0.22, 0]} />
        </mesh>
      </group>

      {/* Forged Anvil & Resting Shield */}
      <mesh
        geometry={anvilGeo}
        material={forgedIronMat}
        position={[-1.25, 0.64, 0.6]}
        rotation={[0, 0.35, 0]}
        castShadow={cast}
      />
      <mesh
        geometry={shieldGeo}
        material={forgedIronMat}
        position={[-0.58, 0.62, 1.05]}
        rotation={[-0.38, 0.42, 0.14]}
      />

      {/* Forged Steel Pillars & Woven Heraldic Banners */}
      <group position={[-1.82, 0.35, -0.7]}>
        <mesh position={[0, 1.5, 0]} material={forgedIronMat} castShadow={cast}>
          <boxGeometry args={[0.3, 3.0, 0.3]} />
        </mesh>
        <mesh position={[0.34, 2.85, 0.05]} material={forgedIronMat}>
          <boxGeometry args={[0.72, 0.09, 0.09]} />
        </mesh>
        <mesh geometry={bannerGeo} material={bannerMatA} position={[0.38, 2.0, 0.06]} />
      </group>

      <group position={[1.98, 0.55, -0.75]}>
        <mesh position={[0, 1.7, 0]} material={forgedIronMat} castShadow={cast}>
          <boxGeometry args={[0.32, 3.4, 0.32]} />
        </mesh>
        <mesh position={[-0.34, 3.2, 0.05]} material={forgedIronMat}>
          <boxGeometry args={[0.72, 0.09, 0.09]} />
        </mesh>
        <mesh geometry={bannerGeo} material={bannerMatB} position={[-0.38, 2.35, 0.06]} />
      </group>

      {/* Flowing HDR Volcanic Magma Channels */}
      <mesh
        position={[-0.3, 0.49, 0.9]}
        rotation={[-Math.PI / 2, 0, -0.22]}
        material={lavaMat}
      >
        <planeGeometry args={[1.25, 2.55, 8, 16]} />
      </mesh>
      <mesh
        position={[1.18, 0.88, -0.1]}
        rotation={[-Math.PI / 2, 0, 0.35]}
        material={lavaMat}
      >
        <planeGeometry args={[0.92, 2.2, 8, 14]} />
      </mesh>

      {/* Heat Distortion Haze + Volcanic Ash Mist */}
      {quality !== 'low' && quality !== 'minimal' && (
        <>
          <mesh position={[0.2, 1.68, 0.25]} material={heatMat}>
            <planeGeometry args={[2.8, 2.5]} />
          </mesh>
          <mesh position={[0, 0.48, 0.9]} material={ashMistMat}>
            <planeGeometry args={[6.0, 2.0]} />
          </mesh>
        </>
      )}

      {/* GPU Rising Embers */}
      <points geometry={emberGeo} material={emberMat} frustumCulled={false} />

      {/* Controlled Scoped Volcanic Lighting */}
      <pointLight
        ref={swordLightRef}
        position={[0.3, 2.25, 1.2]}
        color="#FF7D35"
        intensity={4.4}
        distance={8.8}
        decay={1.9}
      />
      <pointLight
        ref={lavaLightRef}
        position={[-0.3, 0.85, 1.2]}
        color="#EC4F16"
        intensity={5.4}
        distance={8.2}
        decay={2}
      />
    </group>
  );
};
