import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { HeroAtmosphericParticles } from './HeroAtmosphericParticles';
import { HeroCurvedRibbonField } from './HeroCurvedRibbonMesh';
import {
  buildHeroTypographyAtlas,
  waitForAntonFont,
  type HeroTypographyAtlas,
} from './HeroTypographyAtlas';
import {
  HERO_COLORS,
  computeHeroTimelineState,
  updateDampedScroll,
  type HeroTimelineState,
} from './heroTimelineConfig';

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

const VOID_BACKDROP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy * 2.0, 0.9999, 1.0);
  }
`;

const VOID_BACKDROP_FRAGMENT = /* glsl */ `
  uniform vec2 uPointer;
  uniform float uScroll;
  uniform float uRimBoost;
  uniform float uAspect;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 centered = (vUv - 0.5) * vec2(max(0.5, uAspect), 1.0);
    vec2 focus = vec2(uPointer.x * 0.14, uPointer.y * 0.1) * vec2(max(0.5, uAspect), 1.0);

    float distCenter = length(centered - focus * 0.5);
    float plumField = exp(-distCenter * distCenter * 2.8);
    float vignette = smoothstep(1.32, 0.25, length(centered));

    vec3 cBlack = vec3(0.0196, 0.0196, 0.0275); // #050507
    vec3 cVoid  = vec3(0.0431, 0.0353, 0.0627); // #0B0910
    vec3 cPlum  = vec3(0.0902, 0.0431, 0.1490); // #170B26

    vec3 col = mix(cBlack, cVoid, vignette * 0.9);
    col = mix(col, cPlum, plumField * (0.58 + uRimBoost * 0.28) * (1.0 - uScroll * 0.18));

    // Procedural subtle dithering breaks near-black 8-bit quantization banding
    float dither = (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col + dither, 1.0);
  }
