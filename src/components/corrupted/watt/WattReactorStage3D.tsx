import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { WATT_STATES, type WattLevel } from '../../../data/corruptionRegistry';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import { StudioEnvironment } from '../../../engine/rendering/StudioEnvironment';
import { attachWebGLContextSafety } from '../../../engine/rendering/webglContextSafety';
import {
  getWattArchitectureProfile,
  REACTOR_SHOCKWAVE_FRAG,
  REACTOR_SHOCKWAVE_VERT,
  updateLightningArcPositions,
  type WattReactorRuntime,
} from './WattReactorVfxEngine';
import type { ChamberMorphSignal } from '../corruptedTimelineConfig';

interface WattReactorStage3DProps {
  wattLevel: WattLevel;
  isVisible: boolean;
  inspectMode: boolean;
  autoCamera: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  runtimeRef: React.MutableRefObject<WattReactorRuntime>;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}

const PLATE_COUNT = 6;
const CONDUIT_COUNT = 6;
const PARTICLE_COUNT = 38;
const CRYSTAL_COUNT = 12;

const _dummy = new THREE.Object3D();
const _targetPrimary = new THREE.Color();
const _targetSecondary = new THREE.Color();

const ReactorCoreSymbol: React.FC<{
  wattLevel: WattLevel;
  primaryHex: string;
  secondaryHex: string;
  coreScale: number;
  emissiveIntensity: number;
  runtimeRef: React.MutableRefObject<WattReactorRuntime>;
  reducedMotion: boolean;
}> = ({
  wattLevel,
  primaryHex,
  secondaryHex,
  coreScale,
  emissiveIntensity,
  runtimeRef,
  reducedMotion,
}) => {
  const housingRef = useRef<THREE.Group>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const emblemMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const wattTexture = useMemo(() => {
    return minecraftAssetEngine.getThreeTexture(`rivalz:watt/${wattLevel}`, 1, 1);
  }, [wattLevel]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const rt = runtimeRef.current;

    if (housingRef.current) {
      const targetS =
        coreScale *
        (1 + rt.symbolSurge * 0.18 + rt.coreFlash * 0.14 - rt.inwardPull * 0.12);
      housingRef.current.scale.setScalar(
        THREE.MathUtils.lerp(housingRef.current.scale.x, targetS, dt * 8),
      );

      if (!reducedMotion) {
        const shakeX = rt.chaosTremor > 0.01 ? Math.sin(t * 58) * rt.chaosTremor * 0.04 : 0;
        const shakeZ = rt.chaosTremor > 0.01 ? Math.cos(t * 52) * rt.chaosTremor * 0.04 : 0;
        housingRef.current.position.set(
          shakeX,
          0.18 + Math.sin(t * 1.8) * 0.045,
          shakeZ,
        );
      }
    }

    if (ringARef.current && !reducedMotion) {
      ringARef.current.rotation.z += dt * (0.55 + rt.pulseBoost * 1.8);
      ringARef.current.rotation.y += dt * 0.42;
    }
    if (ringBRef.current && !reducedMotion) {
      ringBRef.current.rotation.x -= dt * (0.48 + rt.pulseBoost * 1.4);
      ringBRef.current.rotation.z -= dt * 0.32;
    }

    if (emblemMatRef.current) {
      const flicker =
        rt.drainFlicker > 0.01 && !reducedMotion
          ? 0.5 + 0.5 * Math.sin(t * 48)
          : 1;
      emblemMatRef.current.opacity = flicker;
    }
  });

  return (
    <group ref={housingRef} position={[0, 0.18, 0]}>
      {/* Central Translucent Amethyst Containment Core Crystal */}
      <mesh>
        <octahedronGeometry args={[0.38, 0]} />
        <meshStandardMaterial
          color={primaryHex}
          emissive={primaryHex}
          emissiveIntensity={emissiveIntensity * 0.65}
          roughness={0.18}
          metalness={0.45}
          transparent
          opacity={0.38}
        />
      </mesh>

      {/* Suspended Crisp Original 16x16 Watt State Texture */}
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[0.56, 0.56]} />
        <meshBasicMaterial
          ref={emblemMatRef}
          map={wattTexture}
          transparent
          alphaTest={0.1}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Dual Orthogonal Gyroscope Containment Rings */}
      <mesh ref={ringARef} rotation={[0.4, 0.25, 0]}>
        <torusGeometry args={[0.56, 0.018, 10, 48]} />
        <meshStandardMaterial
          color={primaryHex}
          emissive={primaryHex}
          emissiveIntensity={0.85}
          roughness={0.22}
          metalness={0.85}
        />
      </mesh>

      <mesh ref={ringBRef} rotation={[-0.65, -0.4, 0.2]}>
        <torusGeometry args={[0.68, 0.014, 10, 48]} />
        <meshStandardMaterial
          color={secondaryHex}
          emissive={secondaryHex}
          emissiveIntensity={0.55}
          roughness={0.26}
          metalness={0.88}
        />
      </mesh>
    </group>
  );
};

