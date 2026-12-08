import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { type CorruptionReconstructionSpec } from '../../../data/corruptedReconstructionRegistry';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import {
  loadPixelExtrudedGeometry,
  type ExtrudedPixelResult,
} from '../../../engine/minecraft/PixelArtExtruder';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import {
  CORRUPTION_STAGE_FRAG,
  CORRUPTION_STAGE_VERT,
} from './corruptionShaders';

export interface CorruptionRuntimeChoreography {
  burst: number;
  darkenVeil: number;
  warp: number;
  heartbeat: number;
  orbitSpeed: number;
  spinBoost: number;
}

interface CorruptionStage3DProps {
  corruptions: CorruptionReconstructionSpec[];
  activeIndex: number;
  isVisible: boolean;
  inspectMode: boolean;
  zoomDistance: number;
  resetCounter: number;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<CorruptionRuntimeChoreography>;
}

const SHARD_COUNT = 26;
const _shardDummy = new THREE.Object3D();

const ShaderBackdrop: React.FC<{
  activeCorruption: CorruptionReconstructionSpec;
  activeIndex: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<CorruptionRuntimeChoreography>;
  reducedMotion: boolean;
}> = ({ activeCorruption, activeIndex, pointerRef, runtimeRef, reducedMotion }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color(activeCorruption.accentHex) },
      uSecondary: { value: new THREE.Color(activeCorruption.secondaryHex) },
      uBurst: { value: 0 },
      uDarkenVeil: { value: 0 },
      uWarp: { value: 0 },
      uHeartbeat: { value: 0 },
      uModeIndex: { value: activeIndex },
      uMotion: { value: reducedMotion ? 0 : 1 },
    }),
    [],
  );

  const targetAccent = useMemo(() => new THREE.Color(), []);
  const targetSecondary = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const rt = runtimeRef.current;
    const dt = Math.min(delta, 0.05);

    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uMotion.value = reducedMotion ? 0 : 1;

    mat.uniforms.uPointer.value.x = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.x,
      pointerRef.current.x,
      dt * 6,
    );
    mat.uniforms.uPointer.value.y = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.y,
      pointerRef.current.y,
      dt * 6,
    );

    targetAccent.set(activeCorruption.accentHex);
    targetSecondary.set(activeCorruption.secondaryHex);
    mat.uniforms.uAccent.value.lerp(targetAccent, dt * 6);
    mat.uniforms.uSecondary.value.lerp(targetSecondary, dt * 6);

    mat.uniforms.uBurst.value = rt.burst;
    mat.uniforms.uDarkenVeil.value = rt.darkenVeil;
    mat.uniforms.uWarp.value = rt.warp;
    mat.uniforms.uHeartbeat.value = rt.heartbeat;
    mat.uniforms.uModeIndex.value = THREE.MathUtils.lerp(
      mat.uniforms.uModeIndex.value,
      activeIndex,
      dt * 5,
    );
  });

  return (
    <mesh frustumCulled={false} renderOrder={-10}>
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
 * Flanking fractured Minecraft obsidian pillars with glowing recessed crying-obsidian veins.
 */
const FracturedObsidianPillars: React.FC<{
  accentHex: string;
  reducedMotion: boolean;
}> = ({ accentHex, reducedMotion }) => {
  const obsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [1, 3],
        roughness: 0.48,
        metalness: 0.52,
      }),
    [],
  );

  const cryingObsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:crying_obsidian', {
        repeat: [1, 2],
        roughness: 0.34,
        metalness: 0.6,
        emissiveHex: accentHex,
        emissiveIntensity: 0.24,
      }),
    [accentHex],
  );

  const pillarsRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!pillarsRef.current || reducedMotion) return;
    pillarsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.65) * 0.03;
  });

  return (
    <group ref={pillarsRef} position={[0, -0.15, -1.75]}>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[side * 2.25, 0, 0]}
          rotation={[0, side * -0.22, side * -0.07]}
        >
          <mesh material={obsidianMat} castShadow receiveShadow>
            <boxGeometry args={[0.42, 2.35, 0.42]} />
          </mesh>
          <mesh
            material={cryingObsidianMat}
            position={[side * -0.14, 0.42, 0.14]}
            rotation={[0, 0, side * 0.14]}
          >
            <boxGeometry args={[0.24, 0.85, 0.22]} />
          </mesh>
          <mesh position={[side * -0.05, 0.1, 0.225]}>
            <boxGeometry args={[0.04, 1.85, 0.02]} />
            <meshBasicMaterial color={accentHex} transparent opacity={0.68} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/**
 * Surrounding Minecraft-style pixel motes orbiting well outside the artifact silhouette
 * so atmospheric depth enhances the scene without enclosing or obscuring the artifact.
 */
