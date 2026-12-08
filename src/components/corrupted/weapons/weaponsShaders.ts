export const WEAPONS_BACKDROP_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const WEAPONS_BACKDROP_FRAG = `
precision highp float;
varying vec2 vUv;

uniform float uTime;
uniform vec2 uPointer;
uniform vec3 uAccent;
uniform float uEnvMode;
uniform float uDarken;
uniform float uDisplacement;
uniform float uShockwave;
uniform float uLightSweep;
uniform float uSwipeVel;
uniform float uInspect;
uniform float uMotion;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float dist = length(centered * vec2(1.12, 0.92));

  float wave = sin(centered.y * 13.0 - uTime * 2.0) * uDisplacement * 0.018 * uMotion;
  vec2 displacedUv = uv + vec2(wave + uSwipeVel * 0.01, uDisplacement * 0.01 * centered.x * uMotion);

  vec2 parallax = uPointer * 0.032 * uMotion;
  float t = uTime * 0.11 * uMotion;

  float fogA = fbm(displacedUv * 2.5 + parallax + vec2(t, -t * 0.4));
  float fogB = fbm(displacedUv * 5.0 - parallax * 1.1 + vec2(-t * 0.4, t * 0.55));

  vec3 voidBase = vec3(0.014, 0.012, 0.022);
  vec3 obsidianMid = vec3(0.056, 0.036, 0.078);
  vec3 voidDimTint = vec3(0.078, 0.034, 0.138);
  vec3 forgeTint = vec3(0.095, 0.048, 0.045);

  vec3 envMix = mix(obsidianMid, voidDimTint, clamp(uEnvMode, 0.0, 1.0));
  envMix = mix(envMix, forgeTint, clamp(uEnvMode - 1.0, 0.0, 1.0));

  float radialFocus = smoothstep(0.86, 0.04, dist);
  vec3 col = mix(voidBase, envMix, clamp((0.35 + fogA * 0.65) * radialFocus, 0.0, 1.0));

  // Zenith spotlight descending onto the foreground altar pedestal
  float beam = smoothstep(0.36, 0.0, abs(centered.x - parallax.x * 0.25)) * smoothstep(-0.44, 0.38, centered.y);
  col += mix(uAccent, vec3(0.82, 0.58, 1.0), 0.35) * beam * mix(0.085, 0.13, uInspect);

  // Subtle wet obsidian horizon shimmer near floor level
  float floorHorizon = exp(-abs(centered.y + 0.28) * 9.5) * smoothstep(0.65, 0.0, abs(centered.x));
  col += uAccent * floorHorizon * 0.095;

  // Heavy Blade vertical spatial rift highlight
  float verticalRift = smoothstep(0.038 + uDisplacement * 0.05, 0.0, abs(centered.x - uPointer.x * 0.03));
  col += uAccent * verticalRift * uDisplacement * 0.32;

  // Heavy Mace horizontal impact shockwave
  if (uShockwave > 0.001) {
    float floorDist = length(vec2(centered.x, (centered.y + 0.22) * 2.1));
    float ringPos = uShockwave * 0.7;
    float ringMask = smoothstep(0.04, 0.0, abs(floorDist - ringPos)) * (1.0 - uShockwave);
    col += uAccent * ringMask * 0.52;
  }

  // Directional sheen sweep
  if (uLightSweep > 0.001 && uLightSweep < 0.999) {
    float sweepPos = mix(-0.75, 0.75, uLightSweep);
    float band = smoothstep(0.14, 0.0, abs((centered.x * 0.85 + centered.y * 0.35) - sweepPos));
    col += mix(uAccent, vec3(0.95, 0.92, 0.98), 0.32) * band * 0.17;
  }

  // Atmospheric core halo behind centered weapon silhouette
  col += uAccent * smoothstep(0.36, 0.02, dist) * (0.11 + fogB * 0.04);

  // Deeper studio vignette during 360 Inspect Mode to isolate center specimen
  float edgeVignette = smoothstep(mix(0.95, 0.78, uInspect), 0.32, dist);
  col *= mix(0.38, 1.0, edgeVignette);
  col *= (1.0 - uDarken * 0.48);

  // Anti-banding dither grain
  float grain = (hash(gl_FragCoord.xy + fract(uTime * 10.0) * 19.0) - 0.5) * 0.012;
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const PEDESTAL_VEIN_VERT = `
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vUv = uv;
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PEDESTAL_VEIN_FRAG = `
precision highp float;
varying vec2 vUv;
varying vec3 vPos;
uniform float uTime;
uniform vec3 uAccent;
uniform float uShockwave;
uniform float uIntensity;
uniform float uMotion;

void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float angle = atan(c.y, c.x);

  float quantAngle = floor(angle * 8.0) / 8.0;
  float pulse = 0.55 + 0.45 * sin(r * 14.0 - uTime * 2.0 * uMotion + quantAngle * 3.0);
  float innerGlow = smoothstep(0.42, 0.0, r) * 0.48;
  float ring1 = smoothstep(0.032, 0.0, abs(r - 0.58));
  float ring2 = smoothstep(0.024, 0.0, abs(r - 0.85));
  float spokes = smoothstep(0.055, 0.0, abs(fract((angle / 6.28318) * 8.0) - 0.5)) * smoothstep(0.24, 0.86, r);

  float energy = max(max(ring1, ring2 * 0.88), max(spokes * pulse * 0.7, innerGlow));
  float shockRing = uShockwave > 0.001
    ? smoothstep(0.08, 0.0, abs(r - uShockwave * 1.1)) * (1.0 - uShockwave)
    : 0.0;

  vec3 baseObsidian = vec3(0.028, 0.025, 0.042);
  vec3 litColor = mix(baseObsidian, uAccent, clamp((energy * 0.9 + shockRing * 1.4) * uIntensity, 0.0, 1.0));
  float alpha = smoothstep(1.0, 0.94, r);

  gl_FragColor = vec4(litColor, alpha * 0.96);
}
`;