/**
 * Segmented multi-ring Obsidian & Reinforced Deepslate mechanical containment plates,
 * pistons, crying-obsidian channels, and upper ribs that physically morph across -3..+5.
 */
const SegmentedObsidianReactor: React.FC<{
  wattLevel: WattLevel;
  runtimeRef: React.MutableRefObject<WattReactorRuntime>;
  reducedMotion: boolean;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}> = ({ wattLevel, runtimeRef, reducedMotion, morphRef }) => {
  const reactorRootRef = useRef<THREE.Group>(null);
  const profile = useMemo(() => getWattArchitectureProfile(wattLevel), [wattLevel]);

  const obsidianMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:obsidian', {
        repeat: [1, 2],
        roughness: 0.44,
        metalness: 0.58,
      }),
    [],
  );

  const blackstoneMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:blackstone', {
        repeat: [1, 1],
        roughness: 0.52,
        metalness: 0.45,
      }),
    [],
  );

  const deepslateFrameMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:reinforced_deepslate', {
        repeat: [1, 1],
        roughness: 0.36,
        metalness: 0.68,
      }),
    [],
  );

  const cryingChannelMat = useMemo(
    () =>
      minecraftAssetEngine.getBlockMaterial('minecraft:crying_obsidian', {
        repeat: [1, 2],
        roughness: 0.32,
        metalness: 0.6,
        emissiveHex: profile.primaryHex,
        emissiveIntensity: 0.35,
      }),
    [profile.primaryHex],
  );

  const plateGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const upperRibRefs = useRef<Array<THREE.Group | null>>([]);
  const pulseSphereRefs = useRef<Array<THREE.Mesh | null>>([]);
  const crystalInstRef = useRef<THREE.InstancedMesh>(null);
  const particleInstRef = useRef<THREE.InstancedMesh>(null);
  const shockwaveShaderRef = useRef<THREE.ShaderMaterial>(null);
  const arcLineRefs = useRef<Array<THREE.Line | null>>([]);

  // Pre-build 3 procedural lightning arc Line objects once (clean disposal on unmount)
  const arcLines = useMemo(() => {
    return Array.from({ length: 3 }).map((_, idx) => {
      const segs = 9;
      const buf = new Float32Array((segs + 1) * 3);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(buf, 3));
      const mat = new THREE.LineBasicMaterial({
        color: idx === 0 ? '#A855F7' : profile.primaryHex,
        transparent: true,
        opacity: 0.85,
      });
      return new THREE.Line(geom, mat);
    });
  }, []);

  useEffect(() => {
    return () => {
      arcLines.forEach((line) => {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      });
    };
  }, [arcLines]);

  const shockUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uShockwave: { value: 0 },
      uSymbolSurge: { value: 0 },
      uPrimary: { value: new THREE.Color(profile.primaryHex) },
      uSecondary: { value: new THREE.Color(profile.secondaryHex) },
    }),
    [],
  );

  const particleSeeds = useMemo(() => {
    return Array.from({ length: PARTICLE_COUNT }).map((_, i) => ({
      ang: (i / PARTICLE_COUNT) * Math.PI * 2 + (i % 5) * 0.2,
      rad: 0.55 + (i % 7) * 0.14,
      yOff: -0.75 + ((i * 23) % 100) / 100 * 1.9,
      speed: 0.55 + (i % 6) * 0.2,
      size: 0.018 + (i % 4) * 0.006,
    }));
  }, []);

  const currentExpandRef = useRef(profile.plateRadialExpand);
  const currentTiltRef = useRef(profile.plateTiltRad);
  const currentRibRef = useRef(profile.upperRibsDeploy);
  const currentCryRadiusRef = useRef(profile.crystalOrbitRadius);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const rt = runtimeRef.current;
    const enter = morphRef?.current.enter ?? 1;
    const exit = morphRef?.current.exit ?? 0;

    if (reactorRootRef.current) {
      const targetRootY = -(1 - enter) * 1.15 - exit * 0.95;
      const targetRootScale = 0.72 + 0.28 * enter * (1 - exit * 0.35);
      reactorRootRef.current.position.y = THREE.MathUtils.lerp(
        reactorRootRef.current.position.y,
        targetRootY,
        dt * 7,
      );
      reactorRootRef.current.scale.setScalar(
        THREE.MathUtils.lerp(reactorRootRef.current.scale.x, targetRootScale, dt * 7),
      );
    }

    const targetExpand =
      profile.plateRadialExpand +
      rt.retractBurst * 0.24 -
      rt.inwardPull * 0.12 +
      (1 - enter) * 1.1 +
      exit * 1.35;
    const targetTilt = profile.plateTiltRad - rt.retractBurst * 0.28 + exit * 0.32;

    currentExpandRef.current = THREE.MathUtils.lerp(
      currentExpandRef.current,
      targetExpand,
      dt * 6.5,
    );
    currentTiltRef.current = THREE.MathUtils.lerp(
      currentTiltRef.current,
      targetTilt,
      dt * 6.5,
    );
    currentRibRef.current = THREE.MathUtils.lerp(
      currentRibRef.current,
      profile.upperRibsDeploy,
      dt * 5.5,
    );
    currentCryRadiusRef.current = THREE.MathUtils.lerp(
      currentCryRadiusRef.current,
      profile.crystalOrbitRadius + rt.retractBurst * 0.2,
      dt * 5.5,
    );

    // Animate 6 outer segmented containment plates & upper advanced lattice ribs
    for (let i = 0; i < PLATE_COUNT; i++) {
      const ang = (i / PLATE_COUNT) * Math.PI * 2;
      const radius = 1.05 + currentExpandRef.current;
      const grp = plateGroupRefs.current[i];

      const chaosPitch =
        !reducedMotion && profile.plateChaosJitter > 0.01
          ? Math.sin(t * 4.5 + i * 2.1) * 0.09 * profile.plateChaosJitter
          : 0;
      const chaosRoll =
        !reducedMotion && profile.plateChaosJitter > 0.01
          ? Math.cos(t * 3.8 + i * 1.7) * 0.08 * profile.plateChaosJitter
          : 0;

      if (grp) {
        grp.position.set(
          Math.cos(ang) * radius,
          -0.06 + (i % 2 === 0 ? 0.03 : -0.02),
          Math.sin(ang) * radius,
        );
        grp.rotation.set(0, -ang + Math.PI * 0.5, chaosRoll);
        grp.rotateX(currentTiltRef.current + chaosPitch);
      }

      // Upper awakened lattice ribs (emerge physically at +2 to +5)
      const rib = upperRibRefs.current[i];
      if (rib) {
        const ribScale = Math.max(0.001, currentRibRef.current);
        rib.visible = currentRibRef.current > 0.03;
        rib.scale.setScalar(ribScale);
        const ribR = 0.88 + currentRibRef.current * 0.34;
        rib.position.set(
          Math.cos(ang + 0.25) * ribR,
          0.74 + currentRibRef.current * 0.22,
          Math.sin(ang + 0.25) * ribR,
        );
        rib.rotation.set(0.35 * currentRibRef.current, -(ang + 0.25) + Math.PI * 0.5, 0);
      }

      // Traveling emissive energy conduit pulses along bottom channels
      const pSphere = pulseSphereRefs.current[i];
      if (pSphere) {
        const active = i < profile.conduitActiveCount;
        pSphere.visible = active;
        if (active) {
          const flow = ((t * profile.conduitSpeed * (1 + rt.pulseBoost) * 0.5 + i * 0.27) % 1);
          const dist = 1.48 - flow * 1.15;
          pSphere.position.set(
            Math.cos(ang) * dist,
            -0.84 + flow * 0.96,
            Math.sin(ang) * dist,
          );
          const sc = 0.85 + Math.sin(flow * Math.PI) * 0.55;
          pSphere.scale.setScalar(sc);
        }
      }
    }

    // Floating Instanced Crystal Halo around reactor
    const cryMesh = crystalInstRef.current;
    if (cryMesh) {
      for (let i = 0; i < CRYSTAL_COUNT; i++) {
        const baseAng =
          (i / CRYSTAL_COUNT) * Math.PI * 2 +
          (reducedMotion ? 0 : t * 0.32 * profile.crystalOrderliness);
        const chaosOffset =
          (1 - profile.crystalOrderliness) * Math.sin(i * 3.1 + (reducedMotion ? 0 : t * 1.4)) * 0.35;
        const r = currentCryRadiusRef.current + (i % 2) * 0.14 + chaosOffset;
        const y =
          (profile.upperRibsDeploy > 0.5 ? 0.52 : -0.1) +
          Math.sin((reducedMotion ? 0 : t * 1.5) + i * 0.9) * 0.14 * (1.2 - profile.crystalOrderliness * 0.5);

        _dummy.position.set(Math.cos(baseAng) * r, y, Math.sin(baseAng) * r);
        _dummy.rotation.set(
          i + (reducedMotion ? 0 : t * 0.45),
          baseAng,
          chaosOffset,
        );
        const sz = 0.055 + (i % 3) * 0.018;
        _dummy.scale.set(sz, sz * 1.9, sz);
        _dummy.updateMatrix();
        cryMesh.setMatrixAt(i, _dummy.matrix);
      }
      cryMesh.instanceMatrix.needsUpdate = true;
    }

    // GPU Instanced Particle Field
    const partMesh = particleInstRef.current;
    if (partMesh) {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particleSeeds[i];
        const pull = 1 - rt.inwardPull * 0.58;
        const ang =
          p.ang +
          (reducedMotion ? 0 : t * p.speed * (wattLevel < 0 ? -0.45 : 0.75));
        const vertProgress = reducedMotion
          ? 0.5
          : ((p.yOff + 1 + t * p.speed * (wattLevel >= 2 ? 0.42 : -0.25)) % 2 + 2) % 2 - 1;
        const rad = p.rad * pull * (1 + rt.retractBurst * 0.35);

        _dummy.position.set(
          Math.cos(ang) * rad,
          vertProgress * 0.95,
          Math.sin(ang) * rad,
        );
        _dummy.rotation.set(ang, t * 0.4, 0);
        _dummy.scale.setScalar(p.size * (1 + rt.coreFlash * 0.6));
        _dummy.updateMatrix();
        partMesh.setMatrixAt(i, _dummy.matrix);
      }
      partMesh.instanceMatrix.needsUpdate = true;
    }

    // Procedural Jagged Lightning Arcs connecting core to obsidian pistons
    for (let i = 0; i < arcLines.length; i++) {
      const line = arcLines[i];
      const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const mat = line.material as THREE.LineBasicMaterial;
      const arcPower = Math.min(1, profile.arcIntensity + rt.coreFlash * 0.6);
      line.visible = !reducedMotion && arcPower > 0.16;

      if (line.visible) {
        const ang = (i * 2 / PLATE_COUNT) * Math.PI * 2 + Math.sin(t * 0.8 + i) * 0.12;
        const pRad = 1.0 + currentExpandRef.current;
        updateLightningArcPositions(
          posAttr.array as Float32Array,
          0,
          0.18,
          0,
          Math.cos(ang) * pRad,
          0.02 + Math.sin(t * 3 + i) * 0.15,
          Math.sin(ang) * pRad,
          t,
          i + 1,
          0.08 * arcPower,
        );
        posAttr.needsUpdate = true;
        mat.color.set(i === 0 && wattLevel >= 2 ? '#873CFF' : profile.primaryHex);
        mat.opacity = 0.35 + arcPower * 0.6;
      }
    }

    // Floor Shockwave & Runes Shader Uniforms
    if (shockwaveShaderRef.current) {
      shockwaveShaderRef.current.uniforms.uTime.value = t;
      shockwaveShaderRef.current.uniforms.uShockwave.value = rt.floorShockwave;
      shockwaveShaderRef.current.uniforms.uSymbolSurge.value = rt.symbolSurge;
      _targetPrimary.set(profile.primaryHex);
      _targetSecondary.set(profile.secondaryHex);
      shockwaveShaderRef.current.uniforms.uPrimary.value.lerp(_targetPrimary, dt * 6);
      shockwaveShaderRef.current.uniforms.uSecondary.value.lerp(_targetSecondary, dt * 6);
    }
  });

  return (
    <group ref={reactorRootRef}>
      {/* Heavy Obsidian + Reinforced Deepslate Octagonal Containment Base */}
      <group position={[0, -0.96, 0]}>
        <mesh material={obsidianMat} receiveShadow>
          <cylinderGeometry args={[1.65, 1.85, 0.16, 8]} />
        </mesh>
        <mesh material={blackstoneMat} position={[0, 0.11, 0]} receiveShadow>
          <cylinderGeometry args={[1.28, 1.44, 0.1, 8]} />
        </mesh>
        <mesh material={deepslateFrameMat} position={[0, 0.18, 0]} receiveShadow>
          <cylinderGeometry args={[0.72, 0.84, 0.08, 8]} />
        </mesh>

        {/* Illuminated Floor Glyph & Ability Awakening Shockwave Ring */}
        <mesh position={[0, 0.165, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.64, 48]} />
          <shaderMaterial
            ref={shockwaveShaderRef}
            vertexShader={REACTOR_SHOCKWAVE_VERT}
            fragmentShader={REACTOR_SHOCKWAVE_FRAG}
            uniforms={shockUniforms}
            transparent
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Reflective Dark Obsidian Chamber Ground Plane */}
      <mesh position={[0, -1.045, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial
          color="#06050B"
          roughness={0.22}
          metalness={0.86}
        />
      </mesh>

      {/* 6 Segmented Moving Containment Plates + Pistons + Energy Channels */}
      {Array.from({ length: PLATE_COUNT }).map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            plateGroupRefs.current[i] = el;
          }}
        >
          {/* Main Obsidian Armor Shield Block */}
          <mesh material={obsidianMat} castShadow receiveShadow>
            <boxGeometry args={[0.52, 1.08, 0.22]} />
          </mesh>
          {/* Reinforced Deepslate Top Buttress */}
          <mesh material={deepslateFrameMat} position={[0, 0.42, 0.04]} castShadow>
            <boxGeometry args={[0.38, 0.24, 0.26]} />
          </mesh>
          {/* Crying Obsidian Glowing Inner Energy Vein */}
          <mesh material={cryingChannelMat} position={[0, 0, -0.095]}>
            <boxGeometry args={[0.14, 0.88, 0.05]} />
          </mesh>
        </group>
      ))}

      {/* Upper Awakened Obsidian Lattice Ribs (physically deploy from +2 to +5) */}
      {Array.from({ length: PLATE_COUNT }).map((_, i) => (
        <group
          key={`rib-${i}`}
          ref={(el) => {
            upperRibRefs.current[i] = el;
          }}
        >
          <mesh material={deepslateFrameMat} castShadow>
            <boxGeometry args={[0.24, 0.48, 0.16]} />
          </mesh>
          <mesh position={[0, -0.04, -0.09]}>
            <boxGeometry args={[0.06, 0.38, 0.03]} />
            <meshBasicMaterial color={profile.primaryHex} />
          </mesh>
        </group>
      ))}

      {/* 6 Energy Conduit Tracks & Traveling Pulses */}
      {Array.from({ length: CONDUIT_COUNT }).map((_, i) => {
        const ang = (i / CONDUIT_COUNT) * Math.PI * 2;
        return (
          <group key={`conduit-${i}`}>
            <mesh
              position={[Math.cos(ang) * 0.92, -0.45, Math.sin(ang) * 0.92]}
              rotation={[0, -ang, 0.65]}
              material={blackstoneMat}
            >
              <boxGeometry args={[1.15, 0.06, 0.08]} />
            </mesh>
            <mesh
              ref={(el) => {
                pulseSphereRefs.current[i] = el;
              }}
            >
              <sphereGeometry args={[0.05, 10, 10]} />
              <meshBasicMaterial color={profile.primaryHex} />
            </mesh>
          </group>
        );
      })}

      {/* 3 Procedural Jagged Lightning Arcs */}
      {arcLines.map((line, i) => (
        <primitive key={`arc-${i}`} object={line} ref={(el: THREE.Line | null) => { arcLineRefs.current[i] = el; }} />
      ))}

      {/* Floating Amethyst Crystal Ring (InstancedMesh) */}
      <instancedMesh
        ref={crystalInstRef}
        args={[undefined, undefined, CRYSTAL_COUNT]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color={profile.crystalHex}
          emissive={profile.crystalHex}
          emissiveIntensity={0.68}
          roughness={0.18}
          metalness={0.5}
        />
      </instancedMesh>

      {/* GPU Instanced Energy Particle Field */}
      <instancedMesh
        ref={particleInstRef}
        args={[undefined, undefined, PARTICLE_COUNT]}
        frustumCulled={false}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={profile.primaryHex} />
      </instancedMesh>

      {/* Center Suspended 16x16 Watt State Symbol & Gyroscope Core */}
      <ReactorCoreSymbol
        wattLevel={wattLevel}
        primaryHex={profile.primaryHex}
        secondaryHex={profile.secondaryHex}
        coreScale={profile.coreScale}
        emissiveIntensity={profile.emissiveIntensity}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
      />
    </group>
  );
};

