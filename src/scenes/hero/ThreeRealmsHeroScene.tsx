import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAND_CONFIG } from '../../config/brand';
import { THREE_REALMS_BACKDROPS } from '../../config/realmsAssets';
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
import {
  createCelestialBeamMaterial,
  createCloudWispMaterial,
  createEmberParticleMaterial,
  createHeatDistortionMaterial,
  createPanoramicRealmsMaterial,
  createPortalAuraMaterial,
} from '../realms/realmShaders';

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

const BACKDROP_Z = -9.5;

function createFallbackTexture(): THREE.DataTexture {
  const data = new Uint8Array([8, 7, 11, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure GLSL living Three Realms atmospheric stage:
 * 1) High-detail panoramic backdrop with depth-weighted parallax, portal shimmer, magma heat distortion & wet-stone reflections
 * 2) Multi-depth drifting atmospheric cloud wisps
 * 3) Celestial moonlight shaft over central royal citadel
 * 4) Localized left purple portal glow + right volcanic heat plume + GPU rising ember sparks
 * ZERO primitive/low-poly 3D environmental models.
 */
const LivingThreeRealmsAtmosphere: React.FC<{
  isPortrait: boolean;
  isMinimal: boolean;
  quality: QualityLevel;
  profile: QualityProfile;
  reducedMotion: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  scrollProgressRef: React.MutableRefObject<number>;
  introProgressRef: React.MutableRefObject<number>;
  corruptedHoverRef: React.MutableRefObject<number>;
  rankedHoverRef: React.MutableRefObject<number>;
  weaponsHoverRef: React.MutableRefObject<number>;
  flightRealmRef: React.MutableRefObject<ConceptId | null>;
  onBackdropReady: () => void;
}> = ({
  isPortrait,
  isMinimal,
  quality,
  profile,
  reducedMotion,
  pointerRef,
  scrollProgressRef,
  introProgressRef,
  corruptedHoverRef,
  rankedHoverRef,
  weaponsHoverRef,
  flightRealmRef,
  onBackdropReady,
}) => {
  const { camera, size, gl } = useThree();

  const backdropMeshRef = useRef<THREE.Mesh>(null);
  const cloudARef = useRef<THREE.Mesh>(null);
  const cloudBRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const portalAuraRef = useRef<THREE.Mesh>(null);
  const heatPlumeRef = useRef<THREE.Mesh>(null);

  const fallbackTex = useMemo(() => createFallbackTexture(), []);
  const backdropMat = useMemo(
    () => createPanoramicRealmsMaterial(fallbackTex),
    [fallbackTex],
  );
  const cloudAMat = useMemo(() => createCloudWispMaterial('#BAC4DF'), []);
  const cloudBMat = useMemo(() => createCloudWispMaterial('#8A7AA8'), []);
  const celestialMat = useMemo(() => createCelestialBeamMaterial(), []);
  const portalAuraMat = useMemo(() => createPortalAuraMaterial(), []);
  const heatPlumeMat = useMemo(() => createHeatDistortionMaterial(), []);
  const emberMat = useMemo(() => createEmberParticleMaterial(), []);

  const emberCount = useMemo(() => {
    if (isMinimal) return 18;
    if (quality === 'ultra') return 56;
    if (quality === 'high') return 40;
    return 28;
  }, [isMinimal, quality]);

  const emberGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(emberCount * 3);
    const seeds = new Float32Array(emberCount);
    const sizes = new Float32Array(emberCount);

    let seedState = 94713;
    const nextRand = () => {
      seedState = (seedState * 48271) % 2147483647;
      return (seedState - 1) / 2147483646;
    };

    for (let i = 0; i < emberCount; i++) {
      const spreadX = isPortrait ? 1.4 + nextRand() * 2.8 : 3.2 + nextRand() * 4.4;
      const baseY = isPortrait ? -2.9 + nextRand() * 1.4 : -2.6 + nextRand() * 1.6;
      const baseZ = -4.9 + nextRand() * 2.1;

      positions[i * 3] = spreadX;
      positions[i * 3 + 1] = baseY;
      positions[i * 3 + 2] = baseZ;
      seeds[i] = nextRand();
      sizes[i] = 1.6 + nextRand() * 2.4;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, [emberCount, isPortrait]);

  const maxAniso = useMemo(
    () => Math.min(gl.capabilities.getMaxAnisotropy(), profile.anisotropy),
    [gl, profile.anisotropy],
  );

  // Load crisp Three Realms panoramic artwork with mipmaps & max anisotropy
  useEffect(() => {
    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const src = isPortrait
      ? THREE_REALMS_BACKDROPS.mobile
      : THREE_REALMS_BACKDROPS.desktop;

    const loader = new THREE.TextureLoader();
    loader.load(
      src,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;

        loadedTex = tex;
        const img = tex.image as { width?: number; height?: number } | undefined;
        const w = Math.max(1, img?.width || (isPortrait ? 768 : 1376));
        const h = Math.max(1, img?.height || (isPortrait ? 1376 : 768));

        backdropMat.uniforms.uMap.value = tex;
        backdropMat.uniforms.uHasMap.value = 1;
        backdropMat.uniforms.uTexAspect.value = w / h;
        backdropMat.uniforms.uTexelSize.value.set(1 / w, 1 / h);
        backdropMat.uniforms.uIsPortrait.value = isPortrait ? 1 : 0;
        onBackdropReady();
      },
      undefined,
      () => {
        if (!cancelled) {
          onBackdropReady();
        }
      },
    );

    return () => {
      cancelled = true;
      backdropMat.uniforms.uMap.value = fallbackTex;
      backdropMat.uniforms.uHasMap.value = 0;
      loadedTex?.dispose();
    };
  }, [isPortrait, maxAniso, backdropMat, fallbackTex, onBackdropReady]);

  useEffect(() => {
    return () => {
      fallbackTex.dispose();
      backdropMat.dispose();
      cloudAMat.dispose();
      cloudBMat.dispose();
      celestialMat.dispose();
      portalAuraMat.dispose();
      heatPlumeMat.dispose();
      emberMat.dispose();
      emberGeo.dispose();
    };
  }, [
    fallbackTex,
    backdropMat,
    cloudAMat,
    cloudBMat,
    celestialMat,
    portalAuraMat,
    heatPlumeMat,
    emberMat,
    emberGeo,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const aspect = Math.max(0.45, size.width / Math.max(1, size.height));

    // Size panoramic backdrop accurately to current camera frustum with parallax overscan
    const distToBackdrop = Math.max(4, camera.position.z - BACKDROP_Z);
    const fovRad = THREE.MathUtils.degToRad(38);
    const visibleH = 2 * Math.tan(fovRad / 2) * distToBackdrop;
    const visibleW = visibleH * aspect;
    const overscan = 1.18;

    if (backdropMeshRef.current) {
      backdropMeshRef.current.scale.set(
        visibleW * overscan,
        visibleH * overscan,
        1,
      );
      backdropMeshRef.current.position.set(
        camera.position.x * 0.42,
        camera.position.y * 0.36,
        BACKDROP_Z,
      );
    }

    backdropMat.uniforms.uTime.value = t;
    backdropMat.uniforms.uIntro.value = introP;
    backdropMat.uniforms.uPlaneAspect.value = aspect;
    backdropMat.uniforms.uIsPortrait.value = isPortrait ? 1 : 0;
    backdropMat.uniforms.uPointer.value.set(
      pointerRef.current.x,
      pointerRef.current.y,
    );
    backdropMat.uniforms.uScroll.value = scrollP;
    backdropMat.uniforms.uCorruptedHover.value = corruptedHoverRef.current;
    backdropMat.uniforms.uRankedHover.value = rankedHoverRef.current;
    backdropMat.uniforms.uWeaponsHover.value = weaponsHoverRef.current;

    const flightTarget =
      flightRealmRef.current === 'corrupted'
        ? -1
        : flightRealmRef.current === 'weapons'
          ? 1
          : 0;
    backdropMat.uniforms.uFlightSide.value = THREE.MathUtils.damp(
      backdropMat.uniforms.uFlightSide.value,
      flightTarget,
      4.5,
      dt,
    );

    const introFade = THREE.MathUtils.smoothstep(introP, 0.14, 0.82);
    const scrollFade = 1 - scrollP * 0.55;
    const fxIntensity = introFade * scrollFade;

    cloudAMat.uniforms.uTime.value = t;
    cloudAMat.uniforms.uOpacity.value = (isMinimal ? 0.08 : 0.15) * fxIntensity;

    cloudBMat.uniforms.uTime.value = t + 14.0;
    cloudBMat.uniforms.uSpeed.value = 0.022;
    cloudBMat.uniforms.uOpacity.value = (isMinimal ? 0.06 : 0.12) * fxIntensity;

    celestialMat.uniforms.uTime.value = t;
    celestialMat.uniforms.uIntensity.value = fxIntensity;
    celestialMat.uniforms.uHover.value = rankedHoverRef.current;

    portalAuraMat.uniforms.uTime.value = t;
    portalAuraMat.uniforms.uIntensity.value = fxIntensity;
    portalAuraMat.uniforms.uHover.value = corruptedHoverRef.current;

    heatPlumeMat.uniforms.uTime.value = t;
    heatPlumeMat.uniforms.uIntensity.value = fxIntensity;
    heatPlumeMat.uniforms.uHover.value = weaponsHoverRef.current;

    emberMat.uniforms.uTime.value = t;
    emberMat.uniforms.uIntensity.value = fxIntensity;
    emberMat.uniforms.uHover.value = weaponsHoverRef.current;
    emberMat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);

    // Subtle multi-depth pointer drift on floating FX layers
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;
    if (cloudARef.current) {
      cloudARef.current.position.x = -px * 0.28 + Math.sin(t * 0.07) * 0.35;
      cloudARef.current.position.y = (isPortrait ? 3.8 : 3.2) - py * 0.12;
    }
    if (cloudBRef.current) {
      cloudBRef.current.position.x = px * 0.18 + Math.cos(t * 0.05) * 0.3;
      cloudBRef.current.position.y = (isPortrait ? 3.2 : 2.65) - py * 0.09;
    }
    if (beamRef.current) {
      beamRef.current.position.x = (isPortrait ? 0.65 : 0) - px * 0.15;
    }
    if (portalAuraRef.current) {
      portalAuraRef.current.position.x = (isPortrait ? -2.4 : -5.55) - px * 0.18;
    }
    if (heatPlumeRef.current) {
      heatPlumeRef.current.position.x = (isPortrait ? 2.1 : 5.3) - px * 0.18;
    }
  });

  return (
    <>
      {/* 1. Primary Three Realms living panoramic backdrop */}
      <mesh
        ref={backdropMeshRef}
        position={[0, 0, BACKDROP_Z]}
        material={backdropMat}
        frustumCulled={false}
        renderOrder={-10}
      >
        <planeGeometry args={[1, 1]} />
      </mesh>

      {/* 2. Drifting atmospheric storm cloud wisps at separate depth planes */}
      <mesh
        ref={cloudARef}
        position={[0, isPortrait ? 3.8 : 3.2, -7.8]}
        material={cloudAMat}
        frustumCulled={false}
        renderOrder={-8}
      >
        <planeGeometry args={[isPortrait ? 11 : 19, 4.2]} />
      </mesh>
      {!isMinimal && (
        <mesh
          ref={cloudBRef}
          position={[0, isPortrait ? 3.2 : 2.65, -6.8]}
          material={cloudBMat}
          frustumCulled={false}
          renderOrder={-7}
        >
          <planeGeometry args={[isPortrait ? 10 : 17, 3.6]} />
        </mesh>
      )}

      {/* 3. Animated celestial light beam descending from parted clouds */}
      <mesh
        ref={beamRef}
        position={[isPortrait ? 0.65 : 0, 1.35, -6.2]}
        rotation={[0, 0, isPortrait ? -0.22 : -0.04]}
        material={celestialMat}
        frustumCulled={false}
        renderOrder={-6}
      >
        <planeGeometry args={[isPortrait ? 4.4 : 6.4, 9.2]} />
      </mesh>

      {/* 4. Left Corrupted portal violet atmospheric halo */}
      <mesh
        ref={portalAuraRef}
        position={[isPortrait ? -2.4 : -5.55, 0.15, -5.6]}
        material={portalAuraMat}
        frustumCulled={false}
        renderOrder={-5}
      >
        <planeGeometry args={[isPortrait ? 3.8 : 5.6, isPortrait ? 4.6 : 6.2]} />
      </mesh>

      {/* 5. Right Weapons volcanic heat distortion shimmer + GPU rising ember sparks */}
      {!isMinimal && (
        <mesh
          ref={heatPlumeRef}
          position={[isPortrait ? 2.1 : 5.3, -0.35, -5.2]}
          material={heatPlumeMat}
          frustumCulled={false}
          renderOrder={-4}
        >
          <planeGeometry args={[isPortrait ? 3.2 : 4.8, 4.8]} />
        </mesh>
      )}

      <points
        geometry={emberGeo}
        material={emberMat}
        frustumCulled={false}
        renderOrder={-3}
      />
    </>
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
  isPortrait: boolean;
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
  isPortrait,
  reducedMotion,
  onClickLogo,
  onReady,
}) => {
  const { camera, size } = useThree();
  const { introProgressRef } = useIntro();

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const sweepLightRef = useRef<THREE.PointLight>(null);
  const violetRimRef = useRef<THREE.PointLight>(null);
  const celestialRimRef = useRef<THREE.PointLight>(null);
  const volcanicRimRef = useRef<THREE.PointLight>(null);
  const logoGroupRef = useRef<THREE.Group>(null);

  const zoomCurrentRef = useRef(1);
  const lookAtTargetRef = useRef(new THREE.Vector3(0, 0.25, -2.5));

  const corruptedHoverRef = useRef(0);
  const rankedHoverRef = useRef(0);
  const weaponsHoverRef = useRef(0);

  const backdropReadyRef = useRef(false);
  const logoReadyRef = useRef(false);
  const readyFiredRef = useRef(false);

  const checkAllReady = () => {
    if (readyFiredRef.current) return;
    if (backdropReadyRef.current && logoReadyRef.current) {
      readyFiredRef.current = true;
      onReady?.();
    }
  };

  const boundsRef = useRef<LogoBoxBounds>({
    width: 5.5,
    height: 1.9,
    depth: 0.56,
    centerOffset: [0, 0, 0],
  });

  const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
  const isMinimal = quality === 'low' || quality === 'minimal';

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = reducedMotion ? 0 : state.clock.getElapsedTime();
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

    let targetCamX = pointerRef.current.x * 0.24 * interact;
    let targetCamY = 0.22 + pointerRef.current.y * 0.12 * interact - scrollP * 0.18;
    let targetCamZ = Math.max(
      5.8,
      (baseDist + introOffsetZ + scrollP * 1.9) / zoomCurrentRef.current,
    );

    let lookX =
      (weaponsHoverRef.current - corruptedHoverRef.current) * 0.45 * interact;
    let lookY = 0.2 + rankedHoverRef.current * 0.24 * interact - scrollP * 0.14;
    let lookZ = -2.4;

    if (activeFlight === 'corrupted') {
      targetCamX = -2.45;
      targetCamY = 0.34;
      targetCamZ = 2.6;
      lookX = -3.85;
      lookY = 0.22;
      lookZ = -6.5;
    } else if (activeFlight === 'ranked') {
      targetCamX = 0;
      targetCamY = 0.52;
      targetCamZ = 1.4;
      lookX = 0;
      lookY = 0.48;
      lookZ = -7.8;
    } else if (activeFlight === 'weapons') {
      targetCamX = 2.45;
      targetCamY = 0.34;
      targetCamZ = 2.6;
      lookX = 3.85;
      lookY = 0.22;
      lookZ = -6.5;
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
    const baseGain = surfaceLum * scrollAtten;

    if (keyLightRef.current) {
      keyLightRef.current.intensity = 1.82 * baseGain;
    }

    // Dynamic environmental light fluctuations matching each realm's living glow
    if (violetRimRef.current) {
      const portalWave = 1.0 + 0.16 * Math.sin(t * 1.45);
      violetRimRef.current.intensity =
        (3.4 * portalWave + corruptedHoverRef.current * 2.8) * baseGain;
    }
    if (celestialRimRef.current) {
      const moonWave = 1.0 + 0.12 * Math.sin(t * 0.95);
      celestialRimRef.current.intensity =
        (2.4 * moonWave + rankedHoverRef.current * 2.2) * baseGain;
    }
    if (volcanicRimRef.current) {
      const emberWave =
        1.0 + 0.14 * Math.sin(t * 2.7) * Math.cos(t * 1.35 + 0.6);
      volcanicRimRef.current.intensity =
        (3.1 * emberWave + weaponsHoverRef.current * 2.8) * baseGain;
    }
  });

  const shadowMapDim = profile.shadowMapSize || 1024;

  return (
    <>
      <StudioEnvironment />

      {/* Living Three Realms Panoramic Backdrop + GLSL Atmospheric FX (Zero 3D environmental models) */}
      <LivingThreeRealmsAtmosphere
        isPortrait={isPortrait}
        isMinimal={isMinimal}
        quality={quality}
        profile={profile}
        reducedMotion={reducedMotion}
        pointerRef={pointerRef}
        scrollProgressRef={scrollProgressRef}
        introProgressRef={introProgressRef}
        corruptedHoverRef={corruptedHoverRef}
        rankedHoverRef={rankedHoverRef}
        weaponsHoverRef={weaponsHoverRef}
        flightRealmRef={flightRealmRef}
        onBackdropReady={() => {
          backdropReadyRef.current = true;
          checkAllReady();
        }}
      />

      {/* Dedicated Studio Lighting & Realm Rim Reflections for the Sole 3D Hero Logo */}
      <hemisphereLight args={['#ECE8FA', '#181326', 0.62]} />
      <directionalLight
        ref={keyLightRef}
        position={[4.2, 8.2, 6.2]}
        intensity={1.82}
        color="#FAF8FF"
        castShadow={profile.shadows}
        shadow-mapSize-width={shadowMapDim}
        shadow-mapSize-height={shadowMapDim}
        shadow-camera-near={1}
        shadow-camera-far={20}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-bias={-0.0003}
        shadow-normalBias={0.014}
      />
      <directionalLight position={[-4.5, 2.2, 5.5]} intensity={0.86} color="#DFD6FA" />

      {/* Interactive pointer-tracking crystalline bevel sweep */}
      <pointLight
        ref={sweepLightRef}
        position={[0.3, 1.05, 4.2]}
        intensity={4.2}
        distance={11.5}
        color="#F8F1FF"
      />

      {/* Dynamic left violet, top silver, and right volcanic rim lights illuminating the 3D logo */}
      <pointLight
        ref={violetRimRef}
        position={[-4.6, 0.55, 0.1]}
        intensity={3.4}
        distance={9.5}
        color="#9B3CF6"
      />
      <pointLight
        ref={celestialRimRef}
        position={[0, 3.8, -0.8]}
        intensity={2.4}
        distance={8.5}
        color="#E4ECFF"
      />
      <pointLight
        ref={volcanicRimRef}
        position={[4.6, 0.35, 0.1]}
        intensity={3.1}
        distance={9.5}
        color="#FF6D24"
      />

      {/* Sole Foreground 3D Model: Box3-Normalized Official Rivalz SMP Logo */}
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

      {/* Ultra-tier selective subtle bloom & MSAA */}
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
      className="absolute inset-0 w-full h-full object-cover object-center opacity-90 select-none pointer-events-none"
    />
    <div
      aria-hidden="true"
      className="absolute inset-0 bg-gradient-to-b from-[#08070B]/55 via-[#08070B]/15 to-[#08070B]"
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
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic event capture failures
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
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
        }}
        onPointerCancel={(e) => {
          activePointersRef.current.delete(e.pointerId);
          dragRef.current.dragging = false;
          setIsDragging(false);
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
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
            isPortrait={isPortrait}
            reducedMotion={capabilities.reducedMotion}
            onClickLogo={handleClickLogo}
            onReady={onSceneReady}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
};
