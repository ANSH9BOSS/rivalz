import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../../config/brand';
import { useAudio } from '../../engine/audio/AudioContext';
import { hapticFeedbackController } from '../../engine/interaction/HapticFeedbackController';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import { useIntro } from '../../engine/intro/IntroContext';
import { CinematicCameraDirector } from '../../engine/motion/CameraDirector';
import { globalMotionDirector } from '../../engine/motion/GlobalMotionDirector';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import {
  RivalzLogo3D,
  type LogoBoxBounds,
  type LogoDragControlState,
} from '../logo/RivalzLogo3D';
import type { ConceptId } from '../../types/brand';
import { HeroAtmosphericParticles } from './HeroAtmosphericParticles';
import {
  HERO_CONCEPT_LIGHTING,
  HERO_CONCEPT_ORDER,
  HeroConceptCarousel3D,
} from './HeroConceptCarousel3D';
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
  uniform float uConceptWeight;
  uniform vec3 uConceptGlow;
  uniform float uIntroP;
  uniform float uAwakeningBeam;
  uniform float uTime;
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
    vec3 activeGlow = mix(cPlum, uConceptGlow * 0.19, uConceptWeight);

    float introAmbient = smoothstep(0.04, 0.65, uIntroP);
    vec3 col = mix(cBlack, cVoid, vignette * 0.9 * mix(0.25, 1.0, introAmbient));
    col = mix(
      col,
      activeGlow,
      plumField *
        mix(0.14, 0.58 + uRimBoost * 0.28 + uConceptWeight * 0.22, introAmbient) *
        (1.0 - uScroll * 0.12)
    );

    // Stage 01 Awakening: thin luminous purple ray traveling across the darkness
    float beamFade = 1.0 - smoothstep(0.32, 0.68, uIntroP);
    if (beamFade > 0.002 && uAwakeningBeam > 0.002) {
      float waveOffset = sin(vUv.x * 14.0 + uTime * 2.2) * 0.0035 * beamFade;
      float beamHead = mix(-0.18, 1.18, clamp(uAwakeningBeam, 0.0, 1.0));
      float alongSpan = exp(-pow((vUv.x - beamHead) * 2.4, 2.0));
      float lineDist = abs((vUv.y - 0.5) + waveOffset);
      float razorCore = exp(-lineDist * 260.0) * alongSpan;
      float haloScatter = exp(-lineDist * 32.0) * alongSpan * 0.34;
      float opticalPulse = exp(-distCenter * distCenter * 6.5) * smoothstep(0.12, 0.6, uIntroP) * 0.28;

      vec3 beamViolet = vec3(0.608, 0.114, 0.961);
      vec3 beamCore = vec3(0.92, 0.78, 1.0);
      col += (beamViolet * (haloScatter + opticalPulse) + beamCore * razorCore * 0.75) * beamFade;
    }

    // Restrained selective bloom aura behind 3D logo during materialization
    float reconHalo = smoothstep(0.18, 0.55, uIntroP) * (1.0 - smoothstep(0.75, 1.0, uIntroP));
    if (reconHalo > 0.002) {
      float coreAura = exp(-distCenter * distCenter * 4.5);
      col += vec3(0.46, 0.14, 0.85) * coreAura * reconHalo * 0.22;
    }

    // Procedural subtle dithering breaks near-black 8-bit quantization banding
    float dither = (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col + dither, 1.0);
  }
