import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { QualityLevel } from '../../types/brand';

interface HeroEnvironment3DProps {
  quality: QualityLevel;
  isMobile: boolean;
  reducedMotion: boolean;
  introProgressRef: React.MutableRefObject<number>;
  scrollProgressRef: React.MutableRefObject<number>;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}

const NIGHT_SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NIGHT_SKY_FRAG = /* glsl */ `
  uniform float uBacklight;
  uniform float uEnvReveal;
  uniform float uScroll;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    vec3 zenith = vec3(0.031, 0.031, 0.043);      // #08080B
    vec3 horizon = vec3(0.068, 0.068, 0.092);     // subtle moonlit slate

    float horizonBand = smoothstep(0.18, 0.62, 1.0 - uv.y) * smoothstep(0.02, 0.36, uv.y);
    vec3 sky = mix(zenith, horizon, horizonBand * uEnvReveal);

    // Subtle moonlight halo upper right behind mountain ridge
    vec2 moonCenter = vec2(0.74, 0.72);
    float moonDist = length((uv - moonCenter) * vec2(1.45, 1.0));
    float moonDisc = smoothstep(0.035, 0.026, moonDist) * 0.42;
    float moonGlow = exp(-moonDist * 4.2) * 0.14;
    sky += vec3(0.76, 0.80, 0.92) * (moonDisc + moonGlow) * uEnvReveal * (1.0 - uScroll * 0.6);

    // Subtle violet backlight strictly behind upper-center logo during intro & subtle horizon trace
    vec2 logoFocus = vec2(0.50, 0.62);
    float logoGlowDist = length((uv - logoFocus) * vec2(1.3, 1.6));
    float violetBacklight = exp(-logoGlowDist * 4.8) * uBacklight * 0.28;
    float horizonViolet = exp(-pow((uv.y - 0.34) * 5.2, 2.0)) * exp(-pow((uv.x - 0.5) * 1.4, 2.0)) * uEnvReveal * 0.11;

    sky += vec3(0.545, 0.196, 0.910) * (violetBacklight + horizonViolet) * (1.0 - uScroll * 0.75);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

const VALLEY_FOG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VALLEY_FOG_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uScroll;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 p = vec2(vUv.x * 4.5 + uTime * 0.025, vUv.y * 2.2);
    float mist = noise(p) * 0.65 + noise(p * 2.3 - uTime * 0.015) * 0.35;
    float verticalFade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
    float edgeFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));

    vec3 fogColor = mix(vec3(0.07, 0.07, 0.10), vec3(0.22, 0.08, 0.38), 0.22);
    float alpha = mist * verticalFade * edgeFade * 0.36 * uReveal * (1.0 - uScroll * 0.8);

    gl_FragColor = vec4(fogColor, alpha);
  }
`;

const PARTICLES_VERT = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uReveal;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.28 + aPhase) * 0.16;
    pos.x += cos(uTime * 0.2 + aPhase * 1.1) * 0.12;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aScale * (120.0 / max(1.0, -mvPos.z));
    vAlpha = uReveal * (0.12 + 0.08 * sin(uTime * 0.5 + aPhase));
  }
`;

const PARTICLES_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.1, d);
    gl_FragColor = vec4(uColor, soft * vAlpha);
  }
`;

function terrainElevation(x: number, z: number): number {
  const distFromCenter = Math.abs(x);
  // Open central valley so hero logo & editorial content remain clear
  const valleyMask = THREE.MathUtils.smoothstep(distFromCenter, 2.2, 15.5);
  const depthFactor = THREE.MathUtils.smoothstep(-z, 5.5, 22.0);

  const ridgeA = Math.sin(x * 0.34 + 0.6) * 1.4 + Math.cos(z * 0.28) * 0.9;
  const ridgeB = Math.sin(x * 0.72 - z * 0.35) * 0.55;
  const rawHeight = (ridgeA + ridgeB + 2.2) * valleyMask * (0.35 + depthFactor * 1.15);

  // Quantize height into crisp Minecraft terraced voxel blocks
  const blockSize = 0.65;
  return Math.max(-2.6, Math.floor(rawHeight / blockSize) * blockSize - 2.3);
}

/**
 * Generates merged stepped Minecraft voxel terrain columns & distant dark basalt citadel silhouettes.
 */
