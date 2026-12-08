export const CORRUPTION_STAGE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const CORRUPTION_STAGE_FRAG = `
precision highp float;
varying vec2 vUv;

uniform float uTime;
uniform vec2 uPointer;
uniform vec3 uAccent;
uniform vec3 uSecondary;
uniform float uBurst;
uniform float uDarkenVeil;
uniform float uWarp;
uniform float uHeartbeat;
uniform float uModeIndex;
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
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float dist = length(c * vec2(1.2, 0.95));
  float t = uTime * uMotion;

  vec2 warpOffset = c * uWarp * 0.14 * sin(dist * 12.0 - t * 3.0);
  vec2 pUv = uv + uPointer * 0.03 * uMotion + warpOffset;

  float nebA = fbm(pUv * 3.2 + vec2(t * 0.08, -t * 0.05));
  float nebB = fbm(pUv * 6.4 - vec2(t * 0.05, t * 0.09));

  vec3 baseVoid = vec3(0.015, 0.014, 0.025);
  vec3 aura = mix(uSecondary * 0.24, uAccent * 0.22, nebA);
  float focus = smoothstep(0.85, 0.05, dist);
  vec3 col = mix(baseVoid, baseVoid + aura, focus * (0.65 + nebB * 0.35));

  // Mode-distinct kinetic accents:
  // 0: Clown prism diagonal flicker
  if (abs(uModeIndex - 0.0) < 0.6) {
    float prism = smoothstep(0.05, 0.0, abs(fract((c.x - c.y) * 4.0 + t * 0.12) - 0.5));
    col += mix(uAccent, uSecondary, 0.5) * prism * focus * 0.12;
  }
  // 1: Darkness creeping shadow veil
  if (abs(uModeIndex - 1.0) < 0.6) {
    col *= 1.0 - smoothstep(0.25, 0.78, dist) * 0.45;
  }
  // 2: Ender dimensional radial ring compression
  if (abs(uModeIndex - 2.0) < 0.6) {
    float ring = smoothstep(0.02, 0.0, abs(dist - (0.32 + sin(t * 1.3) * 0.02)));
    col += uAccent * ring * 0.24;
  }
  // 3: Wind crisp flowing currents
  if (abs(uModeIndex - 3.0) < 0.6) {
    float stream = sin(c.y * 16.0 - c.x * 6.0 + t * 2.4) * 0.5 + 0.5;
    col += uAccent * pow(stream, 4.0) * focus * 0.12;
  }
  // 4: Fire rising thermal embers & heat haze
  if (abs(uModeIndex - 4.0) < 0.6) {
    float heat = fbm(vec2(c.x * 5.0, c.y * 5.0 - t * 0.45));
    col += uAccent * heat * smoothstep(0.45, -0.45, c.y) * 0.24;
  }
  // 5: Velocity horizontal streak trails
  if (abs(uModeIndex - 5.0) < 0.6) {
    float streak = smoothstep(0.92, 1.0, sin(c.y * 42.0 + sin(t * 2.5) * 0.4));
    col += uAccent * streak * focus * 0.18;
  }
  // 6: Health harmonic vitality pulse ring
  if (abs(uModeIndex - 6.0) < 0.6) {
    float pulse = smoothstep(0.03, 0.0, abs(dist - (0.28 + uHeartbeat * 0.12)));
    col += mix(uAccent, uSecondary, 0.35) * pulse * (0.22 + uHeartbeat * 0.35);
  }
  // 7: Invincibility geometric bastion grid
  if (abs(uModeIndex - 7.0) < 0.6) {
    float grid = smoothstep(0.96, 1.0, max(abs(sin(c.x * 18.0)), abs(sin(c.y * 18.0))));
    col += uAccent * grid * focus * 0.12;
  }
  // 8: Ocean caustic refraction wave
  if (abs(uModeIndex - 8.0) < 0.6) {
    float caustic = sin(c.x * 11.0 + t * 0.9) * cos(c.y * 11.0 - t * 0.7);
    col += mix(uAccent, uSecondary, 0.4) * max(0.0, caustic) * focus * 0.18;
  }

  // Central halo glow & reactive burst shockwave
  col += uAccent * smoothstep(0.42, 0.0, dist) * (0.14 + uBurst * 0.32 + uHeartbeat * 0.16);

  if (uBurst > 0.001) {
    float waveRing = smoothstep(0.035, 0.0, abs(dist - (1.0 - uBurst) * 0.75)) * uBurst;
    col += uAccent * waveRing * 0.42;
  }

  // Shadow veil & anti-banding dither
  col *= (1.0 - uDarkenVeil * 0.52);
  float grain = (hash(gl_FragCoord.xy + fract(uTime * 11.0) * 17.0) - 0.5) * 0.012;
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