`;

const HeroVoidBackdrop: React.FC<{
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
  introProgressRef: React.MutableRefObject<number>;
  awakeningBeamRef: React.MutableRefObject<number>;
  activeConceptIndex: number;
}> = ({
  pointerRef,
  timelineStateRef,
  introProgressRef,
  awakeningBeamRef,
  activeConceptIndex,
}) => {
  const { size } = useThree();
  const targetGlowRef = useRef(new THREE.Color(HERO_CONCEPT_LIGHTING.corrupted.accent));

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uPointer: { value: new THREE.Vector2(0, 0) },
          uScroll: { value: 0 },
          uRimBoost: { value: 0 },
          uAspect: { value: 1.77 },
          uConceptWeight: { value: 0 },
          uConceptGlow: { value: new THREE.Color(HERO_CONCEPT_LIGHTING.corrupted.accent) },
          uIntroP: { value: introProgressRef.current },
          uAwakeningBeam: { value: awakeningBeamRef.current },
          uTime: { value: 0 },
        },
        vertexShader: VOID_BACKDROP_VERTEX,
        fragmentShader: VOID_BACKDROP_FRAGMENT,
        depthWrite: false,
        depthTest: false,
      }),
    [introProgressRef, awakeningBeamRef],
  );

  useEffect(() => {
    const id = HERO_CONCEPT_ORDER[activeConceptIndex] ?? 'corrupted';
    targetGlowRef.current.set(HERO_CONCEPT_LIGHTING[id].accent);
  }, [activeConceptIndex]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const st = timelineStateRef.current;
    material.uniforms.uAspect.value = Math.max(0.45, size.width / Math.max(1, size.height));
    material.uniforms.uScroll.value = st.progress;
    material.uniforms.uRimBoost.value = st.logoRimIntensity - 1.0;
    material.uniforms.uIntroP.value = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    material.uniforms.uAwakeningBeam.value = THREE.MathUtils.clamp(
      awakeningBeamRef.current,
      0,
      1,
    );
    material.uniforms.uTime.value = state.clock.getElapsedTime();
    material.uniforms.uConceptWeight.value = THREE.MathUtils.damp(
      material.uniforms.uConceptWeight.value,
      st.conceptsOpacity,
      4.5,
      dt,
    );
    (material.uniforms.uConceptGlow.value as THREE.Color).lerp(
      targetGlowRef.current,
      1 - Math.exp(-5.0 * dt),
    );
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
  isSoftwareGl: boolean;
  reducedMotion: boolean;
  isMobileViewport: boolean;
  freezeTimeline: boolean;
  activeConceptIndex: number;
  conceptFloatRef: React.MutableRefObject<number>;
  onSelectConcept: (index: number) => void;
  onOpenActiveConcept?: (id: ConceptId) => void;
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
  isSoftwareGl,
  reducedMotion,
  isMobileViewport,
  freezeTimeline,
  activeConceptIndex,
  conceptFloatRef,
  onSelectConcept,
  onOpenActiveConcept,
  onTimelineFrame,
  onClickLogo,
  onReady,
}) => {
  const { camera, size, gl, scene } = useThree();
  const {
    introProgressRef,
    awakeningBeamRef,
    shaderSweepRef,
    heroEmergeRef,
    markSceneSubstage,
  } = useIntro();
  const baseRimColor = useMemo(() => new THREE.Color(HERO_COLORS.rivalzPurple), []);
  const conceptRimColor = useMemo(() => new THREE.Color(), []);

  const [atlas, setAtlas] = useState<HeroTypographyAtlas | null>(null);
  const [materialsReady, setMaterialsReady] = useState(false);
  const [shadersCompiled, setShadersCompiled] = useState(false);
  const readySignaledRef = useRef(false);
  const compiledDoneRef = useRef(false);

  const handleBoundsReady = useCallback((b: LogoBoxBounds) => {
    boundsRef.current = b;
  }, []);

  const handleMaterialsReady = useCallback(() => {
    setMaterialsReady(true);
    markSceneSubstage('materialsReady', true);
  }, [markSceneSubstage]);

  const dampedScrollRef = useRef<number>(targetScrollProgressRef.current);
  const timelineStateRef = useRef<HeroTimelineState>(
    computeHeroTimelineState(targetScrollProgressRef.current),
  );

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const rimLightRef = useRef<THREE.SpotLight>(null);
  const zoomCurrentRef = useRef(1);
  const cameraDirectorRef = useRef<CinematicCameraDirector | null>(null);
  const desiredCamPosRef = useRef(new THREE.Vector3(0, 0, 8));
  const desiredCamLookRef = useRef(new THREE.Vector3(0, 0, 0));
  if (!cameraDirectorRef.current) {
    cameraDirectorRef.current = new CinematicCameraDirector();
  }
  const boundsRef = useRef<LogoBoxBounds>({
    width: 5.5,
    height: 1.9,
    depth: 0.56,
    centerOffset: [0, 0, 0],
  });

  // React smoothly when leaving Homepage via route transitions
  useEffect(() => {
    const camDir = cameraDirectorRef.current;
    if (!camDir) return;
    return globalMotionDirector.subscribeSceneExit((impulse) => {
      camDir.triggerExitImpulse(
        impulse.directionX,
        impulse.directionY,
        impulse.directionZ,
        0.55,
      );
    });
  }, []);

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
      markSceneSubstage('atlasReady', true);
    });

    return () => {
      alive = false;
      localAtlas?.dispose();
    };
  }, [gl, markSceneSubstage]);

  // One-time safe shader precompilation once materials & atlas exist (bypassed on software GL / minimal)
  useEffect(() => {
    if (!atlas || !materialsReady || compiledDoneRef.current) return;

    const rafId = window.requestAnimationFrame(() => {
      if (compiledDoneRef.current) return;
      compiledDoneRef.current = true;
      if (!isSoftwareGl && quality !== 'minimal' && quality !== 'low') {
        try {
          gl.compile(scene, camera);
        } catch {
          // Graceful fallback: shaders will compile cleanly on first draw
        }
      }
      setShadersCompiled(true);
      markSceneSubstage('shadersCompiled', true);
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [atlas, materialsReady, isSoftwareGl, quality, gl, scene, camera, markSceneSubstage]);

  useEffect(() => {
    if (atlas && materialsReady && shadersCompiled && !readySignaledRef.current) {
      readySignaledRef.current = true;
      onReady?.();
    }
  }, [atlas, materialsReady, shadersCompiled, onReady]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const scrollDt = Math.min(delta, 0.16);
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);

    // Stage 04: drive curved typography & shard emergence cleanly from intro completion
    heroEmergeRef.current = THREE.MathUtils.smoothstep(introP, 0.78, 0.99);

    if (!freezeTimeline) {
      if (reducedMotion) {
        dampedScrollRef.current = targetScrollProgressRef.current;
      } else {
        dampedScrollRef.current = updateDampedScroll(
          dampedScrollRef.current,
          targetScrollProgressRef.current,
          scrollDt,
          10.5,
        );
        if (Math.abs(targetScrollProgressRef.current - dampedScrollRef.current) < 0.002) {
          dampedScrollRef.current = targetScrollProgressRef.current;
        }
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

    // Subtle pointer camera parallax during loading (non-mobile), full interactive freedom once Stage 04 finishes
    const interact = isMobileViewport
      ? THREE.MathUtils.smoothstep(introP, 0.85, 1.0)
      : THREE.MathUtils.lerp(0.28, 1.0, THREE.MathUtils.smoothstep(introP, 0.7, 1.0)) *
        THREE.MathUtils.smoothstep(introP, 0.12, 0.45);
    // Stage 01-04 smooth camera approach toward the emblem
    const introOffsetZ = (1 - THREE.MathUtils.smoothstep(introP, 0.04, 0.9)) * 2.15;
    const targetZ = Math.max(5.0, (baseDist + introOffsetZ) / zoomCurrentRef.current);
    const targetCamX =
      pointerRef.current.x * 0.12 * interact +
      st.cameraYawBias * (isMobileViewport ? 0.35 : 1.0);
    const targetCamY = pointerRef.current.y * 0.08 * interact;

    desiredCamPosRef.current.set(targetCamX, targetCamY, targetZ);
    desiredCamLookRef.current.set(0, 0, 0);

    cameraDirectorRef.current?.stepCameraRig(
      camera,
      dt,
      {
        position: desiredCamPosRef.current,
        lookAt: desiredCamLookRef.current,
        bankRadians: -st.cameraYawBias * 0.012,
        positionLambda: 5.4,
        orientationLambda: 6.4,
      },
      reducedMotion,
    );

    const surfaceLum = THREE.MathUtils.smoothstep(introP, 0.14, 0.88);
    const rimEnergy = st.logoRimIntensity;

    if (keyLightRef.current) {
      keyLightRef.current.intensity = 1.55 * surfaceLum;
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = 6.2 * THREE.MathUtils.smoothstep(introP, 0.05, 0.75) * rimEnergy;
      const activeId = HERO_CONCEPT_ORDER[activeConceptIndex] ?? 'corrupted';
      conceptRimColor.set(HERO_CONCEPT_LIGHTING[activeId].accent);
      rimLightRef.current.color.copy(baseRimColor).lerp(conceptRimColor, st.conceptsOpacity);
    }
  });

  const isMinimal = quality === 'low' || quality === 'minimal';

  return (
    <>
      <HeroVoidBackdrop
        pointerRef={pointerRef}
        timelineStateRef={timelineStateRef}
        introProgressRef={introProgressRef}
        awakeningBeamRef={awakeningBeamRef}
        activeConceptIndex={activeConceptIndex}
      />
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
        introProgressRef={introProgressRef}
        reducedMotion={reducedMotion}
        isLightweight={isMinimal}
      />

      {/* Curved cylindrical 56-segment ribbon typography emerging behind logo in Stage 04 */}
      <HeroCurvedRibbonField
        atlas={atlas}
        timelineStateRef={timelineStateRef}
        heroEmergeRef={heroEmergeRef}
        isMobileViewport={isMobileViewport}
      />

      {/* Persistent Official 3D Rivalz SMP Logo in Opaque Foreground */}
      <RivalzLogo3D
        quality={quality}
        reducedMotion={reducedMotion}
        pointerRef={pointerRef}
        scrollProgressRef={targetScrollProgressRef}
        introProgressRef={introProgressRef}
        shaderSweepRef={shaderSweepRef}
        hoveredRef={hoveredRef}
        dragRef={dragRef}
        separatePulseRef={separatePulseRef}
        heroTimelineRef={timelineStateRef}
        isMobileViewport={isMobileViewport}
        sweepLightRef={sweepLightRef}
        onBoundsReady={handleBoundsReady}
        onMaterialsReady={handleMaterialsReady}
        onClickLogo={onClickLogo}
      />

      {/* Sequence 03: Interactive 3D Spatial Concept Exhibition Carousel */}
      <HeroConceptCarousel3D
        timelineStateRef={timelineStateRef}
        activeConceptIndex={activeConceptIndex}
        conceptFloatRef={conceptFloatRef}
        pointerRef={pointerRef}
        isMobileViewport={isMobileViewport}
        reducedMotion={reducedMotion}
        onSelectConcept={onSelectConcept}
        onOpenActiveConcept={onOpenActiveConcept}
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
  activeConceptIndex?: number;
  conceptFloatRef?: React.MutableRefObject<number>;
  onSelectConcept?: (index: number) => void;
  onOpenActiveConcept?: (id: ConceptId) => void;
  onTimelineFrame?: (state: HeroTimelineState) => void;
  onSceneReady?: () => void;
}

export const RivalzHeroLogoScene: React.FC<RivalzHeroLogoSceneProps> = ({
  pointerRef,
  externalScrollProgressRef,
  freezeTimeline = false,
  activeConceptIndex = 0,
  conceptFloatRef: externalConceptFloatRef,
  onSelectConcept,
  onOpenActiveConcept,
  onTimelineFrame,
  onSceneReady,
}) => {
  const { qualityLevel, profile, capabilities, isPageVisible } = usePerformance();
  const { setWebglContextLost, markSceneSubstage } = useIntro();
  const { playSfx } = useAudio();
  const internalScrollRef = useRef<number>(0);
  const targetScrollProgressRef = externalScrollProgressRef || internalScrollRef;
  const hoveredRef = useRef<boolean>(false);
  const separatePulseRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const fallbackConceptFloatRef = useRef<number>(0);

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
      markSceneSubstage('materialsReady', true);
      markSceneSubstage('shadersCompiled', true);
      markSceneSubstage('atlasReady', true);
      onSceneReady?.();
    }
  }, [qualityLevel, capabilities.webglSupported, contextLost, markSceneSubstage, onSceneReady]);

  if (qualityLevel === 'static' || !capabilities.webglSupported || contextLost) {
    return <StaticLogoHeroFallback />;
  }

  const handleClickLogo = () => {
    if (dragRef.current.movedDistance > 7) return;
    playSfx('logo-pulse');
    hapticFeedbackController.triggerHaptic('tap');
    separatePulseRef.current = capabilities.reducedMotion ? 0 : 0.72;
  };

  const resolvedConceptFloatRef = externalConceptFloatRef ?? fallbackConceptFloatRef;
  const resolvedSelectConcept = onSelectConcept ?? (() => {});

  return (
    <WebGLErrorBoundary fallback={<StaticLogoHeroFallback />}>
      <div
        ref={containerRef}
        className={`relative w-full h-full select-none touch-pan-y ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        data-cursor="logo-interaction"
        role="region"
        aria-label={`Interactive 3D ${BRAND_CONFIG.name} emblem`}
        onPointerEnter={() => {
          if (!capabilities.isTouchDevice) hoveredRef.current = true;
        }}
        onPointerLeave={() => {
          hoveredRef.current = false;
          dragRef.current.dragging = false;
          setIsDragging(false);
          interactionBus.clearTransientIfSource('hero-logo-drag');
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
          if (!capabilities.isTouchDevice) {
            interactionBus.setTransientInteraction({
              mode: 'model-rotation',
              source: 'hero-logo-drag',
            });
          }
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
          interactionBus.clearTransientIfSource('hero-logo-drag');
        }}
        onPointerCancel={(e) => {
          activePointersRef.current.delete(e.pointerId);
          dragRef.current.dragging = false;
          setIsDragging(false);
          interactionBus.clearTransientIfSource('hero-logo-drag');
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
          camera={{ position: [0, 0.04, 12.6], fov: 34, near: 0.1, far: 50 }}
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
              setWebglContextLost(true);
            };
            const handleRestored = () => {
              setContextLost(false);
              setWebglContextLost(false);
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
            isSoftwareGl={capabilities.isSoftwareGl}
            reducedMotion={capabilities.reducedMotion}
            isMobileViewport={capabilities.isMobileViewport}
            freezeTimeline={freezeTimeline}
            activeConceptIndex={activeConceptIndex}
            conceptFloatRef={resolvedConceptFloatRef}
            onSelectConcept={resolvedSelectConcept}
            onOpenActiveConcept={onOpenActiveConcept}
            onTimelineFrame={onTimelineFrame}
            onClickLogo={handleClickLogo}
            onReady={onSceneReady}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};