function buildMinecraftLandscapeGeometry(isDense: boolean): {
  terrainGeo: THREE.BufferGeometry;
  citadelGeo: THREE.BufferGeometry;
} {
  const stepX = isDense ? 0.95 : 1.35;
  const stepZ = isDense ? 1.1 : 1.45;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  const terrainPositions: number[] = [];
  const terrainNormals: number[] = [];
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  const srcPos = boxGeo.attributes.position;
  const srcNorm = boxGeo.attributes.normal;
  const srcIdx = boxGeo.index!;
  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  const pushBox = (
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    outPos: number[],
    outNorm: number[],
  ) => {
    pos.set(cx, cy, cz);
    scl.set(sx, sy, sz);
    mat4.compose(pos, quat, scl);
    for (let i = 0; i < srcIdx.count; i++) {
      const vi = srcIdx.getX(i);
      vTmp.fromBufferAttribute(srcPos, vi).applyMatrix4(mat4);
      nTmp.fromBufferAttribute(srcNorm, vi).normalize();
      outPos.push(vTmp.x, vTmp.y, vTmp.z);
      outNorm.push(nTmp.x, nTmp.y, nTmp.z);
    }
  };

  for (let z = -22; z <= -5.5; z += stepZ) {
    for (let x = -22; x <= 22; x += stepX) {
      const topY = terrainElevation(x, z);
      const baseBottom = -4.2;
      const height = Math.max(0.4, topY - baseBottom);
      pushBox(
        x,
        baseBottom + height * 0.5,
        z,
        stepX * 1.02,
        height,
        stepZ * 1.02,
        terrainPositions,
        terrainNormals,
      );
    }
  }

  // Distant dark Minecraft bastion / architectural silhouette nestled on far ridge
  const citadelPositions: number[] = [];
  const citadelNormals: number[] = [];
  const citadelBlocks: Array<[number, number, number, number, number, number]> = [
    [-7.6, 0.2, -16.8, 1.4, 4.2, 1.4], // left bastion tower
    [-5.8, -0.5, -16.8, 2.2, 2.8, 1.2], // stepped wall
    [-4.2, 0.0, -16.8, 1.2, 3.6, 1.2], // inner tower
    [-7.6, 2.45, -16.8, 1.65, 0.38, 1.65], // crenellated cap
    [-4.2, 1.95, -16.8, 1.45, 0.35, 1.45],
    [6.4, -0.4, -17.5, 1.5, 3.2, 1.5], // distant right watchtower
    [6.4, 1.35, -17.5, 1.75, 0.35, 1.75],
  ];
  for (const b of citadelBlocks) {
    pushBox(b[0], b[1], b[2], b[3], b[4], b[5], citadelPositions, citadelNormals);
  }

  boxGeo.dispose();

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(terrainPositions, 3),
  );
  terrainGeo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(terrainNormals, 3),
  );
  terrainGeo.computeBoundingSphere();

  const citadelGeo = new THREE.BufferGeometry();
  citadelGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(citadelPositions, 3),
  );
  citadelGeo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(citadelNormals, 3),
  );
  citadelGeo.computeBoundingSphere();

  return { terrainGeo, citadelGeo };
}

