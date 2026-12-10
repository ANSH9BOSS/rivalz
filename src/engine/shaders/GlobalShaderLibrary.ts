import * as THREE from 'three';

/**
 * GlobalShaderLibrary — Phase 14 Shared Documented GLSL Modules.
 *
 * Centralizes reusable procedural noise, pixel dissolution, surface erosion,
 * directional masks, controlled chromatic pulses, and animated illumination
 * so WebGL scenes share coherent GPU visual language without duplicating GLSL.
 */

/** 1. Procedural 2D/3D Noise & Voxel Hash Utilities */
export const GLSL_PROCEDURAL_NOISE = /* glsl */ `
float rivalzHash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float rivalzHash2D(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float rivalzValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(rivalzHash2D(i + vec2(0.0, 0.0)), rivalzHash2D(i + vec2(1.0, 0.0)), u.x),
    mix(rivalzHash2D(i + vec2(0.0, 1.0)), rivalzHash2D(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float rivalzVoxelHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
`;

/** 2. Pixel Dissolution (screen-space or UV-quantized transition dissolution) */
export const GLSL_PIXEL_DISSOLUTION = /* glsl */ `
float rivalzPixelDissolutionThreshold(vec2 uv, float pixelScale, vec2 axisDir) {
  vec2 cell = floor(uv * max(4.0, pixelScale));
  float n = rivalzHash12(cell);
  float sweep = dot(clamp(uv, 0.0, 1.0) - 0.5, normalize(axisDir)) + 0.5;
  return mix(n, clamp(sweep, 0.0, 1.0) * 0.6 + n * 0.4, 0.52);
}
`;

/** 3. Geometry Reconstruction (voxelized assembly & outward scatter displacement) */
export const GLSL_GEOMETRY_RECONSTRUCTION = /* glsl */ `
vec3 rivalzReconstructOffset(vec3 localPos, vec3 normalDir, float progress, float scatterAmount) {
  float inv = clamp(1.0 - progress, 0.0, 1.0);
  vec3 cell = floor(localPos * 16.0);
  float h = rivalzVoxelHash(cell);
  vec3 dir = normalize(normalDir + vec3(h - 0.5, 0.35, (1.0 - h) - 0.5));
  return dir * (inv * inv * scatterAmount);
}
`;

/** 4. Directional Mask (architectural wipe along customizable direction) */
export const GLSL_DIRECTIONAL_MASK = /* glsl */ `
float rivalzDirectionalMask(vec2 uv, vec2 dir, float progress, float feather) {
  vec2 nDir = normalize(dir);
  float proj = dot(uv - 0.5, nDir) + 0.5;
  float edge = mix(-feather, 1.0 + feather, clamp(progress, 0.0, 1.0));
  return smoothstep(edge - feather, edge + feather, proj);
}
`;

/** 5. Spatial Distortion (subtle dimensional rift offset when activated) */
export const GLSL_SPATIAL_DISTORTION = /* glsl */ `
vec2 rivalzSpatialDistortUv(vec2 uv, float strength, float timeSec) {
  if (strength <= 0.0005) return uv;
  float wave = sin(uv.y * 18.0 + timeSec * 4.5) * cos(uv.x * 11.0 - timeSec * 2.2);
  return uv + vec2(wave * strength * 0.015, (rivalzValueNoise(uv * 8.0 + timeSec) - 0.5) * strength * 0.012);
}
`;

/** 6. Surface Erosion (3D object fracture threshold + glowing fracture seam rim) */
export const GLSL_SURFACE_EROSION = /* glsl */ `
float rivalzComputeSurfaceThreshold(vec3 localPos, float voxelScale) {
  vec3 qPos = floor(localPos * voxelScale);
  float h = rivalzVoxelHash(qPos);
  float sweep = clamp((localPos.y + 0.9) / 1.8, 0.0, 1.0);
  return mix(h, sweep * 0.65 + h * 0.35, 0.55);
}

float rivalzSurfaceFractureRim(vec3 localPos, float voxelScale, float erosionProgress) {
  if (erosionProgress <= 0.005 || erosionProgress >= 0.995) return 0.0;
  float threshold = rivalzComputeSurfaceThreshold(localPos, voxelScale);
  return smoothstep(0.11, 0.0, abs(threshold - erosionProgress)) * 1.35;
}
`;

