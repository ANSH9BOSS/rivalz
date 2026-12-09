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
uniform vec3 uGlow;
uniform float uBurst;
uniform float uDarkenVeil;
uniform float uWarp;
uniform float uHeartbeat;
uniform float uModeA;
uniform float uModeB;
uniform float uModeBlend;
uniform float uReveal;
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

vec3 evalModeAtmosphere(float modeIdx, vec2 c, vec2 pUv, float dist, float t, float focus) {
  vec3 outCol = vec3(0.0);

  // 0: Clown — crimson distortion, fractured prism bands & irregular pulse
  if (modeIdx < 0.5) {
    float skew = c.x * 1.15 - c.y * 0.85;
    float prism = smoothstep(0.045, 0.0, abs(fract(skew * 4.2 + sin(t * 1.7 + c.y * 5.0) * 0.14) - 0.5));
    float jitter = step(0.84, noise(floor(c * 14.0) + floor(t * 2.5)));
    outCol += uAccent * prism * focus * 0.22;
    outCol += uGlow * jitter * focus * 0.08;
  }
  // 1: Darkness — shadow absorption & creeping dark tendrils
  else if (modeIdx < 1.5) {
    float tendril = fbm(vec2(atan(c.y, c.x) * 2.4, dist * 4.5 - t * 0.18));
    float eclipse = smoothstep(0.18, 0.72, dist);
    outCol -= vec3(0.025) * eclipse;
    outCol += uAccent * smoothstep(0.58, 0.78, tendril) * (1.0 - eclipse) * 0.16;
  }
  // 2: Ender — violet dimensional fractures & spatial ring compression
  else if (modeIdx < 2.5) {
    float ringA = smoothstep(0.018, 0.0, abs(dist - (0.31 + sin(t * 1.1) * 0.018)));
    float ringB = smoothstep(0.014, 0.0, abs(dist - (0.46 - cos(t * 0.9) * 0.014)));
    float rift = smoothstep(0.68, 0.82, fbm(pUv * 5.5 + vec2(t * 0.06, -t * 0.08)));
    outCol += uAccent * (ringA * 0.24 + ringB * 0.12);
    outCol += uGlow * rift * focus * 0.12;
  }
  // 3: Wind — silver-green aerodynamic ribbons
  else if (modeIdx < 3.5) {
    float waveA = sin(c.y * 14.0 - c.x * 5.5 + t * 2.2) * 0.5 + 0.5;
    float waveB = sin(c.y * 22.0 - c.x * 8.0 + t * 3.1 + 1.2) * 0.5 + 0.5;
    outCol += uAccent * (pow(waveA, 4.5) * 0.15 + pow(waveB, 6.0) * 0.1) * focus;
  }
  // 4: Fire — rising lava heat distortion & glowing ember columns
  else if (modeIdx < 4.5) {
    float heat = fbm(vec2(c.x * 4.8 + sin(c.y * 6.0 - t * 1.8) * 0.18, c.y * 4.5 - t * 0.52));
    float rise = smoothstep(0.45, -0.5, c.y);
    outCol += mix(uSecondary, uAccent, heat) * heat * rise * 0.34;
    outCol += uGlow * smoothstep(0.72, 0.92, heat) * rise * 0.2;
  }
  // 5: Velocity — electric cyan horizontal acceleration streaks
  else if (modeIdx < 5.5) {
    float streakA = smoothstep(0.92, 1.0, sin(c.y * 44.0 + t * 0.4));
    float streakB = smoothstep(0.95, 1.0, sin(c.y * 78.0 - c.x * 6.0 + t * 4.2));
    outCol += uAccent * (streakA * 0.14 + streakB * 0.14) * focus;
  }
  // 6: Health — emerald & crimson rhythmic harmonic pulse
  else if (modeIdx < 6.5) {
    float beat = pow(max(0.0, sin(t * 2.1)), 6.0);
    float ring = smoothstep(0.028, 0.0, abs(dist - (0.27 + beat * 0.09 + uHeartbeat * 0.1)));
    outCol += mix(uAccent, uSecondary, 0.42) * ring * (0.24 + beat * 0.28 + uHeartbeat * 0.3);
  }
  // 7: Invincibility — gold & platinum protective geometric lattice
  else if (modeIdx < 7.5) {
    float gx = abs(sin(c.x * 16.0));
    float gy = abs(sin(c.y * 16.0));
    float lattice = smoothstep(0.965, 1.0, max(gx, gy));
    float shieldArc = smoothstep(0.02, 0.0, abs(dist - 0.36));
    outCol += uAccent * lattice * focus * 0.12 + uGlow * shieldArc * 0.16;
  }
  // 8: Ocean — deep blue water caustics & fluid refraction
  else {
    float caustA = sin(c.x * 10.5 + fbm(pUv * 4.0 + t * 0.14) * 4.0 + t * 0.8);
    float caustB = cos(c.y * 11.5 - fbm(pUv * 3.5 - t * 0.12) * 3.6 - t * 0.65);
    float caustic = pow(max(0.0, caustA * caustB), 1.6);
    outCol += mix(uAccent, uGlow, 0.35) * caustic * focus * 0.24;
  }

  return outCol;
}

void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float dist = length(c * vec2(1.18, 0.96));
  float t = uTime * uMotion;

  vec2 warpOffset = c * uWarp * 0.12 * sin(dist * 12.0 - t * 3.0);
  vec2 pUv = uv + uPointer * 0.028 * uMotion + warpOffset;

  float nebA = fbm(pUv * 3.0 + vec2(t * 0.06, -t * 0.04));
  float nebB = fbm(pUv * 6.0 - vec2(t * 0.04, t * 0.07));

  vec3 baseVoid = vec3(0.0196, 0.0196, 0.0275); // #050507
  vec3 secondaryBg = vec3(0.0431, 0.0353, 0.0627); // #0B0910
  vec3 aura = mix(uSecondary * 0.24, uAccent * 0.2, nebA);
  float focus = smoothstep(0.88, 0.04, dist);

  vec3 col = mix(baseVoid, secondaryBg + aura, focus * (0.62 + nebB * 0.38));

  // Continuous environmental blending between adjacent archive modes
  vec3 envA = evalModeAtmosphere(uModeA, c, pUv, dist, t, focus);
  vec3 envB = evalModeAtmosphere(uModeB, c, pUv, dist, t, focus);
  col += mix(envA, envB, clamp(uModeBlend, 0.0, 1.0));

  // Subtle central illumination behind foreground artifact
  col += uAccent * smoothstep(0.42, 0.0, dist) * (0.11 + uBurst * 0.26 + uHeartbeat * 0.14);

  if (uBurst > 0.001) {
    float waveRing = smoothstep(0.14, 0.0, abs(dist - (1.0 - uBurst) * 0.65)) * uBurst;
    col += uGlow * waveRing * 0.14;
  }

  // Detail materialization reveal edge highlight
  if (uReveal < 0.999) {
    float revealNoise = fbm(pUv * 5.2);
    float maskEdge = smoothstep(uReveal - 0.14, uReveal, dist * 0.85 + revealNoise * 0.25);
    col = mix(col, baseVoid, maskEdge * 0.82);
  }

  col *= (1.0 - uDarkenVeil * 0.45);
  float grain = (hash(gl_FragCoord.xy + fract(uTime * 11.0) * 17.0) - 0.5) * 0.011;
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
