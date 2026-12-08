import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RealmPbrAtlas } from '../../design-system/materials/realmTextures';
import { ensureIndexedTangents } from '../../engine/rendering/StudioEnvironment';
import type { QualityLevel } from '../../types/brand';
import {
  createBannerClothMaterial,
  createCelestialBeamMaterial,
  createCloudWispMaterial,
  createMistLayerMaterial,
} from './realmShaders';

interface RankedRealm3DProps {
  quality: QualityLevel;
  atlas: RealmPbrAtlas;
  reducedMotion: boolean;
  introProgressRef: React.MutableRefObject<number>;
  hoverWeightRef: React.MutableRefObject<number>;
  gateOpenRef: React.MutableRefObject<number>;
}

export const RankedRealm3D: React.FC<RankedRealm3DProps> = ({
  quality,
  atlas,
  reducedMotion,
  introProgressRef,
  hoverWeightRef,
  gateOpenRef,
}) => {
  const beamRef = useRef<THREE.Mesh>(null);
  const crownRef = useRef<THREE.Group>(null);
  const leftGateRef = useRef<THREE.Group>(null);
  const rightGateRef = useRef<THREE.Group>(null);
  const citadelLightRef = useRef<THREE.PointLight>(null);
  const crownLightRef = useRef<THREE.PointLight>(null);

  const beamMat = useMemo(() => createCelestialBeamMaterial(), []);
  const cloudMatA = useMemo(() => createCloudWispMaterial(), []);
  const cloudMatB = useMemo(() => createCloudWispMaterial(), []);
  const valleyMistMat = useMemo(() => createMistLayerMaterial('#BFD0EE'), []);
  const bannerLeftMat = useMemo(
    () => createBannerClothMaterial('#E2E6F2', '#D4B062'),
    [],
  );
  const bannerRightMat = useMemo(
    () => createBannerClothMaterial('#E2E6F2', '#D4B062'),
    [],
  );

  const {
    ivoryStoneMat,
    silverAccentMat,
    goldTrimMat,
    darkSlateRoofMat,
    lancetWindowMat,
    crownJewelMat,
    archGeo,
    crownRingGeo,
    crownSpikeGeo,
    towerBodyGeo,
    spireGeo,
    bannerGeo,
  } = useMemo(() => {
    const ivoryStoneMat = new THREE.MeshStandardMaterial({
      map: atlas.castleStoneMap,
      normalMap: atlas.castleStoneNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: atlas.castleStoneRoughness,
      color: '#ECEEF6',
      roughness: 0.56,
      metalness: 0.12,
      envMapIntensity: 0.95,
    });
    const silverAccentMat = new THREE.MeshPhysicalMaterial({
      color: '#DCE4F4',
      roughness: 0.18,
      metalness: 0.86,
      clearcoat: 0.65,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
    });
    const goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: '#EAC670',
      emissive: '#4D390E',
      emissiveIntensity: 0.32,
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.45,
      envMapIntensity: 1.4,
    });
    const darkSlateRoofMat = new THREE.MeshStandardMaterial({
      map: atlas.slateRoofMap,
      normalMap: atlas.slateRoofNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.48,
      metalness: 0.35,
      envMapIntensity: 1.05,
    });
    const lancetWindowMat = new THREE.MeshStandardMaterial({
      map: atlas.lancetWindowMap,
      emissiveMap: atlas.lancetWindowEmissive,
      emissive: new THREE.Color('#FFDF9A'),
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.1,
    });
    const crownJewelMat = new THREE.MeshPhysicalMaterial({
      color: '#BAE6FD',
      emissive: '#38BDF8',
      emissiveIntensity: 1.5,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    });

    const archOuter = new THREE.Shape();
    archOuter.moveTo(-1.42, 0);
    archOuter.lineTo(-1.42, 2.45);
    archOuter.lineTo(-1.02, 3.22);
    archOuter.lineTo(0, 3.72);
    archOuter.lineTo(1.02, 3.22);
    archOuter.lineTo(1.42, 2.45);
    archOuter.lineTo(1.42, 0);
    archOuter.closePath();

    const archHole = new THREE.Path();
    archHole.moveTo(-0.84, 0);
    archHole.lineTo(-0.84, 1.98);
    archHole.lineTo(0, 2.72);
    archHole.lineTo(0.84, 1.98);
    archHole.lineTo(0.84, 0);
    archHole.closePath();
    archOuter.holes.push(archHole);

    const archGeo = new THREE.ExtrudeGeometry(archOuter, {
      depth: 0.66,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 2,
    });
    archGeo.translate(0, 0, -0.33);
    archGeo.computeVertexNormals();
    ensureIndexedTangents(archGeo);

    const crownRingGeo = new THREE.CylinderGeometry(0.74, 0.58, 0.34, 8, 1, true);
    const crownSpikeGeo = new THREE.ConeGeometry(0.12, 0.52, 4);
    const towerBodyGeo = new THREE.CylinderGeometry(0.48, 0.58, 5.1, 8);
    const spireGeo = new THREE.ConeGeometry(0.58, 1.85, 8);
    const bannerGeo = new THREE.PlaneGeometry(0.46, 1.65, 6, 12);

    bannerLeftMat.uniforms.uPhaseOffset.value = 0.0;
    bannerRightMat.uniforms.uPhaseOffset.value = 1.65;

    return {
      ivoryStoneMat,
      silverAccentMat,
      goldTrimMat,
      darkSlateRoofMat,
      lancetWindowMat,
      crownJewelMat,
      archGeo,
      crownRingGeo,
      crownSpikeGeo,
      towerBodyGeo,
      spireGeo,
      bannerGeo,
    };
  }, [atlas, bannerLeftMat, bannerRightMat]);

  useEffect(() => {
    return () => {
      beamMat.dispose();
      cloudMatA.dispose();
      cloudMatB.dispose();
      valleyMistMat.dispose();
      bannerLeftMat.dispose();
      bannerRightMat.dispose();
      ivoryStoneMat.dispose();
      silverAccentMat.dispose();
      goldTrimMat.dispose();
      darkSlateRoofMat.dispose();
      lancetWindowMat.dispose();
      crownJewelMat.dispose();
      archGeo.dispose();
      crownRingGeo.dispose();
      crownSpikeGeo.dispose();
      towerBodyGeo.dispose();
      spireGeo.dispose();
      bannerGeo.dispose();
    };
  }, [
    beamMat,
    cloudMatA,
    cloudMatB,
    valleyMistMat,
    bannerLeftMat,
    bannerRightMat,
    ivoryStoneMat,
    silverAccentMat,
    goldTrimMat,
    darkSlateRoofMat,
    lancetWindowMat,
    crownJewelMat,
    archGeo,
    crownRingGeo,
    crownSpikeGeo,
    towerBodyGeo,
    spireGeo,
    bannerGeo,
  ]);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const hoverW = hoverWeightRef.current;
    const gateOpen = THREE.MathUtils.clamp(gateOpenRef.current, 0, 1);

    const castleAwaken = THREE.MathUtils.smoothstep(introP, 0.14, 0.48);

    beamMat.uniforms.uTime.value = t;
    beamMat.uniforms.uIntensity.value = castleAwaken * (1.05 + hoverW * 0.25);
    beamMat.uniforms.uHover.value = hoverW;

    cloudMatA.uniforms.uTime.value = t;
    cloudMatA.uniforms.uOpacity.value = (0.24 + hoverW * 0.08) * castleAwaken;
    cloudMatB.uniforms.uTime.value = t * 0.72 + 4.1;
    cloudMatB.uniforms.uOpacity.value = (0.2 + hoverW * 0.06) * castleAwaken;

    valleyMistMat.uniforms.uTime.value = t;
    valleyMistMat.uniforms.uOpacity.value = (0.2 + hoverW * 0.08) * castleAwaken;

    bannerLeftMat.uniforms.uTime.value = t;
    bannerLeftMat.uniforms.uIntensity.value =
      0.85 + castleAwaken * 0.3 + hoverW * 0.25;
    bannerRightMat.uniforms.uTime.value = t;
    bannerRightMat.uniforms.uIntensity.value =
      0.85 + castleAwaken * 0.3 + hoverW * 0.25;

    lancetWindowMat.emissiveIntensity = (1.15 + hoverW * 0.45) * castleAwaken;
    crownJewelMat.emissiveIntensity = (1.35 + hoverW * 0.6) * castleAwaken;

    if (crownRef.current) {
      crownRef.current.rotation.y = t * 0.22;
      crownRef.current.position.y = 5.65 + Math.sin(t * 1.1) * 0.05;
    }

    if (leftGateRef.current && rightGateRef.current) {
      leftGateRef.current.position.x = -0.42 - gateOpen * 0.76;
      rightGateRef.current.position.x = 0.42 + gateOpen * 0.76;
      leftGateRef.current.rotation.y = gateOpen * 0.65;
      rightGateRef.current.rotation.y = -gateOpen * 0.65;
    }

    if (citadelLightRef.current) {
      citadelLightRef.current.intensity = (4.2 + hoverW * 4.0) * castleAwaken;
    }
    if (crownLightRef.current) {
      crownLightRef.current.intensity = (3.4 + hoverW * 3.5) * castleAwaken;
    }
  });

  const crownSpikes = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return {
      x: Math.cos(a) * 0.68,
      z: Math.sin(a) * 0.68,
      rotY: -a,
    };
  });

  const cast = quality === 'ultra' || quality === 'high';

  return (
    <group position={[0, -1.58, -7.4]}>
      {/* Stepped stone terrace & grand approach stairs */}
      <mesh position={[0, 0.14, 0.85]} material={ivoryStoneMat} receiveShadow>
        <boxGeometry args={[7.6, 0.28, 3.4]} />
      </mesh>
      <mesh position={[0, 0.35, 0.32]} material={ivoryStoneMat} receiveShadow>
        <boxGeometry args={[5.8, 0.22, 2.3]} />
      </mesh>
      {/* Curtain wall wing parapets */}
      <mesh position={[-2.6, 1.35, -0.35]} material={ivoryStoneMat} castShadow={cast} receiveShadow>
        <boxGeometry args={[2.1, 2.1, 0.75]} />
      </mesh>
      <mesh position={[2.6, 1.35, -0.35]} material={ivoryStoneMat} castShadow={cast} receiveShadow>
        <boxGeometry args={[2.1, 2.1, 0.75]} />
      </mesh>
      {([-2.3, -1.9, 1.9, 2.3] as const).map((wx, idx) => (
        <mesh key={idx} position={[wx, 1.48, 0.04]} material={lancetWindowMat}>
          <planeGeometry args={[0.26, 0.72]} />
        </mesh>
      ))}

      {/* Grand Gothic Entrance Arch + Silver Pinnacle Finial */}
      <mesh
        geometry={archGeo}
        material={ivoryStoneMat}
        position={[0, 0.44, 0.4]}
        castShadow={cast}
        receiveShadow
      />
      <mesh position={[0, 3.92, 0.42]} material={lancetWindowMat}>
        <circleGeometry args={[0.24, 16]} />
      </mesh>

      {/* Precision Mechanical Silver Double Gates */}
      <group ref={leftGateRef} position={[-0.42, 1.56, 0.42]}>
        <mesh material={silverAccentMat}>
          <boxGeometry args={[0.8, 2.28, 0.1]} />
        </mesh>
        <mesh position={[0.14, 0.1, 0.06]} material={goldTrimMat}>
          <boxGeometry args={[0.08, 1.78, 0.04]} />
        </mesh>
      </group>
      <group ref={rightGateRef} position={[0.42, 1.56, 0.42]}>
        <mesh material={silverAccentMat}>
          <boxGeometry args={[0.8, 2.28, 0.1]} />
        </mesh>
        <mesh position={[-0.14, 0.1, 0.06]} material={goldTrimMat}>
          <boxGeometry args={[0.08, 1.78, 0.04]} />
        </mesh>
      </group>

      {/* Twin Monumental Flanking Silver/Stone Towers with Illuminated Lancet Windows */}
      {([-1.9, 1.9] as const).map((tx, idx) => (
        <group key={idx} position={[tx, 0.4, 0]}>
          <mesh geometry={towerBodyGeo} material={ivoryStoneMat} position={[0, 2.55, 0]} castShadow={cast} />
          <mesh position={[0, 2.1, 0.53]} material={lancetWindowMat}>
            <planeGeometry args={[0.32, 1.05]} />
          </mesh>
          <mesh position={[0, 3.6, 0.5]} material={lancetWindowMat}>
            <planeGeometry args={[0.28, 0.92]} />
          </mesh>
          <mesh position={[0, 5.1, 0]} material={silverAccentMat}>
            <cylinderGeometry args={[0.62, 0.52, 0.38, 8]} />
          </mesh>
          <mesh geometry={spireGeo} material={darkSlateRoofMat} position={[0, 6.18, 0]} castShadow={cast} />
          <mesh position={[0, 7.15, 0]} material={goldTrimMat}>
            <octahedronGeometry args={[0.13, 0]} />
          </mesh>
        </group>
      ))}

      {/* Outer High Spires framing the wider castle silhouette */}
      {([-3.25, 3.25] as const).map((tx, idx) => (
        <group key={idx} position={[tx, 0.25, -0.8]}>
          <mesh
            geometry={towerBodyGeo}
            material={ivoryStoneMat}
            position={[0, 2.05, 0]}
            scale={[0.78, 0.82, 0.78]}
            castShadow={cast}
          />
          <mesh position={[0, 2.45, 0.42]} material={lancetWindowMat}>
            <planeGeometry args={[0.24, 0.85]} />
          </mesh>
          <mesh
            geometry={spireGeo}
            material={darkSlateRoofMat}
            position={[0, 4.78, 0]}
            scale={[0.8, 0.88, 0.8]}
          />
          <mesh position={[0, 5.65, 0]} material={goldTrimMat}>
            <octahedronGeometry args={[0.1, 0]} />
          </mesh>
        </group>
      ))}

      {/* Central Citadel Keep + Glowing Cathedral Rose & Lancet Windows */}
      <group position={[0, 0.44, -0.6]}>
        <mesh position={[0, 2.65, 0]} material={ivoryStoneMat} castShadow={cast}>
          <cylinderGeometry args={[0.98, 1.15, 4.5, 8]} />
        </mesh>
        <mesh position={[0, 3.3, 1.02]} material={lancetWindowMat}>
          <planeGeometry args={[0.42, 1.35]} />
        </mesh>
        <mesh position={[-0.48, 3.15, 0.9]} rotation={[0, -0.35, 0]} material={lancetWindowMat}>
          <planeGeometry args={[0.26, 1.05]} />
        </mesh>
        <mesh position={[0.48, 3.15, 0.9]} rotation={[0, 0.35, 0]} material={lancetWindowMat}>
          <planeGeometry args={[0.26, 1.05]} />
        </mesh>
        <mesh position={[0, 4.92, 0]} material={silverAccentMat}>
          <cylinderGeometry args={[1.1, 0.98, 0.3, 8]} />
        </mesh>
        <mesh position={[0, 5.72, 0]} material={darkSlateRoofMat}>
          <coneGeometry args={[1.05, 1.45, 8]} />
        </mesh>
      </group>

      {/* Monumental Floating Royal Crown with Jewels & Gold Filigree */}
      <group ref={crownRef} position={[0, 5.65, -0.45]}>
        <mesh geometry={crownRingGeo} material={silverAccentMat} />
        <mesh position={[0, 0.14, 0]} material={goldTrimMat}>
          <torusGeometry args={[0.72, 0.042, 8, 24]} />
        </mesh>
        <mesh position={[0, -0.15, 0]} material={goldTrimMat}>
          <torusGeometry args={[0.58, 0.048, 8, 24]} />
        </mesh>
        <mesh position={[0, 0, 0.68]} material={crownJewelMat}>
          <octahedronGeometry args={[0.13, 0]} />
        </mesh>
        {crownSpikes.map((sp, idx) => (
          <mesh
            key={idx}
            geometry={crownSpikeGeo}
            material={idx % 2 === 0 ? goldTrimMat : silverAccentMat}
            position={[sp.x, 0.36, sp.z]}
            rotation={[0, sp.rotY, 0]}
          />
        ))}
      </group>

      {/* Fluttering Royal Silver & Gold Banners */}
      <mesh geometry={bannerGeo} material={bannerLeftMat} position={[-1.52, 2.2, 0.68]} />
      <mesh geometry={bannerGeo} material={bannerRightMat} position={[1.52, 2.2, 0.68]} />

      {/* HDR Vertical Celestial Light Beam */}
      <mesh ref={beamRef} position={[0, 6.6, -0.85]} material={beamMat}>
        <planeGeometry args={[3.2, 13.0, 1, 1]} />
      </mesh>
      <mesh position={[0, 6.6, -0.85]} rotation={[0, Math.PI * 0.25, 0]} material={beamMat}>
        <planeGeometry args={[2.5, 13.0, 1, 1]} />
      </mesh>

      {/* Drifting Cloud Layers & Chasm Mist */}
      {quality !== 'low' && quality !== 'minimal' && (
        <>
          <mesh position={[-1.2, 5.3, -1.35]} material={cloudMatA}>
            <planeGeometry args={[9.2, 3.0]} />
          </mesh>
          <mesh position={[1.4, 6.1, -1.8]} material={cloudMatB}>
            <planeGeometry args={[9.8, 3.2]} />
          </mesh>
          <mesh position={[0, 0.42, 1.6]} material={valleyMistMat}>
            <planeGeometry args={[10.5, 2.4]} />
          </mesh>
        </>
      )}

      {/* Controlled Cool-Silver Citadel Lighting */}
      <pointLight
        ref={citadelLightRef}
        position={[0, 2.3, 1.6]}
        color="#E6ECF9"
        intensity={4.2}
        distance={9.5}
        decay={1.8}
      />
      <pointLight
        ref={crownLightRef}
        position={[0, 5.8, 1.0]}
        color="#F8FAFC"
        intensity={3.4}
        distance={8.2}
        decay={2}
      />
    </group>
  );
};
