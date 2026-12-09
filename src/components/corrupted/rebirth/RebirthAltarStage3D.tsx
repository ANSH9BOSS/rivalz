import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { REBIRTH_ASSET } from '../../../data/corruptionRegistry';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import {
  loadPixelExtrudedGeometry,
  type ExtrudedPixelResult,
} from '../../../engine/minecraft/PixelArtExtruder';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import { attachWebGLContextSafety } from '../../../engine/rendering/webglContextSafety';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';

interface RebirthAltarStage3DProps {
  isVisible: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  craftPulse: boolean;
  rebirthPulse: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

const GOLD_MOTE_COUNT = 28;
const _moteDummy = new THREE.Object3D();

const GoldenAltarRig: React.FC<{
  extrudedRebirth: ExtrudedPixelResult | null;
  reducedMotion: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  craftPulse: boolean;
  rebirthPulse: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}> = ({
  extrudedRebirth,
  reducedMotion,
  isMobile,
  isSoftwareGl,
  craftPulse,
  rebirthPulse,
  morphRef,
}) => {
  const { camera } = useThree();
  const artifactGroupRef = useRef<THREE.Group>(null);
  const altarGroupRef = useRef<THREE.Group>(null);
  const ringGoldRef = useRef<THREE.Mesh>(null);
  const ringPurpleRef = useRef<THREE.Mesh>(null);
  const motesRef = useRef<THREE.InstancedMesh>(null);
  const goldLightRef = useRef<THREE.PointLight>(null);

  const obsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [2, 1],
        roughness: 0.42,
        metalness: 0.56,
      }),
    [],
  );

  const deepslateMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:reinforced_deepslate', {
        repeat: [2, 1],
        roughness: 0.36,
        metalness: 0.65,
      }),
    [],
  );

  const moteSeeds = useMemo(
    () =>
      Array.from({ length: GOLD_MOTE_COUNT }).map((_, i) => ({
        angle: (i / GOLD_MOTE_COUNT) * Math.PI * 2,
        radius: 0.72 + (i % 5) * 0.24,
        speed: 0.35 + (i % 4) * 0.14,
        phase: i * 0.43,
        size: 0.02 + (i % 3) * 0.008,
      })),
    [],
  );

  useEffect(() => {
    camera.position.set(isMobile ? 0 : 0.72, 0.92, isMobile ? 4.4 : 4.05);
    camera.lookAt(isMobile ? 0 : 0.35, 0.06, 0);
  }, [camera, isMobile]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const enter = morphRef?.current.enter ?? 1;

    if (altarGroupRef.current) {
      const targetY = -0.82 - (1 - enter) * 1.1;
      altarGroupRef.current.position.y = THREE.MathUtils.lerp(
        altarGroupRef.current.position.y,
        targetY,
        dt * 7,
      );
      altarGroupRef.current.position.x = isMobile ? 0 : -0.42;
    }

    if (artifactGroupRef.current) {
      const boost = craftPulse || rebirthPulse ? 0.18 : 0;
      const baseX = isMobile ? 0 : -0.42;
      const bobY = reducedMotion ? 0 : Math.sin(t * 1.35) * 0.065;
      const targetY = 0.32 + bobY + boost - (1 - enter) * 0.95;
      artifactGroupRef.current.position.x = THREE.MathUtils.lerp(
        artifactGroupRef.current.position.x,
        baseX,
        dt * 7,
      );
      artifactGroupRef.current.position.y = THREE.MathUtils.lerp(
        artifactGroupRef.current.position.y,
        targetY,
        dt * 7,
      );
      if (!reducedMotion) {
        artifactGroupRef.current.rotation.y +=
          dt * (craftPulse || rebirthPulse ? 1.8 : 0.45);
      }
      const targetScale = (0.88 + boost * 0.48) * (0.4 + 0.6 * enter);
      artifactGroupRef.current.scale.setScalar(
        THREE.MathUtils.lerp(artifactGroupRef.current.scale.x, targetScale, dt * 7),
      );
    }

    if (ringGoldRef.current && !reducedMotion) {
      ringGoldRef.current.rotation.z += dt * 0.45;
      ringGoldRef.current.rotation.x = 0.68 + Math.sin(t * 0.8) * 0.08;
    }
    if (ringPurpleRef.current && !reducedMotion) {
      ringPurpleRef.current.rotation.z -= dt * 0.32;
      ringPurpleRef.current.rotation.y += dt * 0.22;
    }

    if (goldLightRef.current) {
      const targetInt = (4.2 + (craftPulse || rebirthPulse ? 3.5 : 0)) * (0.3 + 0.7 * enter);
      goldLightRef.current.intensity = THREE.MathUtils.lerp(
        goldLightRef.current.intensity,
        targetInt,
        dt * 7,
      );
    }

    const motes = motesRef.current;
    if (motes) {
      const xOff = isMobile ? 0 : -0.42;
      for (let i = 0; i < GOLD_MOTE_COUNT; i++) {
        const s = moteSeeds[i];
        const a = s.angle + (reducedMotion ? 0 : t * s.speed);
        const rise = reducedMotion
          ? 0.1
          : ((t * 0.32 + s.phase) % 1.9) - 0.65;
        _moteDummy.position.set(
          xOff + Math.cos(a) * s.radius,
          rise - (1 - enter) * 0.7,
          Math.sin(a) * s.radius,
        );
        _moteDummy.rotation.set(a, t * 0.4, 0);
        _moteDummy.scale.setScalar(s.size * enter);
        _moteDummy.updateMatrix();
        motes.setMatrixAt(i, _moteDummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={['#050507']} />
      <fog attach="fog" args={['#050507', 4.6, 13]} />
      <StudioEnvironment />

      <hemisphereLight args={['#FDE68A', '#0A0810', 0.48]} />
      <directionalLight
        position={[2.8, 4.8, 3.6]}
        intensity={1.95}
        color="#FFFBEB"
        castShadow={!isMobile && !isSoftwareGl}
      />
      <pointLight
        ref={goldLightRef}
        position={[isMobile ? 0 : -0.42, 0.55, 0.9]}
        intensity={4.2}
        distance={9}
        color="#EAB308"
      />
      <pointLight
        position={[-2.6, 1.4, -2.0]}
        intensity={2.6}
        distance={9}
        color="#873CFF"
      />

      {/* Reflective Dark Obsidian Chamber Floor */}
      <mesh position={[0, -0.94, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial color="#060509" roughness={0.24} metalness={0.86} />
      </mesh>

      {/* Sculpted Golden-Obsidian Rebirth Crafting Altar */}
      <group ref={altarGroupRef} position={[isMobile ? 0 : -0.42, -0.82, 0]}>
        <mesh material={obsidianMat} receiveShadow>
          <cylinderGeometry args={[1.38, 1.56, 0.16, 8]} />
        </mesh>
        <mesh material={deepslateMat} position={[0, 0.12, 0]} receiveShadow>
          <cylinderGeometry args={[0.98, 1.12, 0.11, 8]} />
        </mesh>
        <mesh position={[0, 0.185, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, 0.96, 8]} />
          <meshStandardMaterial
            color="#EAB308"
            emissive="#EAB308"
            emissiveIntensity={0.85}
            roughness={0.24}
            metalness={0.88}
          />
        </mesh>
        <mesh position={[0, 0.182, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.86, 32]} />
          <meshBasicMaterial color="#EAB308" transparent opacity={0.14} />
        </mesh>
      </group>

      {/* Suspended 32x32 Extruded Rebirth Artifact + Gyro Rings */}
      <group ref={artifactGroupRef} position={[isMobile ? 0 : -0.42, 0.32, 0]}>
        {extrudedRebirth && (
          <mesh geometry={extrudedRebirth.geometry} castShadow={!isMobile && !isSoftwareGl}>
            <meshStandardMaterial
              map={extrudedRebirth.texture}
              emissiveMap={extrudedRebirth.emissiveTexture}
              emissive="#FDE047"
              emissiveIntensity={0.42}
              vertexColors
              alphaTest={0.5}
              transparent={false}
              roughness={0.28}
              metalness={0.35}
            />
          </mesh>
        )}

        <mesh ref={ringGoldRef} rotation={[0.68, 0.15, 0]}>
          <torusGeometry args={[0.78, 0.014, 10, 52]} />
          <meshStandardMaterial
            color="#EAB308"
            emissive="#EAB308"
            emissiveIntensity={0.85}
            roughness={0.22}
            metalness={0.9}
          />
        </mesh>

        <mesh ref={ringPurpleRef} rotation={[-0.55, 0.4, 0.25]}>
          <torusGeometry args={[0.92, 0.01, 8, 48]} />
          <meshStandardMaterial
            color="#9D4EDD"
            emissive="#9D4EDD"
            emissiveIntensity={0.48}
            roughness={0.3}
            metalness={0.82}
          />
        </mesh>
      </group>

      {/* Ambient Golden Rebirth Motes */}
      <instancedMesh
        ref={motesRef}
        args={[undefined, undefined, GOLD_MOTE_COUNT]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#FACC15" />
      </instancedMesh>
    </>
  );
};

export const RebirthAltarStage3D: React.FC<RebirthAltarStage3DProps> = ({
  isVisible,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  craftPulse,
  rebirthPulse,
  morphRef,
}) => {
  const [extrudedRebirth, setExtrudedRebirth] =
    useState<ExtrudedPixelResult | null>(null);

  useEffect(() => {
    let alive = true;
    loadPixelExtrudedGeometry(REBIRTH_ASSET.iconPath, 1.12)
      .then((res) => {
        if (alive) setExtrudedRebirth(res);
      })
      .catch(() => {
        // Fallback handled visually by altar pedestal & 2D Rebirth sprite inside crafting panel
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Canvas
      shadows={!isMobile && !isSoftwareGl}
      dpr={isSoftwareGl ? 1 : isMobile ? [1, 1.35] : [1, 2]}
      frameloop={isVisible ? 'always' : 'never'}
      camera={{
        fov: isMobile ? 45 : 37,
        near: 0.1,
        far: 40,
        position: [isMobile ? 0 : 0.72, 0.92, isMobile ? 4.4 : 4.05],
      }}
      gl={{
        alpha: false,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      onCreated={({ gl }) => {
        attachWebGLContextSafety(gl.domElement);
      }}
      className="block h-full w-full"
    >
      <GoldenAltarRig
        extrudedRebirth={extrudedRebirth}
        reducedMotion={reducedMotion}
        isMobile={isMobile}
        isSoftwareGl={isSoftwareGl}
        craftPulse={craftPulse}
        rebirthPulse={rebirthPulse}
        morphRef={morphRef}
      />
    </Canvas>
  );
};
