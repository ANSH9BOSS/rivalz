import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  HERO_RIBBON_CONFIG,
  HERO_TIMELINE_CONFIG,
  type HeroTimelineState,
} from './heroTimelineConfig';
import type { HeroTypographyAtlas, HeroWordAtlasMetric } from './HeroTypographyAtlas';

const RIBBON_VERTEX_SHADER = /* glsl */ `
  uniform float uWordLength;
  uniform float uWordPosition;
  uniform float uSink;
  uniform float uRadius;
  uniform float uCameraDist;
  uniform float uFocal;
  uniform float uAspect;
  uniform float uRibbonHeight;
  uniform vec4 uUvBounds; // (uMin, vMin, uMax, vMax)

  varying vec2 vAtlasUv;
  varying float vBendFactor;

  void main() {
    float t = (position.x - 0.5) * uWordLength + uWordPosition;
    float theta = clamp(t / uRadius, -1.45, 1.45);

    float wx = uRadius * sin(theta);
    float wz = uRadius * (1.0 - cos(theta)) * 0.82;

    float arch = 3.6 * pow(smoothstep(0.8, 8.0, t), 1.25);
    float wy = (position.y - 0.5) * uRibbonHeight + 0.19 - uSink - arch - 0.012 * t * t;

    float w = max(1.2, uCameraDist - wz);
    // Perspective X/Y/W strictly preserves the cylindrical optical ribbon bend,
    // while mapping NDC z/w into [0.995..0.999] so opaque 3D logo foreground depth (~0.98)
    // always occludes typography ribbons pixel-accurately inside the single WebGL canvas.
    float zNdc = 0.995 + clamp(wz / 8.0, 0.0, 1.0) * 0.004;

    gl_Position = vec4(
      (wx * uFocal) / max(0.45, uAspect),
      wy * uFocal,
      zNdc * w,
      w
    );

    vAtlasUv = vec2(
      mix(uUvBounds.x, uUvBounds.z, position.x),
      mix(uUvBounds.y, uUvBounds.w, position.y)
    );
    vBendFactor = clamp(abs(theta) / 1.45, 0.0, 1.0);
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uOpacity;

  varying vec2 vAtlasUv;
  varying float vBendFactor;

  void main() {
    vec4 texel = texture2D(uAtlas, vAtlasUv);
    if (texel.a < 0.02) discard;

    // Gentle optical vignette on deep curved outer wings so center read stays strongest
    float edgeAtten = mix(1.0, 0.72, pow(vBendFactor, 1.6));
    float alpha = texel.a * uOpacity * edgeAtten;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(texel.rgb * 0.92, alpha);
  }
`;

/**
 * Builds normalized (0..1) 56-segment quad-strip ribbon BufferGeometry.
 */
