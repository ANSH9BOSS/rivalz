import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../../config/brand';
import { THREE_REALMS_BACKDROPS } from '../../config/realmsAssets';
import { createRealmPbrAtlas } from '../../design-system/materials/realmTextures';
import { useAudio } from '../../engine/audio/AudioContext';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import type { QualityProfile } from '../../engine/performance/PerformanceEngine';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { ThreeRealmsPostProcessing } from '../../engine/rendering/ThreeRealmsPostProcessing';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import type { ConceptId, QualityLevel } from '../../types/brand';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import {
  RivalzLogo3D,
  type LogoBoxBounds,
  type LogoDragControlState,
} from '../logo/RivalzLogo3D';
import { CorruptedRealm3D } from '../realms/CorruptedRealm3D';
import { RankedRealm3D } from '../realms/RankedRealm3D';
import { ReflectiveForeground3D } from '../realms/ReflectiveForeground3D';
import { createThreeRealmsSkyMaterial } from '../realms/realmShaders';
import { WeaponsRealm3D } from '../realms/WeaponsRealm3D';

export interface ThreeRealmsFlightController {
  flyToRealm: (realm: ConceptId | null) => void;
}

interface ExtendedDragState extends LogoDragControlState {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  movedDistance: number;
  zoomScale: number;
  pinchStartDist: number;
  pinchStartZoom: number;
}

/**
 * Native 4K procedural atmospheric Sky Dome + Distant Horizon Mountain Silhouette shader.
 * Eliminates stretched low-resolution raster artifacts by computing crisp stars, volumetric storm clouds,
 * celestial light openings, and far mountain ridges directly at native GPU drawing-buffer resolution.
 */
const ThreeRealmsSkyDome: React.FC<{
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  introProgressRef: React.MutableRefObject<number>;
  flightRealmRef: React.MutableRefObject<ConceptId | null>;
  reducedMotion: boolean;
  onSkyReady: () => void;
}> = ({
  pointerRef,
  introProgressRef,
  flightRealmRef,
  reducedMotion,
  onSkyReady,
}) => {
  const skyMat = useMemo(() => createThreeRealmsSkyMaterial(), []);

  useEffect(() => {
    onSkyReady();
    return () => {
      skyMat.dispose();
    };
  }, [skyMat, onSkyReady]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
    skyMat.uniforms.uTime.value = t;
    skyMat.uniforms.uIntro.value = THREE.MathUtils.clamp(
      introProgressRef.current,
      0,
      1,
    );
    skyMat.uniforms.uPointer.value.set(
      pointerRef.current.x,
      pointerRef.current.y,
    );

    const flightTarget =
      flightRealmRef.current === 'corrupted'
        ? -1
        : flightRealmRef.current === 'weapons'
          ? 1
          : 0;
    skyMat.uniforms.uFlightSide.value = THREE.MathUtils.damp(
      skyMat.uniforms.uFlightSide.value,
      flightTarget,
      4.5,
      dt,
    );
  });

  return (
    <mesh position={[0, 0, -4]} material={skyMat} frustumCulled={false}>
      <sphereGeometry args={[38, 48, 32]} />
    </mesh>
  );
};