const CorruptionSurroundingMotes: React.FC<{
  accentHex: string;
  secondaryHex: string;
  runtimeRef: React.MutableRefObject<CorruptionRuntimeChoreography>;
  reducedMotion: boolean;
}> = ({ accentHex, secondaryHex, runtimeRef, reducedMotion }) => {
  const moteRef = useRef<THREE.InstancedMesh>(null);
  const accentMoteRef = useRef<THREE.InstancedMesh>(null);

  const halfCount = Math.floor(SHARD_COUNT / 2);
  const seeds = useMemo(() => {
    return Array.from({ length: SHARD_COUNT }).map((_, i) => ({
      angle: (i / SHARD_COUNT) * Math.PI * 2 + (i % 3) * 0.21,
      radius: 1.52 + (i % 5) * 0.24,
      y: ((i % 7) - 3) * 0.24,
      scale: 0.024 + (i % 4) * 0.007,
      speed: 0.26 + (i % 4) * 0.11,
    }));
  }, []);

  const syncMatrices = (t: number, rt: CorruptionRuntimeChoreography) => {
    const primaryMesh = moteRef.current;
    const secondaryMesh = accentMoteRef.current;
    if (!primaryMesh || !secondaryMesh) return;

    for (let i = 0; i < SHARD_COUNT; i++) {
      const s = seeds[i];
      const ang = s.angle + t * s.speed * (i % 2 === 0 ? 1 : -1) * (1 + rt.orbitSpeed * 0.25);
      const rad = s.radius + rt.burst * 0.28 + rt.heartbeat * 0.08;
      const y = s.y + Math.sin(t * 1.2 + i) * 0.09;
      // Keep particles surrounding side/back depth plane without blocking front view
      const z = -0.35 + Math.sin(ang) * rad * 0.65;
      _shardDummy.position.set(Math.cos(ang) * rad, y, z);
      _shardDummy.rotation.set(t * 0.4 + i, ang, t * 0.3);
      _shardDummy.scale.setScalar(s.scale);
      _shardDummy.updateMatrix();
      if (i < halfCount) {
        primaryMesh.setMatrixAt(i, _shardDummy.matrix);
      } else {
        secondaryMesh.setMatrixAt(i - halfCount, _shardDummy.matrix);
      }
    }
    primaryMesh.instanceMatrix.needsUpdate = true;
    secondaryMesh.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    syncMatrices(0, runtimeRef.current);
  }, [seeds, runtimeRef]);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    syncMatrices(t, runtimeRef.current);
  });

  return (
    <group>
      <instancedMesh
        ref={moteRef}
        args={[undefined, undefined, halfCount]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={accentHex}
          emissive={accentHex}
          emissiveIntensity={0.85}
          roughness={0.3}
          metalness={0.4}
        />
      </instancedMesh>
      <instancedMesh
        ref={accentMoteRef}
        args={[undefined, undefined, SHARD_COUNT - halfCount]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={secondaryHex}
          emissive={secondaryHex}
          emissiveIntensity={0.45}
          roughness={0.4}
          metalness={0.4}
        />
      </instancedMesh>
    </group>
  );
};

const ExtrudedCorruptionArtifact: React.FC<{
  corruption: CorruptionReconstructionSpec;
  inspectMode: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<CorruptionRuntimeChoreography>;
}> = ({ corruption, inspectMode, reducedMotion, pointerRef, runtimeRef }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [extruded, setExtruded] = useState<ExtrudedPixelResult | null>(null);

  useEffect(() => {
    let alive = true;
    void loadPixelExtrudedGeometry(corruption.iconPath, 1.54)
      .then((res) => {
        if (alive) setExtruded(res);
      })
      .catch(() => {
        if (alive) setExtruded(null);
      });
    return () => {
      alive = false;
    };
  }, [corruption.iconPath]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const rt = runtimeRef.current;

    // Choreographed idle motion per corruption mode
    let targetY = Math.sin(t * 1.6) * 0.045;
    let targetRotZ = 0;
    if (corruption.id === 'velocity') {
      targetRotZ = -0.06 + Math.sin(t * 2.5) * 0.025;
    } else if (corruption.id === 'ocean') {
      targetY = Math.sin(t * 1.1) * 0.065;
    } else if (corruption.id === 'fire') {
      targetY = 0.03 + Math.abs(Math.sin(t * 2.2)) * 0.04;
    }

    const pulseScale = 1 + rt.burst * 0.09 + rt.heartbeat * 0.07;

    if (!reducedMotion) {
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 6);
      grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, pulseScale, dt * 8));

      if (!inspectMode) {
        const hoverY = pointerRef.current.x * 0.36;
        const hoverX = -pointerRef.current.y * 0.16;
        const autoYaw = Math.sin(t * 0.65) * 0.24 + rt.spinBoost;
        grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, hoverY + autoYaw, dt * 5.5);
        grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, hoverX, dt * 5.5);
        grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, targetRotZ, dt * 5);
      }
    }
  });

  if (!extruded) return null;

  return (
    <group ref={groupRef} position={[0, 0.1, 0]}>
      <mesh geometry={extruded.geometry} castShadow receiveShadow>
        <meshStandardMaterial
          map={extruded.texture}
          emissiveMap={extruded.emissiveTexture}
          emissive="#ffffff"
          emissiveIntensity={0.38}
          color="#ffffff"
          vertexColors
          alphaTest={0.5}
          transparent={false}
          roughness={0.34}
          metalness={0.22}
        />
      </mesh>
    </group>
  );
};

