import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../../config/brand';
import { useAudio } from '../../engine/audio/AudioContext';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import {
  RivalzLogo3D,
  type LogoBoxBounds,
  type LogoDragControlState,
} from '../logo/RivalzLogo3D';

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

const StudioLogoCameraRig: React.FC<{
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollProgressRef: React.MutableRefObject<number>;
  hoveredRef: React.MutableRefObject<boolean>;
  dragRef: React.MutableRefObject<ExtendedDragState>;
  separatePulseRef: React.MutableRefObject<number>;
  quality: ReturnType<typeof usePerformance>['qualityLevel'];
  reducedMotion: boolean;
  onClickLogo: () => void;
  onReady?: () => void;
}> = ({
  pointerRef,
  scrollProgressRef,
  hoveredRef,
  dragRef,
  separatePulseRef,
  quality,
  reducedMotion,
  onClickLogo,
  onReady,
}) => {
  const { camera, size } = useThree();
  const { introProgressRef } = useIntro();

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const rimLightRef = useRef<THREE.SpotLight>(null);
  const zoomCurrentRef = useRef(1);
  const boundsRef = useRef<LogoBoxBounds>({
    width: 5.5,
    height: 1.9,
    depth: 0.56,
    centerOffset: [0, 0, 0],
  });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);

    const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
    const vFovRad = THREE.MathUtils.degToRad(34);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * aspect;

    // Frame using true Box3 bounds with generous perimeter breathing room so no clipping occurs
    const fillRatioW = aspect < 0.85 ? 0.80 : aspect < 1.35 ? 0.66 : 0.56;
    const fillRatioH = aspect < 0.85 ? 0.66 : 0.64;
    const { width, height, depth } = boundsRef.current;
    const distW = width / 2 / (tanHalfH * fillRatioW) + depth * 0.5;
    const distH = height / 2 / (tanHalfV * fillRatioH) + depth * 0.5;
    const baseDist = Math.max(distW, distH, 6.25);

    zoomCurrentRef.current = THREE.MathUtils.damp(
      zoomCurrentRef.current,
      dragRef.current.zoomScale,
      6.0,
      dt,
    );

    const interact = THREE.MathUtils.smoothstep(introP, 0.78, 1.0);
    const introOffsetZ = (1 - THREE.MathUtils.smoothstep(introP, 0.16, 0.85)) * 0.85;
    const targetZ =
      Math.max(4.4, (baseDist + introOffsetZ + scrollP * 1.45) / zoomCurrentRef.current);

    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      pointerRef.current.x * 0.14 * interact,
      4.8,
      dt,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      pointerRef.current.y * 0.08 * interact - scrollP * 0.16,
      4.8,
      dt,
    );
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 4.8, dt);
    camera.lookAt(0, 0, 0);

    const surfaceLum = THREE.MathUtils.smoothstep(introP, 0.5, 0.9);
    const scrollAtten = 1 - scrollP * 0.55;

    if (keyLightRef.current) {
      keyLightRef.current.intensity = 1.5 * surfaceLum * scrollAtten;
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = 5.6 * surfaceLum * scrollAtten;
    }
  });

  const isMinimal = quality === 'low' || quality === 'minimal';

  return (
    <>
      <StudioEnvironment />

      {/* Cool moonlight studio ambient */}
      <hemisphereLight args={['#DEDAF0', '#08070B', 0.44]} />

      {/* Primary sculptural key light with soft shadow relief */}
      <directionalLight
        ref={keyLightRef}
        position={[4.8, 6.8, 5.4]}
        intensity={1.5}
        color="#F4F2FA"
        castShadow={quality === 'ultra' || quality === 'high'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
      />

      {/* Soft cool frontal fill so purple & white tones remain crisp and true */}
      <directionalLight position={[-3.2, 1.4, 5.5]} intensity={0.7} color="#EFEBF9" />

      {/* Cursor-responsive specular highlight sweeping across bevels */}
      <pointLight
        ref={sweepLightRef}
        position={[0.3, 1.05, 4.2]}
        intensity={3.5}
        distance={11}
        color="#F3EAFF"
      />

      {/* Controlled deep-violet rim separating dark obsidian edges from #08070B backdrop */}
      {!isMinimal && (
        <spotLight
          ref={rimLightRef}
          position={[0, 2.5, -5.0]}
          angle={0.8}
          penumbra={0.92}
          intensity={5.6}
          color="#8429E8"
        />
      )}

      <RivalzLogo3D
        quality={quality}
        reducedMotion={reducedMotion}
        pointerRef={pointerRef}
        scrollProgressRef={scrollProgressRef}
        introProgressRef={introProgressRef}
        hoveredRef={hoveredRef}
        dragRef={dragRef}
        separatePulseRef={separatePulseRef}
        sweepLightRef={sweepLightRef}
        onBoundsReady={(b) => {
          boundsRef.current = b;
        }}
        onClickLogo={onClickLogo}
        onReady={onReady}
      />
    </>
  );
};