`;

const HeroVoidBackdrop: React.FC<{
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
}> = ({ pointerRef, timelineStateRef }) => {
  const { size } = useThree();

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uPointer: { value: new THREE.Vector2(0, 0) },
          uScroll: { value: 0 },
          uRimBoost: { value: 0 },
          uAspect: { value: 1.77 },
        },
        vertexShader: VOID_BACKDROP_VERTEX,
        fragmentShader: VOID_BACKDROP_FRAGMENT,
        depthWrite: false,
        depthTest: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const st = timelineStateRef.current;
    material.uniforms.uAspect.value = Math.max(0.45, size.width / Math.max(1, size.height));
    material.uniforms.uScroll.value = st.progress;
    material.uniforms.uRimBoost.value = st.logoRimIntensity - 1.0;
    material.uniforms.uPointer.value.x = THREE.MathUtils.damp(
      material.uniforms.uPointer.value.x,
      pointerRef.current.x,
      4.5,
      dt,
    );
    material.uniforms.uPointer.value.y = THREE.MathUtils.damp(
      material.uniforms.uPointer.value.y,
      pointerRef.current.y,
      4.5,
      dt,
    );
  });

  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
};

interface HeroSceneCoreProps {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  targetScrollProgressRef: React.MutableRefObject<number>;
  hoveredRef: React.MutableRefObject<boolean>;
  dragRef: React.MutableRefObject<ExtendedDragState>;
  separatePulseRef: React.MutableRefObject<number>;
  quality: ReturnType<typeof usePerformance>['qualityLevel'];
  reducedMotion: boolean;
  isMobileViewport: boolean;
  freezeTimeline: boolean;
  onTimelineFrame?: (state: HeroTimelineState) => void;
  onClickLogo: () => void;
  onReady?: () => void;
}

const HeroSceneCore: React.FC<HeroSceneCoreProps> = ({
  pointerRef,
  targetScrollProgressRef,
  hoveredRef,
  dragRef,
  separatePulseRef,
  quality,
  reducedMotion,
  isMobileViewport,
  freezeTimeline,
  onTimelineFrame,
  onClickLogo,
  onReady,
}) => {
  const { camera, size, gl } = useThree();
  const { introProgressRef } = useIntro();

  const [atlas, setAtlas] = useState<HeroTypographyAtlas | null>(null);
  const dampedScrollRef = useRef<number>(targetScrollProgressRef.current);
  const timelineStateRef = useRef<HeroTimelineState>(
    computeHeroTimelineState(targetScrollProgressRef.current),
  );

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

  // Load Anton webfont cleanly before building the GPU 4096px typography texture atlas
  useEffect(() => {
    let alive = true;
    let localAtlas: HeroTypographyAtlas | null = null;

    void waitForAntonFont().then(() => {
      if (!alive) return;
      const maxTex = gl.capabilities.maxTextureSize || 4096;
      const maxAniso = gl.capabilities.getMaxAnisotropy() || 4;
      localAtlas = buildHeroTypographyAtlas(maxTex, maxAniso);
      setAtlas(localAtlas);
    });

    return () => {
      alive = false;
      localAtlas?.dispose();
    };
  }, [gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);

    if (!freezeTimeline) {
      if (reducedMotion) {
        dampedScrollRef.current = targetScrollProgressRef.current;
      } else {
        dampedScrollRef.current = updateDampedScroll(
          dampedScrollRef.current,
          targetScrollProgressRef.current,
          dt,
          6.32,
        );
      }
      timelineStateRef.current = computeHeroTimelineState(dampedScrollRef.current);
      onTimelineFrame?.(timelineStateRef.current);
    }

    const st = timelineStateRef.current;
    const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
    const vFovRad = THREE.MathUtils.degToRad(34);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * aspect;

    // Target 42-46% viewport width on desktop initially; responsive headroom on smaller viewports
    const fillRatioW = aspect < 0.85 ? 0.72 : aspect < 1.35 ? 0.54 : 0.44;
    const fillRatioH = aspect < 0.85 ? 0.54 : 0.56;
    const { width, height, depth } = boundsRef.current;
    const distW = width / 2 / (tanHalfH * fillRatioW) + depth * 0.5;
    const distH = height / 2 / (tanHalfV * fillRatioH) + depth * 0.5;
    const baseDist = Math.max(distW, distH, 7.2);

    zoomCurrentRef.current = THREE.MathUtils.damp(
      zoomCurrentRef.current,
      dragRef.current.zoomScale,
      6.0,
      dt,
    );

    const interact = THREE.MathUtils.smoothstep(introP, 0.78, 1.0);
    const introOffsetZ = (1 - THREE.MathUtils.smoothstep(introP, 0.16, 0.85)) * 0.85;
    const targetZ = Math.max(5.0, (baseDist + introOffsetZ) / zoomCurrentRef.current);

    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      pointerRef.current.x * 0.12 * interact,
      4.8,
      dt,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      pointerRef.current.y * 0.08 * interact,
      4.8,
      dt,
    );
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 4.8, dt);
    camera.lookAt(0, 0, 0);

    const surfaceLum = THREE.MathUtils.smoothstep(introP, 0.5, 0.9);
    const rimEnergy = st.logoRimIntensity;

    if (keyLightRef.current) {
      keyLightRef.current.intensity = 1.55 * surfaceLum;
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = 5.8 * surfaceLum * rimEnergy;
    }
  });

  const isMinimal = quality === 'low' || quality === 'minimal';

  return (
    <>
      <HeroVoidBackdrop pointerRef={pointerRef} timelineStateRef={timelineStateRef} />
      <StudioEnvironment />

      {/* Cool studio atmospheric fill + obsidian contrast key & violet rim */}
      <hemisphereLight args={['#E0DCF4', HERO_COLORS.obsidianBlack, 0.44]} />

      <directionalLight
        ref={keyLightRef}
        position={[4.8, 6.8, 5.4]}
        intensity={1.55}
        color="#F4F2FA"
        castShadow={quality === 'ultra' || quality === 'high'}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
      />

      <directionalLight position={[-3.2, 1.4, 5.5]} intensity={0.72} color="#EFEBF9" />

      <pointLight
        ref={sweepLightRef}
        position={[0.3, 1.05, 4.2]}
        intensity={3.5}
        distance={11}
        color="#F3EAFF"
      />

      {!isMinimal && (
        <spotLight
          ref={rimLightRef}
          position={[0, 2.5, -5.0]}
          angle={0.85}
          penumbra={0.9}
          intensity={5.8}
          color={HERO_COLORS.rivalzPurple}
        />
      )}

      {/* Atmospheric particles & subtle Minecraft obsidian fragments behind foreground logo */}
      <HeroAtmosphericParticles
        timelineStateRef={timelineStateRef}
        reducedMotion={reducedMotion}
        isLightweight={isMinimal}
      />

      {/* Curved cylindrical 56-segment ribbon typography rendered strictly behind logo silhouette */}
      <HeroCurvedRibbonField
        atlas={atlas}
        timelineStateRef={timelineStateRef}
        isMobileViewport={isMobileViewport}
      />

      {/* Persistent Official 3D Rivalz SMP Logo in Opaque Foreground */}
      <RivalzLogo3D
        quality={quality}
        reducedMotion={reducedMotion}
        pointerRef={pointerRef}
        scrollProgressRef={targetScrollProgressRef}
        introProgressRef={introProgressRef}
        hoveredRef={hoveredRef}
        dragRef={dragRef}
        separatePulseRef={separatePulseRef}
        heroTimelineRef={timelineStateRef}
        isMobileViewport={isMobileViewport}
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
  <div className="relative w-full h-full flex items-center justify-center px-6 bg-[#050507]">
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
  freezeTimeline?: boolean;
  onTimelineFrame?: (state: HeroTimelineState) => void;
  onSceneReady?: () => void;
}

export const RivalzHeroLogoScene: React.FC<RivalzHeroLogoSceneProps> = ({
  pointerRef,
  externalScrollProgressRef,
  freezeTimeline = false,
  onTimelineFrame,
  onSceneReady,
}) => {
  const { qualityLevel, profile, capabilities, isPageVisible } = usePerformance();
  const { playSfx } = useAudio();
  const internalScrollRef = useRef<number>(0);
  const targetScrollProgressRef = externalScrollProgressRef || internalScrollRef;
  const hoveredRef = useRef<boolean>(false);
  const separatePulseRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const [contextLost, setContextLost] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [inViewport, setInViewport] = useState(true);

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

  // Suspend WebGL render loop cleanly when scrolled below the sticky hero container
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setInViewport(entries[0].isIntersecting);
        }
      },
      { threshold: 0.02 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
        ref={containerRef}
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
          // Only intercept intentional pinch/ctrl zoom so page scroll stays 100% smooth
          if (!e.ctrlKey && !e.altKey) return;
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
          dpr={Math.min(profile.dpr, 2)}
          shadows={profile.shadows}
          frameloop={!isPageVisible || !inViewport ? 'never' : 'always'}
          camera={{ position: [0, 0.04, 10.6], fov: 34, near: 0.1, far: 50 }}
          gl={{
            alpha: false,
            antialias: profile.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.04,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            gl.setClearColor(new THREE.Color(HERO_COLORS.obsidianBlack), 1);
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
          <HeroSceneCore
            pointerRef={pointerRef}
            targetScrollProgressRef={targetScrollProgressRef}
            hoveredRef={hoveredRef}
            dragRef={dragRef}
            separatePulseRef={separatePulseRef}
            quality={qualityLevel}
            reducedMotion={capabilities.reducedMotion}
            isMobileViewport={capabilities.isMobileViewport}
            freezeTimeline={freezeTimeline}
            onTimelineFrame={onTimelineFrame}
            onClickLogo={handleClickLogo}
            onReady={onSceneReady}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};