export const HeroEnvironment3D: React.FC<HeroEnvironment3DProps> = ({
  quality,
  isMobile,
  reducedMotion,
  introProgressRef,
  scrollProgressRef,
  pointerRef,
}) => {
  const worldGroupRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const isMinimal = quality === 'minimal';
  const isDenseTerrain = quality === 'ultra' || quality === 'high';
  const particleCount =
    isMobile || quality === 'low' || quality === 'minimal' || quality === 'balanced'
      ? 0
      : quality === 'ultra'
        ? 26
        : 14;

  const { terrainGeo, citadelGeo } = useMemo(
    () => buildMinecraftLandscapeGeometry(isDenseTerrain),
    [isDenseTerrain],
  );

  const terrainMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#111116'),
        roughness: 0.9,
        metalness: 0.08,
        envMapIntensity: 0.35,
      }),
    [],
  );

  const citadelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#0B0B10'),
        roughness: 0.88,
        metalness: 0.1,
        envMapIntensity: 0.3,
      }),
    [],
  );

  const floorMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#09090D'),
        roughness: 0.94,
        metalness: 0.04,
        envMapIntensity: 0.15,
      }),
    [],
  );

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: NIGHT_SKY_VERT,
        fragmentShader: NIGHT_SKY_FRAG,
        depthWrite: false,
        uniforms: {
          uBacklight: { value: 0 },
          uEnvReveal: { value: 0 },
          uScroll: { value: 0 },
        },
      }),
    [],
  );

  const fogPlaneMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VALLEY_FOG_VERT,
        fragmentShader: VALLEY_FOG_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 0 },
          uScroll: { value: 0 },
        },
      }),
    [],
  );

  const particleBundle = useMemo(() => {
    if (particleCount <= 0) return null;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const scales = new Float32Array(particleCount);
    const phases = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 18;
      positions[i * 3 + 1] = -1.4 + (((i * 41) % 100) / 100) * 3.8;
      positions[i * 3 + 2] = -4.5 - (((i * 29) % 100) / 100) * 11;
      scales[i] = 0.65 + (i % 3) * 0.35;
      phases[i] = i * 1.61;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLES_VERT,
      fragmentShader: PARTICLES_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uColor: { value: new THREE.Color('#A9A6BA') },
      },
    });

    return { geo, mat };
  }, [particleCount]);

  useEffect(() => {
    return () => {
      terrainGeo.dispose();
      citadelGeo.dispose();
      terrainMat.dispose();
      citadelMat.dispose();
      floorMat.dispose();
      skyMat.dispose();
      fogPlaneMat.dispose();
      particleBundle?.geo.dispose();
      particleBundle?.mat.dispose();
    };
  }, [
    terrainGeo,
    citadelGeo,
    terrainMat,
    citadelMat,
    floorMat,
    skyMat,
    fogPlaneMat,
    particleBundle,
  ]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const introP = THREE.MathUtils.clamp(introProgressRef.current, 0, 1);
    const scrollP = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;

    // Subtle violet backlight awakens behind logo early (0.08 -> 0.55)
    const backlightIn = THREE.MathUtils.smoothstep(introP, 0.06, 0.36);
    const envReveal = THREE.MathUtils.smoothstep(introP, 0.42, 0.92);

    skyMat.uniforms.uBacklight.value = backlightIn;
    skyMat.uniforms.uEnvReveal.value = envReveal;
    skyMat.uniforms.uScroll.value = scrollP;

    fogPlaneMat.uniforms.uTime.value = reducedMotion ? 0 : t;
    fogPlaneMat.uniforms.uReveal.value = envReveal;
    fogPlaneMat.uniforms.uScroll.value = scrollP;

    if (worldGroupRef.current) {
      worldGroupRef.current.visible = envReveal > 0.01;
      worldGroupRef.current.position.x = THREE.MathUtils.damp(
        worldGroupRef.current.position.x,
        -px * 0.25 * envReveal,
        3.0,
        dt,
      );
      worldGroupRef.current.position.y = THREE.MathUtils.damp(
        worldGroupRef.current.position.y,
        -py * 0.1 * envReveal + scrollP * 0.35,
        3.0,
        dt,
      );
    }

    if (particleBundle) {
      particleBundle.mat.uniforms.uTime.value = reducedMotion ? 0 : t;
      particleBundle.mat.uniforms.uReveal.value = envReveal * (1 - scrollP * 0.8);
    }
  });

  return (
    <>
      {/* Moonlit night sky horizon backdrop */}
      <mesh position={[0, 1.5, -24.5]} material={skyMat}>
        <planeGeometry args={[68, 32]} />
      </mesh>

      {/* Stepped Minecraft Mountain & Architectural Horizon */}
      {!isMinimal && (
        <group ref={worldGroupRef}>
          <mesh
            geometry={terrainGeo}
            material={terrainMat}
            receiveShadow
          />
          <mesh
            geometry={citadelGeo}
            material={citadelMat}
            receiveShadow
          />

          {/* Matte dark valley ground receding into volumetric fog */}
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -2.32, -12]}
            material={floorMat}
            receiveShadow
          >
            <planeGeometry args={[52, 34]} />
          </mesh>

          {/* Subtle drifting volumetric valley mist */}
          <mesh position={[0, -0.4, -12.5]} material={fogPlaneMat}>
            <planeGeometry args={[36, 7.5]} />
          </mesh>
        </group>
      )}

      {/* Subtle atmospheric dust motes */}
      {particleBundle && (
        <points
          ref={particlesRef}
          geometry={particleBundle.geo}
          material={particleBundle.mat}
        />
      )}
    </>
  );
};
