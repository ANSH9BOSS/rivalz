export const RANKED_BACKDROP_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const RANKED_BACKDROP_FRAG = `
precision highp float;
varying vec2 vUv;

uniform float uTime;
uniform vec2 uPointer;
uniform vec3 uAccent;
uniform vec3 uSecondary;
uniform float uChapter;     // 0..5 continuous chapter index
uniform float uOpening;     // 1.0 during Arrival -> 0.0
uniform float uShockwave;   // 0..1 Verdict impact shockwave
uniform float uLightSweep;  // 0..1 directional reveal sweep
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
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float dist = length(c * vec2(1.1, 0.94));
  vec2 par = uPointer * 0.025 * uMotion;
  float t = uTime * 0.08 * uMotion;

  float mistA = fbm(uv * 2.4 + par + vec2(t, -t * 0.3));
  float mistB = fbm(uv * 5.0 - par + vec2(-t * 0.3, t * 0.4));

  vec3 deepVoid = vec3(0.011, 0.013, 0.018);
  vec3 steelMid = vec3(0.038, 0.042, 0.056);

  // Subtle brushed dark metal micro-grain
  float brush = noise(vec2(uv.x * 2.8 + par.x, uv.y * 92.0)) * 0.012;
  float centerReveal = smoothstep(0.92, 0.06, dist) * (0.42 + mistA * 0.58);
  vec3 base = mix(deepVoid, steelMid + brush, centerReveal * mix(1.0, 0.35 + 0.65 * uLightSweep, uOpening));

  // Controlled zenith spotlight beam illuminating central subject
  float isEggChapter = smoothstep(3.15, 3.88, uChapter) * (1.0 - smoothstep(4.12, 4.85, uChapter));
  float zenithWidth = mix(0.34, 0.22, uOpening);
  float zenith = smoothstep(zenithWidth, 0.0, abs(c.x - par.x * 0.28)) * smoothstep(-0.46, 0.44, c.y);
  base += mix(uAccent, uSecondary, 0.38) * zenith * mix(0.07, 0.12, uOpening) * (1.0 - isEggChapter);

  // Adaptive halo matching active rank band or weapon essence
  float haloStrength = mix(0.095, 0.055 * (0.2 + 0.8 * uLightSweep), uOpening) * (1.0 - isEggChapter);
  base += mix(uAccent, uSecondary, 0.3) * smoothstep(0.44, 0.02, dist) * (haloStrength + mistB * 0.035 * (1.0 - isEggChapter));

  // Subtle metallic floor horizon reflection (suppressed during initial darkness & Dragon Egg black void)
  float horizon = exp(-abs(c.y + 0.26) * 10.5) * smoothstep(0.66, 0.0, abs(c.x));
  base += mix(uAccent, vec3(0.88, 0.9, 0.94), 0.35) * horizon * 0.075 * (1.0 - uOpening * 0.65) * (1.0 - isEggChapter);

  // Narrow directional light sweep across Arrival logo & weapon transitions
  float sweepPos = mix(-0.82, 0.82, clamp(uLightSweep, 0.0, 1.0));
  float sweepBand = smoothstep(0.11, 0.0, abs((c.x * 0.88 + c.y * 0.32) - sweepPos));
  float sweepVis = smoothstep(0.0, 0.08, uLightSweep) * smoothstep(1.0, 0.9, uLightSweep) * (1.0 - isEggChapter);
  base += mix(uAccent, vec3(0.97, 0.94, 0.88), 0.42) * sweepBand * sweepVis * 0.19;

  // Verdict Tick 60 floor shockwave ring
  if (uShockwave > 0.001) {
    float floorD = length(vec2(c.x, (c.y + 0.18) * 2.0));
    float ringPos = uShockwave * 0.72;
    float ringMask = smoothstep(0.045, 0.0, abs(floorD - ringPos)) * (1.0 - uShockwave);
    base += uAccent * ringMask * 0.6;
  }

  // Deep studio vignette
  float vignette = smoothstep(0.94, 0.24, dist);
  base *= mix(0.28, 1.0, vignette);

  // Pure #000000 background inside Chapter 05 Dragon Egg showcase
  base = mix(base, vec3(0.0, 0.0, 0.0), isEggChapter);

  // Dither grain to eliminate banding outside pure black
  float dither = (hash(gl_FragCoord.xy + fract(uTime * 8.0) * 17.0) - 0.5) * 0.008 * (1.0 - isEggChapter);
  base += dither;

  gl_FragColor = vec4(clamp(base, 0.0, 1.0), 1.0);
}
`;
