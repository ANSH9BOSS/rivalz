import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import { RivalzLogo3D } from '../logo/RivalzLogo3D';
import { RIVALZ_LOGO_VECTORS } from '../logo/rivalzLogoVectors';
import { HeroEnvironment3D } from './HeroEnvironment3D';

interface PointerState {
  x: number;
  y: number;
}

const StudioLogoRig: React.FC<{
  pointerRef: React.MutableRefObject<PointerState>;
  scrollProgressRef: React.MutableRefObject<number>;
  hoveredRef: React.MutableRefObject<boolean>;
  quality: ReturnType<typeof usePerformance>['qualityLevel'];
  isMobile: boolean;
  reducedMotion: boolean;
  onReady?: () => void;
}> = ({
  pointerRef,
  scrollProgressRef,
  hoveredRef,
  quality,
  isMobile,
  reducedMotion,
  onReady,
}) => {
  const { camera, size } = useThree();
  const { introProgressRef } = useIntro();
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const rimLightRef = useRef<THREE.SpotLight>(null);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);

    // Balanced medium logo framing so it supports the editorial composition
    const aspect = Math.max(0.35, size.width / Math.max(1, size.height));
    const vFovRad = THREE.MathUtils.degToRad(36);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * aspect;
    const fillRatio = aspect < 0.75 ? 0.64 : aspect < 1.15 ? 0.48 : 0.34;
    const distForWidth = RIVALZ_LOGO_VECTORS.width / 2 / (tanHalfH * fillRatio);
    const distForHeight = RIVALZ_LOGO_VECTORS.height / 2 / (tanHalfV * 0.34);
    const baseZ = Math.max(distForWidth, distForHeight, 7.2);

    const heroInteract = THREE.MathUtils.smoothstep(introP, 0.82, 1.0);
    const introOffsetZ = (1 - THREE.MathUtils.smoothstep(introP, 0.2, 0.9)) * 0.75;

    const targetCamX = pointerRef.current.x * 0.22 * heroInteract;
    const targetCamY =
      (aspect < 0.75 ? 0.06 : 0.08) +
      pointerRef.current.y * 0.12 * heroInteract -
      scrollP * 0.25;
    const targetCamZ = baseZ + introOffsetZ + scrollP * 1.4;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4.2, dt);
    // Look below y=0 so the logo sits naturally in the upper-middle zone above the headline
    camera.lookAt(0, aspect < 0.75 ? -0.72 : -0.78, 0);

    const scrollAttenuation = 1 - scrollP * 0.55;
    if (keyLightRef.current) {
      const lightIn = THREE.MathUtils.smoothstep(introP, 0.3, 0.75);
      keyLightRef.current.intensity = 1.4 * lightIn * scrollAttenuation;
    }
    if (rimLightRef.current) {
      const rimIn = THREE.MathUtils.smoothstep(introP, 0.45, 0.85);
      rimLightRef.current.intensity = 6.5 * rimIn * scrollAttenuation;
    }
  });

  const isMinimal = quality === 'low' || quality === 'minimal';

  return (
    <>
      <StudioEnvironment />
      <color attach="background" args={['#08080B']} />
      <fog attach="fog" args={['#08080B', 11, 27]} />

      {/* Restrained moonlight sky ambient */}
      <hemisphereLight args={['#CBD4EA', '#08080B', 0.35]} />

      {/* Soft cool moonlight directional key light */}
      <directionalLight
        ref={keyLightRef}
        position={[5.5, 7.5, 5.0]}
        intensity={1.4}
        color="#E6ECF9"
        castShadow={quality === 'ultra' || quality === 'high'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />

      {/* Soft gentle frontal fill for readable logo colors */}
      <directionalLight
        position={[-2.0, 1.5, 6.0]}
        intensity={0.72}
        color="#F5F4F7"
      />

      {/* Controlled sweeping highlight light */}
      <pointLight
        ref={sweepLightRef}
        position={[0.6, 1.15, 4.0]}
        intensity={3.8}
        distance={12}
        color="#E6DDF5"
      />

      {/* Restrained violet back rim */}
      {!isMinimal && (
        <spotLight
          ref={rimLightRef}
          position={[-3.2, 2.8, -4.5]}
          angle={0.7}
          penumbra={0.95}
          intensity={6.5}
          color="#8B32E8"
        />
      )}

      <HeroEnvironment3D
        quality={quality}
        isMobile={isMobile}
        reducedMotion={reducedMotion}
        introProgressRef={introProgressRef}
        scrollProgressRef={scrollProgressRef}
        pointerRef={pointerRef}
      />

      <RivalzLogo3D
        quality={quality}
        reducedMotion={reducedMotion}
        pointerRef={pointerRef}
        scrollProgressRef={scrollProgressRef}
        introProgressRef={introProgressRef}
        hoveredRef={hoveredRef}
        sweepLightRef={sweepLightRef}
        onReady={onReady}
      />
    </>
  );
};