const ActiveReactorBloomComposer: React.FC = () => {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);

  useEffect(() => {
    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
      0.34,
      0.46,
      0.8,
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
  }, [gl, scene, camera]);

  useEffect(() => {
    composerRef.current?.setSize(Math.max(1, size.width), Math.max(1, size.height));
  }, [size.width, size.height]);

  useFrame(() => {
    if (composerRef.current) {
      composerRef.current.render();
    } else {
      gl.render(scene, camera);
    }
  }, 1);

  return null;
};

const AdaptiveReactorBloom: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  if (!enabled) return null;
  return <ActiveReactorBloomComposer />;
};

const CameraRigAndLights: React.FC<{
  wattLevel: WattLevel;
  inspectMode: boolean;
  autoCamera: boolean;
  isMobile: boolean;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  runtimeRef: React.MutableRefObject<WattReactorRuntime>;
  morphRef?: React.MutableRefObject<ChamberMorphSignal>;
}> = ({
  wattLevel,
  inspectMode,
  autoCamera,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  runtimeRef,
  morphRef,
}) => {
  const profile = useMemo(() => getWattArchitectureProfile(wattLevel), [wattLevel]);
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);

  useEffect(() => {
    if (!inspectMode) {
      camera.position.set(0, 1.35, isMobile ? 4.85 : 4.25);
      camera.lookAt(0, 0.02, 0);
    }
  }, [inspectMode, camera, isMobile]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const rt = runtimeRef.current;

    if (coreLightRef.current) {
      _targetPrimary.set(profile.primaryHex);
      coreLightRef.current.color.lerp(_targetPrimary, dt * 6);
      coreLightRef.current.intensity = THREE.MathUtils.lerp(
        coreLightRef.current.intensity,
        3.5 + profile.emissiveIntensity * 1.8 + rt.coreFlash * 4.0,
        dt * 7,
      );
    }

    if (!inspectMode) {
      const baseR = isMobile ? 4.85 : 4.25;
      const orbitAng = autoCamera && !reducedMotion ? t * 0.22 : 0;
      const targetX = Math.sin(orbitAng) * baseR * (autoCamera ? 0.52 : 0);
      const targetZ = Math.cos(orbitAng * 0.7) * baseR;
      const targetY = 1.28 + (autoCamera && !reducedMotion ? Math.sin(t * 0.4) * 0.2 : 0);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, dt * 4);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, dt * 4);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, dt * 4);
      camera.lookAt(0, 0.02, 0);
    } else if (controlsRef.current) {
      controlsRef.current.update();
    }
  });

  return (
    <>
      <color attach="background" args={['#050508']} />
      <fog attach="fog" args={['#050508', 5.2, 13.5]} />
      <StudioEnvironment />

      <hemisphereLight args={['#B8A4FF', '#09080E', 0.55]} />
      <directionalLight
        position={[3.2, 5.2, 3.8]}
        intensity={2.05}
        color="#f5f3fa"
        castShadow={!isMobile && !isSoftwareGl}
      />
      <pointLight
        ref={coreLightRef}
        position={[0, 0.25, 0.35]}
        intensity={4.5}
        distance={10}
        color={profile.primaryHex}
      />
      <pointLight
        position={[-2.6, 1.4, -2.2]}
        intensity={2.8}
        distance={9}
        color="#873CFF"
      />

      <SegmentedObsidianReactor
        wattLevel={wattLevel}
        runtimeRef={runtimeRef}
        reducedMotion={reducedMotion}
        morphRef={morphRef}
      />

      {inspectMode && (
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableDamping={!isSoftwareGl}
          dampingFactor={0.07}
          minDistance={2.35}
          maxDistance={6.8}
          autoRotate={autoCamera && !reducedMotion && !isSoftwareGl}
          autoRotateSpeed={0.95}
        />
      )}

      <AdaptiveReactorBloom enabled={!isMobile && !isSoftwareGl && !reducedMotion} />
    </>
  );
};