/** 7. Animated Illumination (8 procedural weapon & emblem energy profiles) */
export const GLSL_ANIMATED_ILLUMINATION = /* glsl */ `
float rivalzComputeAnimatedIllumination(
  vec3 localPos,
  vec3 worldNormal,
  float kind,
  float timeSec,
  float speed
) {
  vec3 viewN = normalize(worldNormal);
  float t = timeSec * speed;
  float k = floor(kind + 0.5);

  if (k == 0.0) {
    return pow(max(0.0, sin(localPos.y * 6.5 - t * 2.2)), 4.0);
  } else if (k == 1.0) {
    vec3 cell = floor(localPos * 14.0);
    return pow(rivalzVoxelHash(cell), 6.0) * (0.55 + 0.45 * sin(t * 2.4 + cell.y));
  } else if (k == 2.0) {
    float band = fract(localPos.y * 2.4 - t * 1.4);
    return smoothstep(0.92, 1.0, band) * 0.85;
  } else if (k == 3.0) {
    return pow(1.0 - abs(viewN.z), 2.2) * (0.65 + 0.35 * sin(t * 2.0 + localPos.y * 4.0));
  } else if (k == 4.0) {
    return pow(max(0.0, sin(localPos.y * 8.0 - t * 3.0 + localPos.x * 4.0)), 3.0);
  } else if (k == 5.0) {
    return (0.5 + 0.5 * sin(localPos.y * 9.0 - t * 2.6 + cos(localPos.x * 7.0 + t))) * 0.65;
  } else if (k == 6.0) {
    float pulse = sin(localPos.y * 5.0 + t * 2.1) * cos(localPos.x * 6.0 - t * 1.3);
    return smoothstep(0.45, 0.95, pulse);
  }
  return smoothstep(0.88, 1.0, sin(localPos.y * 3.2 - t * 1.5)) * 0.55;
}
`;

/** 8. Chromatic Separation (pulse-only micro RGB shift during active fracture) */
export const GLSL_CHROMATIC_SEPARATION = /* glsl */ `
vec3 rivalzChromaticSampleBoost(vec3 baseCol, vec2 uv, float pulseAmount) {
  if (pulseAmount <= 0.001) return baseCol;
  float edge = length(uv - 0.5);
  float shift = pulseAmount * edge * 0.14;
  return vec3(
    baseCol.r * (1.0 + shift),
    baseCol.g,
    baseCol.b * (1.0 + shift * 1.35)
  );
}
`;

/** 9. Controlled Heat Distortion (rising convection offset for ember stages) */
export const GLSL_CONTROLLED_HEAT_DISTORTION = /* glsl */ `
vec2 rivalzHeatDistortUv(vec2 uv, float intensity, float timeSec) {
  if (intensity <= 0.0005) return uv;
  float plume = smoothstep(0.9, 0.05, uv.y);
  float n = rivalzValueNoise(vec2(uv.x * 9.0, uv.y * 6.0 - timeSec * 1.8));
  return uv + vec2((n - 0.5) * 0.012 * intensity * plume, 0.0);
}
`;

/** 10. Depth-Aware Transition Veil Factor */
export const GLSL_DEPTH_AWARE_TRANSITION = /* glsl */ `
float rivalzDepthTransitionMask(float viewDepth, float nearPlane, float farPlane, float transitionProgress) {
  float normDepth = clamp((viewDepth - nearPlane) / max(0.001, farPlane - nearPlane), 0.0, 1.0);
  float wave = clamp(transitionProgress * 1.25 - normDepth * 0.25, 0.0, 1.0);
  return wave * wave * (3.0 - 2.0 * wave);
}
`;

export const GLOBAL_SHADER_LIBRARY = {
  proceduralNoise: GLSL_PROCEDURAL_NOISE,
  pixelDissolution: GLSL_PIXEL_DISSOLUTION,
  geometryReconstruction: GLSL_GEOMETRY_RECONSTRUCTION,
  directionalMask: GLSL_DIRECTIONAL_MASK,
  spatialDistortion: GLSL_SPATIAL_DISTORTION,
  surfaceErosion: GLSL_SURFACE_EROSION,
  animatedIllumination: GLSL_ANIMATED_ILLUMINATION,
  chromaticSeparation: GLSL_CHROMATIC_SEPARATION,
  controlledHeatDistortion: GLSL_CONTROLLED_HEAT_DISTORTION,
  depthAwareTransition: GLSL_DEPTH_AWARE_TRANSITION,
} as const;

export interface GlobalShaderUniformSet {
  [uniform: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  uProgress: THREE.IUniform<number>;
  uPointer: THREE.IUniform<THREE.Vector2>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uDistortionStrength: THREE.IUniform<number>;
}

export function createGlobalShaderUniformSet(
  accentHex = '#8429E8',
): GlobalShaderUniformSet {
  return {
    uTime: { value: 0 },
    uProgress: { value: 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uDistortionStrength: { value: 0 },
  };
}