const ThreeRealmsStageRig: React.FC<{
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollProgressRef: React.MutableRefObject<number>;
  hoveredLogoRef: React.MutableRefObject<boolean>;
  hoveredRealmRef: React.MutableRefObject<ConceptId | null>;
  flightRealmRef: React.MutableRefObject<ConceptId | null>;
  dragRef: React.MutableRefObject<ExtendedDragState>;
  separatePulseRef: React.MutableRefObject<number>;
  quality: QualityLevel;
  profile: QualityProfile;
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  onClickLogo: () => void;
  onReady?: () => void;
}> = ({
  pointerRef,
  scrollProgressRef,
  hoveredLogoRef,
  hoveredRealmRef,
  flightRealmRef,
  dragRef,
  separatePulseRef,
  quality,
  profile,
  isSoftwareGl,
  reducedMotion,
  onClickLogo,
  onReady,
}) => {
  const { camera, size, gl } = useThree();
  const { introProgressRef } = useIntro();

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const logoGroupRef = useRef<THREE.Group>(null);

  const zoomCurrentRef = useRef(1);
  const lookAtTargetRef = useRef(new THREE.Vector3(0, 0.25, -2.5));

  const corruptedHoverRef = useRef(0);
  const rankedHoverRef = useRef(0);
  const weaponsHoverRef = useRef(0);
  const gateOpenRef = useRef(0);
  const warpWeightRef = useRef(0);

  const skyReadyRef = useRef(false);
  const logoReadyRef = useRef(false);
  const readyFiredRef = useRef(false);

  const checkAllReady = () => {
    if (readyFiredRef.current) return;
    if (skyReadyRef.current && logoReadyRef.current) {
      readyFiredRef.current = true;
      onReady?.();
    }
  };

  const maxAniso = useMemo(
    () => Math.min(gl.capabilities.getMaxAnisotropy(), profile.anisotropy),
    [gl, profile.anisotropy],
  );

  const pbrAtlas = useMemo(
    () => createRealmPbrAtlas(quality, maxAniso),
    [quality, maxAniso],
  );

  useEffect(() => {
    return () => {
      pbrAtlas.dispose();
    };
  }, [pbrAtlas]);

  const boundsRef = useRef<LogoBoxBounds>({
    width: 5.5,
    height: 1.9,
    depth: 0.56,
    centerOffset: [0, 0, 0],
  });

  const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
  const isPortrait = aspect < 0.85;
  const isMinimal = quality === 'low' || quality === 'minimal';

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const activeHover = hoveredRealmRef.current;
    const activeFlight = flightRealmRef.current;

    corruptedHoverRef.current = THREE.MathUtils.damp(
      corruptedHoverRef.current,
      activeHover === 'corrupted' || activeFlight === 'corrupted' ? 1 : 0,
      5.5,
      dt,
    );
    rankedHoverRef.current = THREE.MathUtils.damp(
      rankedHoverRef.current,
      activeHover === 'ranked' || activeFlight === 'ranked' ? 1 : 0,
      5.5,
      dt,
    );
    weaponsHoverRef.current = THREE.MathUtils.damp(
      weaponsHoverRef.current,
      activeHover === 'weapons' || activeFlight === 'weapons' ? 1 : 0,
      5.5,
      dt,
    );

    gateOpenRef.current = THREE.MathUtils.damp(
      gateOpenRef.current,
      activeFlight === 'ranked' ? 1 : activeHover === 'ranked' ? 0.16 : 0,
      5.2,
      dt,
    );
    warpWeightRef.current = THREE.MathUtils.damp(
      warpWeightRef.current,
      activeFlight === 'corrupted' ? 1 : 0,
      5.2,
      dt,
    );

    const vFovRad = THREE.MathUtils.degToRad(38);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * aspect;

    const fillRatioW = isPortrait ? 0.74 : aspect < 1.35 ? 0.54 : 0.43;
    const fillRatioH = isPortrait ? 0.48 : 0.44;
    const { width, height, depth } = boundsRef.current;
    const distW = width / 2 / (tanHalfH * fillRatioW) + depth * 0.5;
    const distH = height / 2 / (tanHalfV * fillRatioH) + depth * 0.5;
    const baseDist = Math.max(distW, distH, isPortrait ? 8.2 : 8.8);

    zoomCurrentRef.current = THREE.MathUtils.damp(
      zoomCurrentRef.current,
      dragRef.current.zoomScale,
      6.0,
      dt,
    );

    const interact = THREE.MathUtils.smoothstep(introP, 0.84, 1.0);
    const pullBackProgress = THREE.MathUtils.smoothstep(introP, 0.68, 0.92);
    const introOffsetZ = (1 - pullBackProgress) * -1.85;

    let targetCamX = pointerRef.current.x * 0.22 * interact;
    let targetCamY = 0.22 + pointerRef.current.y * 0.11 * interact - scrollP * 0.18;
    let targetCamZ = Math.max(
      5.8,
      (baseDist + introOffsetZ + scrollP * 1.9) / zoomCurrentRef.current,
    );

    let lookX =
      (weaponsHoverRef.current - corruptedHoverRef.current) * 0.42 * interact;
    let lookY = 0.2 + rankedHoverRef.current * 0.24 * interact - scrollP * 0.14;
    let lookZ = -2.4;

    if (activeFlight === 'corrupted') {
      targetCamX = -3.35;
      targetCamY = 0.35;
      targetCamZ = 0.4;
      lookX = -4.55;
      lookY = 0.25;
      lookZ = -4.65;
    } else if (activeFlight === 'ranked') {
      targetCamX = 0;
      targetCamY = 0.4;
      targetCamZ = -1.6;
      lookX = 0;
      lookY = 0.35;
      lookZ = -7.4;
    } else if (activeFlight === 'weapons') {
      targetCamX = 3.35;
      targetCamY = 0.35;
      targetCamZ = 0.4;
      lookX = 4.55;
      lookY = 0.25;
      lookZ = -4.65;
    }

    const dampRate = activeFlight ? 6.2 : 4.6;
    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      targetCamX,
      dampRate,
      dt,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      targetCamY,
      dampRate,
      dt,
    );
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      targetCamZ,
      dampRate,
      dt,
    );

    lookAtTargetRef.current.x = THREE.MathUtils.damp(
      lookAtTargetRef.current.x,
      lookX,
      dampRate,
      dt,
    );
    lookAtTargetRef.current.y = THREE.MathUtils.damp(
      lookAtTargetRef.current.y,
      lookY,
      dampRate,
      dt,
    );
    lookAtTargetRef.current.z = THREE.MathUtils.damp(
      lookAtTargetRef.current.z,
      lookZ,
      dampRate,
      dt,
    );
    camera.lookAt(lookAtTargetRef.current);

    if (logoGroupRef.current) {
      logoGroupRef.current.position.y = isPortrait ? 0.45 : 0.26;
    }

    const surfaceLum = THREE.MathUtils.smoothstep(introP, 0.56, 0.9);
    const scrollAtten = 1 - scrollP * 0.5;
    if (keyLightRef.current) {
      keyLightRef.current.intensity = 1.75 * surfaceLum * scrollAtten;
    }
  });

  const shadowMapDim = profile.shadowMapSize || 1024;

  return (
    <>
      {/* Distant atmospheric depth fog preserving sharp architectural geometry */}
      <fog attach="fog" args={['#09080F', 18, 46]} />
      <StudioEnvironment />

      {/* Native 4K-crisp procedural atmospheric sky dome & mountain silhouettes */}
      <ThreeRealmsSkyDome
        pointerRef={pointerRef}
        introProgressRef={introProgressRef}
        flightRealmRef={flightRealmRef}
        reducedMotion={reducedMotion}
        onSkyReady={() => {
          skyReadyRef.current = true;
          checkAllReady();
        }}
      />

      {/* Calibrated 3-point celestial studio lighting + shadow frustum covering all 3 realms */}
      <hemisphereLight args={['#E4E0F8', '#141120', 0.56]} />
      <directionalLight
        ref={keyLightRef}
        position={[4.2, 8.6, 5.8]}
        intensity={1.75}
        color="#F6F3FF"
        castShadow={profile.shadows}
        shadow-mapSize-width={shadowMapDim}
        shadow-mapSize-height={shadowMapDim}
        shadow-camera-near={1}
        shadow-camera-far={28}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={9}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0003}
        shadow-normalBias={0.014}
      />
      <directionalLight position={[-4.5, 2.4, 5.2]} intensity={0.78} color="#DCD4FA" />

      {/* Sweep light strictly illuminates the centered RivalzLogo3D */}
      <pointLight
        ref={sweepLightRef}
        position={[0.3, 1.05, 4.2]}
        intensity={4.2}
        distance={11.5}
        color="#F7F0FF"
      />

      {/* Unified Three Realms PBR Architecture + Reflective Wet-Stone Foreground */}
      {!isMinimal ? (
        <>
          <CorruptedRealm3D
            quality={quality}
            atlas={pbrAtlas}
            reducedMotion={reducedMotion}
            introProgressRef={introProgressRef}
            hoverWeightRef={corruptedHoverRef}
            warpWeightRef={warpWeightRef}
          />
          <RankedRealm3D
            quality={quality}
            atlas={pbrAtlas}
            reducedMotion={reducedMotion}
            introProgressRef={introProgressRef}
            hoverWeightRef={rankedHoverRef}
            gateOpenRef={gateOpenRef}
          />
          <WeaponsRealm3D
            quality={quality}
            atlas={pbrAtlas}
            reducedMotion={reducedMotion}
            dpr={profile.dpr}
            introProgressRef={introProgressRef}
            hoverWeightRef={weaponsHoverRef}
          />
          <ReflectiveForeground3D
            quality={quality}
            atlas={pbrAtlas}
            reflectorRes={profile.reflectorRes}
            isSoftwareGl={isSoftwareGl}
            reducedMotion={reducedMotion}
            pointerRef={pointerRef}
            introProgressRef={introProgressRef}
            corruptedHoverRef={corruptedHoverRef}
            rankedHoverRef={rankedHoverRef}
            weaponsHoverRef={weaponsHoverRef}
          />
        </>
      ) : (
        <>
          <pointLight position={[-4.5, 0.2, -4.5]} color="#9333EA" intensity={3.8} distance={9.5} />
          <pointLight position={[0, 1.2, -5.5]} color="#E2E8F8" intensity={2.8} distance={9.5} />
          <pointLight position={[4.5, 0.2, -4.5]} color="#E24A16" intensity={3.8} distance={9.5} />
        </>
      )}

      {/* Centered Box3-Normalized Official 3D Rivalz SMP Logo in Foreground */}
      <group ref={logoGroupRef} position={[0, isPortrait ? 0.45 : 0.26, 0.45]}>
        <RivalzLogo3D
          quality={quality}
          reducedMotion={reducedMotion}
          pointerRef={pointerRef}
          scrollProgressRef={scrollProgressRef}
          hoveredRef={hoveredLogoRef}
          introProgressRef={introProgressRef}
          dragRef={dragRef}
          separatePulseRef={separatePulseRef}
          sweepLightRef={sweepLightRef}
          onBoundsReady={(b) => {
            boundsRef.current = b;
          }}
          onClickLogo={onClickLogo}
          onReady={() => {
            logoReadyRef.current = true;
            checkAllReady();
          }}
        />
      </group>

      {/* HDR Selective Bloom, MSAA/SMAA Antialiasing & Color Grading */}
      <ThreeRealmsPostProcessing
        profile={profile}
        isSoftwareGl={isSoftwareGl}
      />
    </>
  );
};