const AdaptiveCorruptionBloom: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);

  useEffect(() => {
    if (!enabled) {
      composerRef.current?.dispose();
      composerRef.current = null;
      return;
    }
    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      0.32,
      0.45,
      0.82,
    );
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composerRef.current = composer;

    return () => {
      composer.dispose();
      composerRef.current = null;
    };
  }, [enabled, gl, scene, camera]);

  useEffect(() => {
    composerRef.current?.setSize(Math.max(1, size.width), Math.max(1, size.height));
  }, [size.width, size.height]);

  useFrame(() => {
    if (enabled && composerRef.current) {
      composerRef.current.render();
    }
  }, 1);

  return null;
};

const StageRigAndPlinth: React.FC<{
  corruptions: CorruptionReconstructionSpec[];
  activeIndex: number;
  inspectMode: boolean;
  zoomDistance: number;
  resetCounter: number;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  runtimeRef: React.MutableRefObject<CorruptionRuntimeChoreography>;
}> = ({
  corruptions,
  activeIndex,
  inspectMode,
  zoomDistance,
  resetCounter,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  pointerRef,
  runtimeRef,
}) => {
  const active = corruptions[activeIndex] ?? corruptions[0];
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const targetColor = useMemo(() => new THREE.Color(), []);

  const obsidianPlinthMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [2, 1],
        roughness: 0.42,
        metalness: 0.6,
      }),
    [],
  );

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.04, 0);
      controlsRef.current.update();
    }
    if (!inspectMode) {
      camera.position.set(0, 0.16, zoomDistance);
      camera.lookAt(0, 0.04, 0);
    }
  }, [resetCounter, inspectMode, zoomDistance, camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rimLightRef.current) {
      targetColor.set(active.accentHex);
      rimLightRef.current.color.lerp(targetColor, dt * 6);
    }

    if (!inspectMode) {
      camera.position.x = THREE.MathUtils.lerp(
        camera.position.x,
        pointerRef.current.x * 0.15,
        dt * 5,
      );
      camera.position.y = THREE.MathUtils.lerp(
        camera.position.y,
        0.16 + pointerRef.current.y * 0.08,
        dt * 5,
      );
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, zoomDistance, dt * 6);
      camera.lookAt(0, 0.04, 0);
    } else if (controlsRef.current) {
      controlsRef.current.update();
    }
  });

  return (
    <>
      <fog attach="fog" args={['#050508', 4.4, 11.5]} />
      <StudioEnvironment />

      <ShaderBackdrop
        activeCorruption={active}
        activeIndex={activeIndex}
        pointerRef={pointerRef}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
      />

      <hemisphereLight args={['#C4B5FD', '#08070D', 0.55]} />
      <directionalLight
        position={[2.4, 4.2, 3.6]}
        intensity={2.1}
        color="#f5f3fa"
        castShadow={!isMobile && !isSoftwareGl}
      />
      <pointLight
        ref={rimLightRef}
        position={[-1.9, 1.4, -1.6]}
        intensity={4.5}
        distance={9}
        color={active.accentHex}
      />

      <FracturedObsidianPillars
        accentHex={active.accentHex}
        reducedMotion={reducedMotion}
      />

      <CorruptionSurroundingMotes
        accentHex={active.accentHex}
        secondaryHex={active.secondaryHex}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
      />

      <ExtrudedCorruptionArtifact
        corruption={active}
        inspectMode={inspectMode}
        reducedMotion={reducedMotion}
        pointerRef={pointerRef}
        runtimeRef={runtimeRef}
      />

      {/* Segmented Obsidian Pedestal Base */}
      <group position={[0, -1.04, 0]}>
        <mesh material={obsidianPlinthMat} receiveShadow>
          <cylinderGeometry args={[1.1, 1.24, 0.16, 8]} />
        </mesh>
        <mesh position={[0, 0.086, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, 0.94, 8]} />
          <meshStandardMaterial
            color={active.accentHex}
            emissive={active.accentHex}
            emissiveIntensity={0.85}
            roughness={0.25}
            metalness={0.85}
          />
        </mesh>
      </group>

      {inspectMode && (
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping={!isSoftwareGl}
          dampingFactor={0.07}
          minDistance={1.95}
          maxDistance={4.6}
          autoRotate={!reducedMotion && !isSoftwareGl}
          autoRotateSpeed={0.95}
        />
      )}

      <AdaptiveCorruptionBloom enabled={!isMobile && !isSoftwareGl && !reducedMotion} />
    </>
  );
};