function buildCurvedRibbonGeometry(segments: number): THREE.BufferGeometry {
  const cols = segments + 1;
  const positions = new Float32Array(cols * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i < cols; i++) {
    const u = i / segments;
    const base = i * 6;
    // Bottom vertex (y=0)
    positions[base] = u;
    positions[base + 1] = 0;
    positions[base + 2] = 0;
    // Top vertex (y=1)
    positions[base + 3] = u;
    positions[base + 4] = 1;
    positions[base + 5] = 0;

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

interface RibbonWordMeshProps {
  metric: HeroWordAtlasMetric;
  geometry: THREE.BufferGeometry;
  atlas: HeroTypographyAtlas;
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
  heroEmergeRef?: React.MutableRefObject<number>;
  isMobileViewport: boolean;
}

const RibbonWordMesh: React.FC<RibbonWordMeshProps> = ({
  metric,
  geometry,
  atlas,
  timelineStateRef,
  heroEmergeRef,
  isMobileViewport,
}) => {
  const { size } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);

  const uniforms = useMemo(
    () => ({
      uAtlas: { value: atlas.texture },
      uWordLength: { value: metric.wordLength },
      uWordPosition: { value: 0 },
      uSink: { value: 0 },
      uRadius: { value: HERO_RIBBON_CONFIG.RADIUS as number },
      uCameraDist: { value: HERO_RIBBON_CONFIG.CAMERA as number },
      uFocal: { value: HERO_RIBBON_CONFIG.FOCAL as number },
      uAspect: { value: 1.77 },
      uRibbonHeight: { value: HERO_RIBBON_CONFIG.RIBBON_HEIGHT as number },
      uUvBounds: {
        value: new THREE.Vector4(
          metric.uMin,
          metric.vMin,
          metric.uMax,
          metric.vMax,
        ),
      },
      uOpacity: { value: 0 },
    }),
    [atlas.texture, metric],
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: RIBBON_VERTEX_SHADER,
        fragmentShader: RIBBON_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
      }),
    [uniforms],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame(() => {
    const emerge = heroEmergeRef ? THREE.MathUtils.clamp(heroEmergeRef.current, 0, 1) : 1;
    if (emerge <= 0.005) {
      uniforms.uOpacity.value = 0;
      if (meshRef.current) meshRef.current.visible = false;
      return;
    }

    const st = timelineStateRef.current;
    const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
    const lenScale = isMobileViewport ? 0.78 : 1.0;
    const responsiveHeight = HERO_RIBBON_CONFIG.RIBBON_HEIGHT * lenScale;
    const wordScaleLen = metric.wordLength * lenScale;

    // Interpolate current cylindrical track offset cleanly across non-overlapping word anchors
    const words = atlas.words;
    const maxIdx = Math.max(0, words.length - 1);
    const track = st.wordTrackIndex;
    let currentTrackPos = 0;
    if (track <= 0) {
      currentTrackPos = words[0]?.trackOffset ?? 0;
    } else if (track >= maxIdx) {
      const last = words[maxIdx]?.trackOffset ?? 0;
      const prevStep =
        maxIdx > 0
          ? (words[maxIdx].trackOffset - words[maxIdx - 1].trackOffset)
          : HERO_RIBBON_CONFIG.GAP;
      currentTrackPos = last + (track - maxIdx) * prevStep;
    } else {
      const idxA = Math.floor(track);
      const idxB = Math.min(maxIdx, idxA + 1);
      const frac = track - idxA;
      currentTrackPos = THREE.MathUtils.lerp(
        words[idxA].trackOffset,
        words[idxB].trackOffset,
        frac,
      );
    }

    const wordPos = (metric.trackOffset - currentTrackPos) * lenScale;

    uniforms.uWordLength.value = wordScaleLen;
    uniforms.uWordPosition.value = wordPos;
    uniforms.uSink.value = st.sinkAmount;
    uniforms.uAspect.value = aspect;
    uniforms.uRibbonHeight.value = responsiveHeight;

    // Smooth proximity fade so far off-screen ribbons skip fragments cleanly
    const proximityFade = THREE.MathUtils.clamp(1.25 - Math.abs(wordPos) / 14.0, 0, 1);
    const alpha = st.typographyOpacity * proximityFade * emerge;
    uniforms.uOpacity.value = alpha;

    if (meshRef.current) {
      meshRef.current.visible = alpha > 0.01 && Math.abs(wordPos) < 16.5;
    }
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={2}
    />
  );
};

interface HeroCurvedRibbonFieldProps {
  atlas: HeroTypographyAtlas | null;
  timelineStateRef: React.MutableRefObject<HeroTimelineState>;
  heroEmergeRef?: React.MutableRefObject<number>;
  isMobileViewport: boolean;
}

export const HeroCurvedRibbonField: React.FC<HeroCurvedRibbonFieldProps> = ({
  atlas,
  timelineStateRef,
  heroEmergeRef,
  isMobileViewport,
}) => {
  const geometry = useMemo(
    () => buildCurvedRibbonGeometry(HERO_RIBBON_CONFIG.SEGMENTS),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  if (!atlas || atlas.words.length !== HERO_TIMELINE_CONFIG.words.length) {
    return null;
  }

  return (
    <group name="HeroCurvedRibbonField">
      {atlas.words.map((metric) => (
        <RibbonWordMesh
          key={`ribbon-${metric.index}-${metric.text}`}
          metric={metric}
          geometry={geometry}
          atlas={atlas}
          timelineStateRef={timelineStateRef}
          heroEmergeRef={heroEmergeRef}
          isMobileViewport={isMobileViewport}
        />
      ))}
    </group>
  );
};