export const StaticThreeRealmsHeroFallback: React.FC<{
  isPortrait: boolean;
}> = ({ isPortrait }) => (
  <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#08070B]">
    <img
      src={
        isPortrait
          ? THREE_REALMS_BACKDROPS.mobile
          : THREE_REALMS_BACKDROPS.desktop
      }
      alt="Three Realms atmospheric horizon"
      className="absolute inset-0 w-full h-full object-cover object-center opacity-85 select-none pointer-events-none"
    />
    <div
      aria-hidden="true"
      className="absolute inset-0 bg-gradient-to-b from-[#08070B]/65 via-[#08070B]/15 to-[#08070B]"
    />
    <RivalzLogo
      size="hero"
      priority
      className="relative z-10 w-[min(74vw,420px)] md:w-[460px] h-auto -translate-y-8"
    />
  </div>
);

interface ThreeRealmsHeroSceneProps {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  hoveredRealmRef: React.MutableRefObject<ConceptId | null>;
  flightRealmRef: React.MutableRefObject<ConceptId | null>;
  externalScrollProgressRef?: React.MutableRefObject<number>;
  onSceneReady?: () => void;
}

export const ThreeRealmsHeroScene: React.FC<ThreeRealmsHeroSceneProps> = ({
  pointerRef,
  hoveredRealmRef,
  flightRealmRef,
  externalScrollProgressRef,
  onSceneReady,
}) => {
  const { qualityLevel, profile, capabilities, isPageVisible } = usePerformance();
  const { playSfx } = useAudio();
  const internalScrollRef = useRef<number>(0);
  const scrollProgressRef = externalScrollProgressRef || internalScrollRef;
  const hoveredLogoRef = useRef<boolean>(false);
  const separatePulseRef = useRef<number>(0);
  const [contextLost, setContextLost] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const isPortrait = capabilities.isMobileViewport;

  const dragRef = useRef<ExtendedDragState>({
    dragging: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDistance: 0,
    targetYaw: 0,
    targetPitch: 0.015,
    velYaw: 0,
    velPitch: 0,
    lastInteractionTime: 0,
    zoomScale: 1,
    pinchStartDist: 0,
    pinchStartZoom: 1,
  });

  useEffect(() => {
    if (qualityLevel === 'static' || !capabilities.webglSupported || contextLost) {
      onSceneReady?.();
    }
  }, [qualityLevel, capabilities.webglSupported, contextLost, onSceneReady]);

  if (qualityLevel === 'static' || !capabilities.webglSupported || contextLost) {
    return <StaticThreeRealmsHeroFallback isPortrait={isPortrait} />;
  }

  const handleClickLogo = () => {
    if (dragRef.current.movedDistance > 7) return;
    playSfx('logo-pulse');
    separatePulseRef.current = capabilities.reducedMotion ? 0 : 0.72;
  };

  return (
    <WebGLErrorBoundary fallback={<StaticThreeRealmsHeroFallback isPortrait={isPortrait} />}>
      <div
        className={`relative w-full h-full select-none touch-pan-y ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        data-cursor="artwork3d"
        role="region"
        aria-label={`Interactive 3D Three Realms and ${BRAND_CONFIG.name} emblem`}
        onPointerEnter={() => {
          if (!capabilities.isTouchDevice) hoveredLogoRef.current = true;
        }}
        onPointerLeave={() => {
          hoveredLogoRef.current = false;
          dragRef.current.dragging = false;
          setIsDragging(false);
        }}
        onPointerDown={(e) => {
          activePointersRef.current.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
          });

          const pointers = Array.from(activePointersRef.current.values());
          if (pointers.length === 2) {
            const dx = pointers[0].x - pointers[1].x;
            const dy = pointers[0].y - pointers[1].y;
            dragRef.current.pinchStartDist = Math.hypot(dx, dy);
            dragRef.current.pinchStartZoom = dragRef.current.zoomScale;
            dragRef.current.dragging = false;
            return;
          }

          dragRef.current.dragging = true;
          dragRef.current.startX = e.clientX;
          dragRef.current.startY = e.clientY;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          dragRef.current.movedDistance = 0;
          dragRef.current.velYaw = 0;
          dragRef.current.velPitch = 0;
          dragRef.current.lastInteractionTime = performance.now();
          setIsDragging(true);
        }}
        onPointerMove={(e) => {
          if (activePointersRef.current.has(e.pointerId)) {
            activePointersRef.current.set(e.pointerId, {
              x: e.clientX,
              y: e.clientY,
            });
          }

          if (capabilities.isTouchDevice && !dragRef.current.dragging) {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
            pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
            pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
          }

          const pointers = Array.from(activePointersRef.current.values());
          if (pointers.length === 2 && dragRef.current.pinchStartDist > 0) {
            const dx = pointers[0].x - pointers[1].x;
            const dy = pointers[0].y - pointers[1].y;
            const dist = Math.hypot(dx, dy);
            const ratio = dist / dragRef.current.pinchStartDist;
            dragRef.current.zoomScale = THREE.MathUtils.clamp(
              dragRef.current.pinchStartZoom * ratio,
              0.84,
              1.32,
            );
            dragRef.current.lastInteractionTime = performance.now();
            return;
          }

          if (!dragRef.current.dragging) return;
          const dx = e.clientX - dragRef.current.lastX;
          const dy = e.clientY - dragRef.current.lastY;
          dragRef.current.movedDistance += Math.hypot(dx, dy);
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;

          const yawDelta = dx * 0.0055;
          const pitchDelta = dy * 0.0038;

          dragRef.current.targetYaw = THREE.MathUtils.clamp(
            dragRef.current.targetYaw + yawDelta,
            -0.55,
            0.55,
          );
          dragRef.current.targetPitch = THREE.MathUtils.clamp(
            dragRef.current.targetPitch + pitchDelta,
            -0.28,
            0.3,
          );
          dragRef.current.velYaw = yawDelta * 0.36;
          dragRef.current.velPitch = pitchDelta * 0.36;
          dragRef.current.lastInteractionTime = performance.now();
        }}
        onPointerUp={(e) => {
          activePointersRef.current.delete(e.pointerId);
          dragRef.current.dragging = false;
          dragRef.current.lastInteractionTime = performance.now();
          setIsDragging(false);
        }}
        onPointerCancel={(e) => {
          activePointersRef.current.delete(e.pointerId);
          dragRef.current.dragging = false;
          setIsDragging(false);
        }}
        onWheel={(e) => {
          if (!e.ctrlKey && !e.altKey && !dragRef.current.dragging) return;
          e.preventDefault();
          dragRef.current.zoomScale = THREE.MathUtils.clamp(
            dragRef.current.zoomScale - e.deltaY * 0.0012,
            0.84,
            1.32,
          );
          dragRef.current.lastInteractionTime = performance.now();
        }}
      >
        <Canvas
          dpr={profile.dpr}
          shadows={profile.shadows}
          frameloop={!isPageVisible ? 'never' : 'always'}
          camera={{ position: [0, 0.22, 9.2], fov: 38, near: 0.1, far: 75 }}
          gl={{
            alpha: false,
            antialias: profile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: profile.toneMappingExposure,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            gl.setClearColor('#08070B', 1);
            const handleLost = (ev: Event) => {
              ev.preventDefault();
              setContextLost(true);
            };
            const handleRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener('webglcontextlost', handleLost, false);
            canvas.addEventListener('webglcontextrestored', handleRestored, false);
          }}
        >
          <ThreeRealmsStageRig
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            hoveredLogoRef={hoveredLogoRef}
            hoveredRealmRef={hoveredRealmRef}
            flightRealmRef={flightRealmRef}
            dragRef={dragRef}
            separatePulseRef={separatePulseRef}
            quality={qualityLevel}
            profile={profile}
            isSoftwareGl={capabilities.isSoftwareGl}
            reducedMotion={capabilities.reducedMotion}
            onClickLogo={handleClickLogo}
            onReady={onSceneReady}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};
