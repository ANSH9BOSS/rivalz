import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
import { HERO_COLORS, type HeroTimelineState } from './heroTimelineConfig';

interface HeroAtmosphericParticlesProps {
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
  introProgressRef?: React.MutableRefObject<number>;
  reducedMotion: boolean;
  isLightweight: boolean;
}

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uScroll;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.42 + aPhase) * 0.14 + uScroll * 0.75;
    pos.x += cos(uTime * 0.31 + aPhase * 1.3) * 0.12;
    pos.z += sin(uTime * 0.27 + aPhase * 0.7) * 0.08;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (9.0 / max(2.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
    vAlpha = 0.28 + 0.25 * sin(uTime * 0.9 + aPhase);
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uVisibility;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float soft = smoothstep(0.5, 0.08, d);
    gl_FragColor = vec4(uColor, soft * vAlpha * uVisibility);
  }
`;

interface FragmentDatum {
  basePos: [number, number, number];
  scale: number;
  rotSpeed: [number, number, number];
  phase: number;
  isCrying: boolean;
}

export const HeroAtmosphericParticles: React.FC<HeroAtmosphericParticlesProps> = ({
  timelineStateRef,
  introProgressRef,
  reducedMotion,
  isLightweight,
}) => {
  const dustCount = isLightweight ? 16 : 26; // Kept well under 40 total particles
  const shardCount = isLightweight ? 4 : 8; // Subtle crisp obsidian / crying_obsidian fragments

  const dustMatVioletRef = useRef<THREE.ShaderMaterial>(null);
  const dustMatWhiteRef = useRef<THREE.ShaderMaterial>(null);
  const shardRefs = useRef<Array<THREE.Mesh | null>>([]);

  const { violetGeo, whiteGeo, violetCount, whiteCount, fragments } = useMemo(() => {
    const seeded = (i: number, salt: number) => {
      const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    const half = Math.floor(dustCount * 0.55);
    const vCount = half;
    const wCount = dustCount - half;

    const buildDust = (count: number, offsetSeed: number) => {
      const pos = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const phases = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        // Distributed symmetrically in periphery around central 3D logo
        const angle = seeded(i, 1 + offsetSeed) * Math.PI * 2;
        const rx = 1.65 + seeded(i, 2 + offsetSeed) * 3.8;
        const ry = (seeded(i, 3 + offsetSeed) - 0.5) * 3.4;
        const rz = -3.8 + seeded(i, 4 + offsetSeed) * 3.0;
        pos[i * 3] = Math.cos(angle) * rx;
        pos[i * 3 + 1] = ry;
        pos[i * 3 + 2] = rz;
        sizes[i] = 2.6 + seeded(i, 5 + offsetSeed) * 3.2;
        phases[i] = seeded(i, 6 + offsetSeed) * Math.PI * 2;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      return geo;
    };

    const frags: FragmentDatum[] = [];
    for (let i = 0; i < shardCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      frags.push({
        basePos: [
          side * (2.5 + seeded(i, 11) * 2.1),
          (seeded(i, 12) - 0.5) * 2.5,
          -2.4 + seeded(i, 13) * 1.4,
        ],
        scale: 0.08 + seeded(i, 14) * 0.06,
        rotSpeed: [
          (seeded(i, 15) - 0.5) * 0.28,
          (seeded(i, 16) - 0.5) * 0.32,
          (seeded(i, 17) - 0.5) * 0.22,
        ],
        phase: seeded(i, 18) * Math.PI * 2,
        isCrying: i % 3 === 0,
      });
    }

    return {
      violetGeo: buildDust(vCount, 0),
      whiteGeo: buildDust(wCount, 40),
      violetCount: vCount,
      whiteCount: wCount,
      fragments: frags,
    };
  }, [dustCount, shardCount]);

  const obsidianMaterials = useMemo(() => {
    const obsidianTex = minecraftAssetEngine.getThreeTexture('minecraft:obsidian');
    const cryingTex = minecraftAssetEngine.getThreeTexture('minecraft:crying_obsidian');

    const obsidianMat = new THREE.MeshStandardMaterial({
      map: obsidianTex,
      roughness: 0.58,
      metalness: 0.32,
    });

    const cryingMat = new THREE.MeshStandardMaterial({
      map: cryingTex,
      roughness: 0.45,
      metalness: 0.38,
      emissive: new THREE.Color('#6E23C9'),
      emissiveIntensity: 0.25,
    });

    return { obsidianMat, cryingMat };
  }, []);

  const blockGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  useEffect(() => {
    return () => {
      violetGeo.dispose();
      whiteGeo.dispose();
      blockGeo.dispose();
      obsidianMaterials.obsidianMat.dispose();
      obsidianMaterials.cryingMat.dispose();
    };
  }, [violetGeo, whiteGeo, blockGeo, obsidianMaterials]);

  useFrame((state) => {
    const elapsed = reducedMotion ? 0 : state.clock.getElapsedTime();
    const st = timelineStateRef.current;
    const introP = introProgressRef ? THREE.MathUtils.clamp(introProgressRef.current, 0, 1) : 1;
    const dustVisibility = THREE.MathUtils.smoothstep(introP, 0.14, 0.72);
    const shardVisibility = THREE.MathUtils.smoothstep(introP, 0.74, 0.98);

    if (dustMatVioletRef.current) {
      dustMatVioletRef.current.uniforms.uTime.value = elapsed;
      dustMatVioletRef.current.uniforms.uScroll.value = st.progress;
      dustMatVioletRef.current.uniforms.uVisibility.value = dustVisibility;
    }
    if (dustMatWhiteRef.current) {
      dustMatWhiteRef.current.uniforms.uTime.value = elapsed + 2.4;
      dustMatWhiteRef.current.uniforms.uScroll.value = st.progress;
      dustMatWhiteRef.current.uniforms.uVisibility.value = dustVisibility * 0.85;
    }

    for (let i = 0; i < fragments.length; i++) {
      const mesh = shardRefs.current[i];
      if (!mesh) continue;
      mesh.visible = shardVisibility > 0.02;
      if (!mesh.visible) continue;
      const f = fragments[i];
      const bobY = reducedMotion ? 0 : Math.sin(elapsed * 0.6 + f.phase) * 0.14;
      const scrollDriftY = (st.progress - 0.5) * (0.45 + (i % 3) * 0.12);
      mesh.position.set(
        f.basePos[0] + st.logoOffsetRatio * -0.25,
        f.basePos[1] + bobY + scrollDriftY,
        f.basePos[2],
      );
      if (!reducedMotion) {
        mesh.rotation.set(
          elapsed * f.rotSpeed[0] + f.phase,
          elapsed * f.rotSpeed[1] + st.progress * 1.1,
          elapsed * f.rotSpeed[2],
        );
      }
      mesh.scale.setScalar(f.scale * shardVisibility);
    }
  });

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  return (
    <group name="HeroAtmosphericParticles">
      {violetCount > 0 && (
        <points geometry={violetGeo} renderOrder={1} frustumCulled={false}>
          <shaderMaterial
            ref={dustMatVioletRef}
            vertexShader={DUST_VERTEX_SHADER}
            fragmentShader={DUST_FRAGMENT_SHADER}
            uniforms={{
              uTime: { value: 0 },
              uScroll: { value: 0 },
              uPixelRatio: { value: dpr },
              uVisibility: { value: 0 },
              uColor: { value: new THREE.Color(HERO_COLORS.rivalzPurple) },
            }}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      )}

      {whiteCount > 0 && (
        <points geometry={whiteGeo} renderOrder={1} frustumCulled={false}>
          <shaderMaterial
            ref={dustMatWhiteRef}
            vertexShader={DUST_VERTEX_SHADER}
            fragmentShader={DUST_FRAGMENT_SHADER}
            uniforms={{
              uTime: { value: 0 },
              uScroll: { value: 0 },
              uPixelRatio: { value: dpr },
              uVisibility: { value: 0 },
              uColor: { value: new THREE.Color(HERO_COLORS.crispWhite) },
            }}
            transparent
            depthWrite={false}
          />
        </points>
      )}

      {fragments.map((frag, idx) => (
        <mesh
          key={`hero-obsidian-shard-${idx}`}
          ref={(el) => {
            shardRefs.current[idx] = el;
          }}
          geometry={blockGeo}
          material={frag.isCrying ? obsidianMaterials.cryingMat : obsidianMaterials.obsidianMat}
          position={frag.basePos}
          scale={frag.scale}
        />
      ))}
    </group>
  );
};