class ReactorErrorBoundary extends React.Component<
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

export const WattReactorStage3D: React.FC<WattReactorStage3DProps> = ({
  wattLevel,
  isVisible,
  inspectMode,
  autoCamera,
  isMobile,
  isSoftwareGl,
  reducedMotion,
  runtimeRef,
  morphRef,
}) => {
  const activeSpec =
    WATT_STATES.find((w) => w.level === wattLevel) ?? WATT_STATES[2];

  const fallback = (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#06050B] p-6">
      <img
        src={activeSpec.iconPath}
        alt={activeSpec.label}
        width={16}
        height={16}
        className="pixel-art w-20 h-20 select-none"
      />
      <p className="mt-3 font-display text-2xl font-bold text-[#F0EDF5]">
        {activeSpec.label}
      </p>
    </div>
  );

  return (
    <ReactorErrorBoundary fallback={fallback}>
      <Canvas
        shadows={!isMobile && !isSoftwareGl}
        dpr={isSoftwareGl ? 1 : isMobile ? [1, 1.35] : [1, 2]}
        frameloop={isVisible ? 'always' : 'never'}
        camera={{
          fov: isMobile ? 44 : 36,
          near: 0.1,
          far: 40,
          position: [0, 1.35, isMobile ? 4.85 : 4.25],
        }}
        gl={{
          alpha: false,
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          attachWebGLContextSafety(gl.domElement);
        }}
        className="block h-full w-full"
      >
        <CameraRigAndLights
          wattLevel={wattLevel}
          inspectMode={inspectMode}
          autoCamera={autoCamera}
          isMobile={isMobile}
          isSoftwareGl={isSoftwareGl}
          reducedMotion={reducedMotion}
          runtimeRef={runtimeRef}
          morphRef={morphRef}
        />
      </Canvas>
    </ReactorErrorBoundary>
  );
};