export const StaticLogoHeroFallback: React.FC = () => (
  <div className="relative w-full h-full flex items-center justify-center px-6">
    <RivalzLogo
      size="hero"
      priority
      className="relative z-10 w-[min(76vw,440px)] md:w-[500px] h-auto"
    />
  </div>
);

interface RivalzHeroLogoSceneProps {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  externalScrollProgressRef?: React.MutableRefObject<number>;
  onSceneReady?: () => void;
}

export const RivalzHeroLogoScene: React.FC<RivalzHeroLogoSceneProps> = ({
  pointerRef,
  externalScrollProgressRef,
  onSceneReady,
}) => {
  const { qualityLevel, profile, capabilities, isPageVisible } = usePerformance();
  const { playSfx } = useAudio();
  const internalScrollRef = useRef<number>(0);
  const scrollProgressRef = externalScrollProgressRef || internalScrollRef;
  const hoveredRef = useRef<boolean>(false);
  const separatePulseRef = useRef<number>(0);
  const [contextLost, setContextLost] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const dragRef = useRef<ExtendedDragState>({
    dragging: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDistance: 0,
    targetYaw: 0,
    targetPitch: 0.02,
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
    return <StaticLogoHeroFallback />;
  }

  const handleClickLogo = () => {
    if (dragRef.current.movedDistance > 7) return;
    playSfx('logo-pulse');
    separatePulseRef.current = capabilities.reducedMotion ? 0 : 0.72;
  };

  return (
    <WebGLErrorBoundary fallback={<StaticLogoHeroFallback />}>
      <div
        className={`relative w-full h-full select-none touch-pan-y ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        data-cursor="artwork3d"
        role="region"
        aria-label={`Interactive 3D ${BRAND_CONFIG.name} emblem`}
        onPointerEnter={() => {
          if (!capabilities.isTouchDevice) hoveredRef.current = true;
        }}
        onPointerLeave={() => {
          hoveredRef.current = false;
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
              0.82,
              1.38,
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

          const yawDelta = dx * 0.006;
          const pitchDelta = dy * 0.0042;

          dragRef.current.targetYaw = THREE.MathUtils.clamp(
            dragRef.current.targetYaw + yawDelta,
            -0.62,
            0.62,
          );
          dragRef.current.targetPitch = THREE.MathUtils.clamp(
            dragRef.current.targetPitch + pitchDelta,
            -0.32,
            0.34,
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
          // Controlled zoom when dragging or holding Ctrl/Alt; never hijack normal page scrolling
          if (!e.ctrlKey && !e.altKey && !dragRef.current.dragging) return;
          e.preventDefault();
          dragRef.current.zoomScale = THREE.MathUtils.clamp(
            dragRef.current.zoomScale - e.deltaY * 0.0012,
            0.82,
            1.38,
          );
          dragRef.current.lastInteractionTime = performance.now();
        }}
      >
        <Canvas
          dpr={profile.dpr}
          shadows={profile.shadows}
          frameloop={!isPageVisible ? 'never' : 'always'}
          camera={{ position: [0, 0.04, 8.2], fov: 34, near: 0.1, far: 50 }}
          gl={{
            alpha: true,
            antialias: profile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.NeutralToneMapping,
            toneMappingExposure: 1.0,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            gl.setClearColor(0x000000, 0);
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
          <StudioLogoCameraRig
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            hoveredRef={hoveredRef}
            dragRef={dragRef}
            separatePulseRef={separatePulseRef}
            quality={qualityLevel}
            reducedMotion={capabilities.reducedMotion}
            onClickLogo={handleClickLogo}
            onReady={onSceneReady}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};