class CorruptionCanvasErrorBoundary extends React.Component<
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

export const CorruptionStage3D: React.FC<CorruptionStage3DProps> = (props) => {
  const active = props.corruptions[props.activeIndex] ?? props.corruptions[0];

  const fallbackView = (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#06050B] p-6">
      <img
        src={active.iconPath}
        alt={active.name}
        width={24}
        height={24}
        className="pixel-art w-24 h-24 select-none"
        style={{ filter: `drop-shadow(0 0 22px ${active.accentHex})` }}
      />
      <p className="mt-3 font-display text-2xl font-bold text-[#F0EDF5]">
        {active.name}
      </p>
    </div>
  );

  return (
    <CorruptionCanvasErrorBoundary fallback={fallbackView}>
      <Canvas
        shadows={!props.isMobile && !props.isSoftwareGl}
        dpr={props.isSoftwareGl ? 1 : props.isMobile ? [1, 1.35] : [1, 2]}
        frameloop={props.isVisible ? 'always' : 'demand'}
        camera={{
          fov: props.isMobile ? 42 : 34,
          near: 0.1,
          far: 40,
          position: [0, 0.16, props.zoomDistance],
        }}
        gl={{
          antialias: !props.isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        className="block h-full w-full"
      >
        <StageRigAndPlinth {...props} />
      </Canvas>
    </CorruptionCanvasErrorBoundary>
  );
};