export const StaticLogoFallback: React.FC = () => (
  <div className="relative w-full h-full flex flex-col items-center justify-start pt-24 md:pt-28 bg-[#08080B] px-6 overflow-hidden">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse 60% 42% at 50% 28%, rgba(57, 16, 107, 0.34) 0%, rgba(17, 17, 22, 0.45) 45%, #08080B 82%)',
      }}
    />
    {/* Subtle stepped Minecraft mountain silhouette fallback */}
    <svg
      viewBox="0 0 1440 360"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-[46vh] opacity-75"
    >
      <path
        d="M0,360 L0,210 L110,210 L110,165 L210,165 L210,120 L310,120 L310,185 L430,185 L430,245 L560,245 L560,285 L880,285 L880,240 L1020,240 L1020,175 L1140,175 L1140,115 L1260,115 L1260,185 L1360,185 L1360,225 L1440,225 L1440,360 Z"
        fill="#111116"
      />
      <path
        d="M0,360 L0,260 L150,260 L150,220 L280,220 L280,270 L450,270 L450,310 L980,310 L980,265 L1160,265 L1160,215 L1310,215 L1310,265 L1440,265 L1440,360 Z"
        fill="#08080B"
      />
    </svg>
    <RivalzLogo
      size="hero"
      priority
      className="relative z-10 w-[min(70vw,360px)] md:w-[400px] h-auto"
    />
  </div>
);

export const HeroMonolithScene: React.FC<{
  externalScrollProgressRef?: React.MutableRefObject<number>;
  onSceneReady?: () => void;
}> = ({ externalScrollProgressRef, onSceneReady }) => {
  const { qualityLevel, profile, capabilities, isPageVisible } = usePerformance();
  const pointerRef = useRef<PointerState>({ x: 0, y: 0 });
  const internalScrollRef = useRef<number>(0);
  const scrollProgressRef = externalScrollProgressRef || internalScrollRef;
  const hoveredRef = useRef<boolean>(false);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    if (externalScrollProgressRef) return;
    const onScroll = () => {
      const vh = Math.max(1, window.innerHeight);
      internalScrollRef.current = THREE.MathUtils.clamp(window.scrollY / vh, 0, 1);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [externalScrollProgressRef]);

  useEffect(() => {
    if (capabilities.isTouchDevice) return;
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    const onWindowOut = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
      hoveredRef.current = false;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onWindowOut);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onWindowOut);
    };
  }, [capabilities.isTouchDevice]);

  useEffect(() => {
    if (qualityLevel === 'static' || !capabilities.webglSupported || contextLost) {
      onSceneReady?.();
    }
  }, [qualityLevel, capabilities.webglSupported, contextLost, onSceneReady]);

  if (qualityLevel === 'static' || !capabilities.webglSupported || contextLost) {
    return <StaticLogoFallback />;
  }

  return (
    <WebGLErrorBoundary fallback={<StaticLogoFallback />}>
      <div
        className="w-full h-full relative touch-pan-y"
        aria-hidden="true"
        onPointerEnter={() => {
          if (!capabilities.isTouchDevice) hoveredRef.current = true;
        }}
        onPointerLeave={() => {
          hoveredRef.current = false;
          if (capabilities.isTouchDevice) {
            pointerRef.current.x = 0;
            pointerRef.current.y = 0;
          }
        }}
        onPointerMove={(e) => {
          if (!capabilities.isTouchDevice) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
          const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
          pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
          pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
        }}
      >
        <Canvas
          dpr={profile.dpr}
          shadows={profile.shadows}
          frameloop={!isPageVisible ? 'never' : 'always'}
          camera={{ position: [0, 0.08, 10.5], fov: 36, near: 0.1, far: 65 }}
          gl={{
            antialias: profile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.NeutralToneMapping,
            toneMappingExposure: 0.96,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const handleLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            const handleRestored = () => {
              setContextLost(false);
            };
            canvas.addEventListener('webglcontextlost', handleLost, false);
            canvas.addEventListener('webglcontextrestored', handleRestored, false);
          }}
        >
          <StudioLogoRig
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            hoveredRef={hoveredRef}
            quality={qualityLevel}
            isMobile={capabilities.isMobileViewport}
            reducedMotion={capabilities.reducedMotion}
            onReady={onSceneReady}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};
