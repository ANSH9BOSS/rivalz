import * as THREE from 'three';

const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float val = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    val += amp * valueNoise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return val;
}
`;

/**
 * Native 4K-crisp procedural atmospheric Three Realms sky dome + mountain ridge shader.
 * Renders sharp stars, parted storm clouds, left violet aurora, center silver moonlight halo,
 * right volcanic ember storm glow, and distant atmospheric mountains directly at native WebGL DPR.
 */
export function createThreeRealmsSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uFlightSide: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform float uIntro;
      uniform float uFlightSide;
      uniform vec2 uPointer;
      ${NOISE_GLSL}

      void main() {
        vec3 dir = normalize(vWorldDir);
        float horizonY = dir.y;
        float azimuth = atan(dir.x, -dir.z); // 0 directly forward (-Z), negative left, positive right

        // Base midnight sky dome gradient
        vec3 zenithCol = vec3(0.028, 0.025, 0.048);
        vec3 midSkyCol = vec3(0.055, 0.058, 0.095);
        vec3 horizonBase = vec3(0.075, 0.072, 0.112);

        float skyBlend = smoothstep(-0.08, 0.45, horizonY);
        vec3 col = mix(horizonBase, mix(midSkyCol, zenithCol, smoothstep(0.18, 0.78, horizonY)), skyBlend);

        // Multi-scale crisp starfield above cloud gaps
        vec2 starUv = vec2(azimuth * 22.0, horizonY * 32.0);
        vec2 starCell = floor(starUv);
        vec2 starFract = fract(starUv) - 0.5;
        float starRand = hash21(starCell);
        if (starRand > 0.962 && horizonY > 0.06) {
          float dist = length(starFract);
          float twinkle = 0.65 + 0.35 * sin(uTime * (1.5 + starRand * 3.0) + starRand * 42.0);
          float starDot = smoothstep(0.18, 0.01, dist) * twinkle * smoothstep(0.06, 0.35, horizonY);
          col += vec3(0.82, 0.86, 1.0) * starDot * 0.75;
        }

        // Drifting volumetric storm clouds lit differently per realm sector
        vec2 cloudUv = vec2(azimuth * 2.1 + uTime * 0.008 - uPointer.x * 0.03, horizonY * 4.2 - uPointer.y * 0.015);
        float cBase = fbm(cloudUv * 1.4);
        float cDetail = fbm(cloudUv * 3.2 - vec2(uTime * 0.014, cBase * 0.8));
        float cloudDensity = smoothstep(0.34, 0.82, cBase * 0.68 + cDetail * 0.38);
        float cloudBand = smoothstep(-0.05, 0.16, horizonY) * (1.0 - smoothstep(0.45, 0.85, horizonY));

        // Left Realm: Corrupted cosmic violet storm glow
        float leftZone = exp(-pow((azimuth + 0.58) / 0.46, 2.0));
        vec3 violetStorm = mix(vec3(0.12, 0.04, 0.24), vec3(0.54, 0.20, 0.92), cDetail);
        col += violetStorm * leftZone * (0.28 + cloudDensity * 0.62) * cloudBand;

        // Center Realm: Parted storm clouds + celestial moonlight opening behind the Royal Crown
        float centerZone = exp(-pow(azimuth / 0.36, 2.0));
        float moonCore = exp(-length(vec2(azimuth * 1.6, (horizonY - 0.32) * 1.9)) * 4.2);
        vec3 silverCloudRim = vec3(0.76, 0.82, 0.96);
        // Subtle parted cloud shadow vs rim light
        float cloudOpening = 1.0 - smoothstep(0.1, 0.65, length(vec2(azimuth * 1.9, (horizonY - 0.32) * 2.2)));
        float sculptedCloud = cloudDensity * (1.0 - cloudOpening * 0.45);
        col = mix(col, vec3(0.045, 0.05, 0.078), sculptedCloud * 0.55 * cloudBand);
        col += silverCloudRim * moonCore * 0.92;
        col += vec3(0.48, 0.54, 0.72) * centerZone * (1.0 - cBase) * 0.44 * cloudBand;

        // Subtle crepuscular light shafts behind central citadel
        float rays = pow(max(0.0, sin(azimuth * 28.0 + cBase * 2.2) * 0.5 + 0.5), 2.5);
        col += vec3(0.72, 0.78, 0.94) * rays * centerZone * smoothstep(0.02, 0.42, horizonY) * 0.14;

        // Right Realm: Volcanic ash cloud bank with glowing orange magma underlight
        float rightZone = exp(-pow((azimuth - 0.58) / 0.46, 2.0));
        float underHeat = smoothstep(0.32, -0.02, horizonY);
        vec3 emberClouds = mix(vec3(0.14, 0.05, 0.04), vec3(0.92, 0.36, 0.10), cDetail * underHeat);
        col += emberClouds * rightZone * (0.26 + cloudDensity * 0.68) * cloudBand;

        // Distant layered craggy mountain ridge silhouettes along horizon
        float ridgeA = 0.055 + fbm(vec2(azimuth * 5.2 + 2.1, 1.4)) * 0.135;
        float ridgeB = 0.015 + fbm(vec2(azimuth * 8.4 - 4.7, 3.2)) * 0.105;
        // Center valley dip so the central castle stands framed cleanly
        float centerValley = 1.0 - exp(-pow(azimuth / 0.24, 2.0)) * 0.55;
        ridgeA *= centerValley;
        ridgeB *= centerValley;

        if (horizonY < ridgeA) {
          vec3 farRidgeCol = vec3(0.04, 0.038, 0.062) + leftZone * vec3(0.045, 0.012, 0.08) + rightZone * vec3(0.065, 0.02, 0.008);
          float mistFade = smoothstep(ridgeA - 0.05, ridgeA, horizonY);
          col = mix(farRidgeCol, col, mistFade * 0.25);
        }
        if (horizonY < ridgeB) {
          vec3 nearRidgeCol = vec3(0.025, 0.023, 0.038);
          col = nearRidgeCol;
        }

        // Subtle atmospheric horizon valley mist
        float horizonMist = exp(-pow((horizonY - 0.01) / 0.085, 2.0));
        vec3 mistTint = vec3(0.09, 0.09, 0.13)
          + leftZone * vec3(0.09, 0.02, 0.16)
          + centerZone * vec3(0.14, 0.16, 0.22)
          + rightZone * vec3(0.14, 0.04, 0.01);
        col += mistTint * horizonMist * 0.45;

        // Intro reveal curve & flight lateral emphasis
        float reveal = mix(0.05, 1.0, smoothstep(0.10, 0.78, uIntro));
        col *= reveal;
        if (uFlightSide < -0.5) {
          col += vec3(0.06, 0.015, 0.12) * 0.4;
        } else if (uFlightSide > 0.5) {
          col += vec3(0.11, 0.035, 0.01) * 0.4;
        }

        // Ground below horizon blends seamlessly into dark obsidian #08070B
        float groundDark = smoothstep(-0.02, -0.18, horizonY);
        col = mix(col, vec3(0.031, 0.027, 0.043), groundDark);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

export function createMistLayerMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: 0.24 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      ${NOISE_GLSL}

      void main() {
        vec2 uv = vUv;
        float drift = fbm(vec2(uv.x * 3.8 + uTime * 0.035, uv.y * 2.4 - uTime * 0.015));
        float edgeX = sin(uv.x * 3.14159265);
        float edgeY = sin(uv.y * 3.14159265);
        float alpha = smoothstep(0.32, 0.85, drift) * pow(max(0.0, edgeX * edgeY), 1.3) * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createCorruptedPortalMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uHover: { value: 0.0 },
      uWarp: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uWarp;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float dist = length(uv - 0.5);
        pos.z += sin(dist * 14.0 - uTime * 2.4) * (0.025 + uWarp * 0.16);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uHover;
      uniform float uWarp;
      ${NOISE_GLSL}

      void main() {
        vec2 centered = (vUv - 0.5) * vec2(1.0, 1.42);
        float r = length(centered);
        float angle = atan(centered.y, centered.x);

        // Crisp high-definition swirling nether-rift plasma
        float swirlSpeed = 0.52 + uHover * 0.4 + uWarp * 1.5;
        float twist = angle + 2.8 / (r + 0.28) - uTime * swirlSpeed;
        vec2 flowUv = vec2(cos(twist), sin(twist)) * (r * 4.2) + vec2(0.0, uTime * 0.26);

        float n1 = fbm(flowUv);
        float n2 = fbm(flowUv * 2.2 - vec2(uTime * 0.35, n1 * 1.6));
        float filaments = smoothstep(0.30, 0.86, n1 * 0.54 + n2 * 0.56);

        float ring = 0.5 + 0.5 * sin(r * 20.0 - uTime * 2.8 + n1 * 3.6);
        float coreGlow = exp(-r * 3.1);

        vec3 voidCol = vec3(0.05, 0.01, 0.14);
        vec3 deepViolet = vec3(0.42, 0.08, 0.85);
        vec3 electricPurple = vec3(0.78, 0.34, 1.28);
        vec3 innerWisp = vec3(1.22, 0.96, 1.48);

        vec3 col = mix(voidCol, deepViolet, filaments);
        col = mix(col, electricPurple, pow(filaments, 1.45) * (0.76 + ring * 0.28));
        col += innerWisp * coreGlow * (0.52 + uHover * 0.42 + uWarp * 0.72);

        float edgeMask = 1.0 - smoothstep(0.38, 0.58, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5) * 0.95));
        float alpha = clamp((0.76 + filaments * 0.24) * uIntensity * edgeMask, 0.0, 0.98);
        gl_FragColor = vec4(col * uIntensity, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createCelestialBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uHover: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uHover;
      ${NOISE_GLSL}

      void main() {
        float horiz = sin(vUv.x * 3.14159265);
        float beamProfile = pow(max(0.0, horiz), 2.1);
        float coreBeam = pow(max(0.0, horiz), 6.0);
        float vertFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));

        float drift = fbm(vec2(vUv.x * 5.2, vUv.y * 3.2 - uTime * 0.24));
        float shimmer = 0.78 + 0.22 * drift;

        vec3 silver = vec3(0.86, 0.91, 1.05);
        vec3 highlight = vec3(1.24, 1.28, 1.38);
        vec3 col = mix(silver, highlight, coreBeam * 0.8);

        float alpha = (beamProfile * 0.26 + coreBeam * 0.18) * vertFade * shimmer * (1.0 + uHover * 0.45) * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function createCloudWispMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.28 },
      uTint: { value: new THREE.Color('#CAD2E8') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uTint;
      ${NOISE_GLSL}

      void main() {
        vec2 uv = vUv;
        float n = fbm(vec2(uv.x * 3.6 - uTime * 0.04, uv.y * 2.4));
        float radial = 1.0 - smoothstep(0.18, 0.52, length((uv - 0.5) * vec2(1.0, 1.45)));
        float alpha = smoothstep(0.32, 0.78, n) * radial * uOpacity;
        gl_FragColor = vec4(uTint, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createVolcanicLavaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uHover: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.y += sin(uv.x * 11.0 + uTime * 1.5) * 0.016;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uHover;
      ${NOISE_GLSL}

      void main() {
        vec2 uv = vUv * vec2(3.8, 5.8);
        float flow = fbm(uv + vec2(0.0, -uTime * 0.18));
        float crustNoise = fbm(uv * 2.4 + vec2(flow * 1.5, uTime * 0.09));
        float heat = smoothstep(0.28, 0.76, flow * 0.60 + crustNoise * 0.48);

        vec3 basaltCrust = vec3(0.09, 0.04, 0.04);
        vec3 deepEmber = vec3(0.84, 0.20, 0.05);
        vec3 moltenOrange = vec3(1.26, 0.50, 0.10);
        vec3 whiteHot = vec3(1.48, 1.08, 0.52);

        vec3 col = mix(basaltCrust, deepEmber, smoothstep(0.26, 0.48, heat));
        col = mix(col, moltenOrange, smoothstep(0.48, 0.74, heat));
        col = mix(col, whiteHot, smoothstep(0.76, 0.95, heat) * (0.72 + uHover * 0.35));

        float edge = 1.0 - smoothstep(0.30, 0.50, abs(vUv.x - 0.5));
        float lenFade = smoothstep(0.0, 0.09, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float alpha = clamp(edge * lenFade * (0.90 + heat * 0.10) * uIntensity, 0.0, 1.0);
        gl_FragColor = vec4(col * uIntensity, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

export function createHeatDistortionMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uHover: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uHover;
      ${NOISE_GLSL}

      void main() {
        vec2 distortUv = vec2(vUv.x * 4.2 + sin(vUv.y * 8.0 - uTime * 2.1) * 0.18, vUv.y * 3.2 - uTime * 0.48);
        float plume = fbm(distortUv);
        float mask = sin(vUv.x * 3.14159) * smoothstep(0.0, 0.24, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));
        vec3 col = mix(vec3(0.86, 0.25, 0.07), vec3(1.1, 0.56, 0.18), plume);
        float alpha = smoothstep(0.36, 0.85, plume) * mask * (0.14 + uHover * 0.16) * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function createBannerClothMaterial(
  baseHex: string,
  stripeHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseHex) },
      uStripeColor: { value: new THREE.Color(stripeHex) },
      uIntensity: { value: 1.0 },
      uPhaseOffset: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uPhaseOffset;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float pinWeight = 1.0 - uv.y;
        pos.z += sin(uv.y * 5.2 - uTime * 2.1 + uPhaseOffset) * 0.075 * pinWeight;
        pos.x += cos(uv.y * 3.6 - uTime * 1.5 + uPhaseOffset) * 0.025 * pinWeight;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uBaseColor;
      uniform vec3 uStripeColor;
      uniform float uIntensity;
      ${NOISE_GLSL}

      void main() {
        // Woven medieval cloth texture + heraldic diamond crest
        float weave = 0.94 + 0.06 * sin(vUv.x * 90.0) * sin(vUv.y * 140.0);
        float fold = 0.82 + 0.18 * sin(vUv.y * 8.0 + vUv.x * 3.0);

        float border = step(vUv.x, 0.09) + step(0.91, vUv.x) + step(vUv.y, 0.11);
        float centerStripe = step(0.41, vUv.x) * step(vUv.x, 0.59) * step(0.18, vUv.y) * step(vUv.y, 0.88);
        vec2 crestPos = vec2((vUv.x - 0.5) * 1.9, (vUv.y - 0.56) * 2.8);
        float diamond = step(abs(crestPos.x) + abs(crestPos.y), 0.36) * (1.0 - step(abs(crestPos.x) + abs(crestPos.y), 0.16));

        float trimMask = clamp(border * 0.65 + centerStripe * 0.72 + diamond, 0.0, 1.0);
        vec3 col = mix(uBaseColor, uStripeColor, trimMask);
        float shade = (0.70 + 0.30 * vUv.y) * weave * fold;

        // Notched swallow-tail bottom cutout
        float notchDist = abs(vUv.x - 0.5) * 2.0;
        if (vUv.y < (1.0 - notchDist) * 0.14) discard;
        gl_FragColor = vec4(col * shade * uIntensity, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });
}

export function createEmberParticleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uHover: { value: 0.0 },
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      varying float vLife;
      varying float vSeed;
      uniform float uTime;
      uniform float uHover;
      uniform float uPixelRatio;

      void main() {
        vSeed = aSeed;
        float speed = 0.18 + aSeed * 0.22 + uHover * 0.12;
        float life = fract(uTime * speed + aSeed * 7.13);
        vLife = life;

        vec3 pos = position;
        pos.y += life * 3.6;
        pos.x += sin(uTime * 1.4 + aSeed * 12.0 + life * 4.0) * 0.28;
        pos.z += cos(uTime * 1.1 + aSeed * 9.0) * 0.22;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (1.0 + uHover * 0.35) * (16.0 / max(1.5, -mvPosition.z));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      varying float vSeed;
      uniform float uIntensity;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float soft = pow(1.0 - d * 2.0, 1.8);
        float fade = smoothstep(0.0, 0.16, vLife) * (1.0 - smoothstep(0.65, 1.0, vLife));
        vec3 col = mix(vec3(1.18, 0.42, 0.10), vec3(1.42, 0.96, 0.52), fract(vSeed * 3.7));
        gl_FragColor = vec4(col, soft * fade * 0.92 * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function createReflectiveTerrainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uCorruptedBoost: { value: 0 },
      uRankedBoost: { value: 0 },
      uWeaponsBoost: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uCorruptedBoost;
      uniform float uRankedBoost;
      uniform float uWeaponsBoost;
      uniform float uIntensity;
      ${NOISE_GLSL}

      void main() {
        vec2 p = vWorldPos.xz;
        float stoneFine = fbm(p * 2.1);
        float stoneBroad = fbm(p * 0.45 + vec2(3.1, -1.7));

        // Carved square Minecraft-inspired stone tiles + mortar joints
        vec2 tileUv = fract(p * 1.15);
        float mortar = smoothstep(0.0, 0.045, tileUv.x)
          * smoothstep(0.0, 0.045, tileUv.y)
          * smoothstep(1.0, 0.955, tileUv.x)
          * smoothstep(1.0, 0.955, tileUv.y);
        float tileHeight = hash21(floor(p * 1.15)) * 0.35 + 0.65;

        // Animated rainwater puddle film in depressed basins
        float puddleMask = smoothstep(0.42, 0.72, stoneBroad);
        float ripple = sin(p.x * 2.8 + p.y * 2.1 - uTime * 0.9 + stoneFine * 3.0) * 0.5 + 0.5;
        float wetness = puddleMask * (0.68 + 0.32 * ripple);

        vec3 dryStone = mix(vec3(0.048, 0.044, 0.068), vec3(0.095, 0.090, 0.125), stoneFine * 0.6 + tileHeight * 0.4);
        vec3 obsidianBase = mix(vec3(0.018, 0.016, 0.028), dryStone, mortar);

        // Left Realm: Corrupted violet reflections + glowing obsidian cracks
        float leftMask = exp(-pow((p.x + 4.4) / 3.6, 2.0)) * exp(-pow((p.y + 4.0) / 4.4, 2.0));
        float vein = smoothstep(0.72, 0.88, fbm(p * 2.1 + vec2(uTime * 0.035, 0.0)));
        vec3 purpleReflect = vec3(0.62, 0.20, 1.05) * (leftMask * (0.28 + wetness * 0.54) * (1.0 + uCorruptedBoost * 0.65));
        vec3 purpleVeins = vec3(0.76, 0.36, 1.15) * vein * leftMask * (0.62 + uCorruptedBoost * 0.5);

        // Center Realm: Celestial silver-white castle courtyard reflection
        float centerMask = exp(-pow(p.x / 2.6, 2.0)) * exp(-pow((p.y + 3.2) / 5.2, 2.0));
        vec3 silverReflect = vec3(0.78, 0.84, 0.98) * (centerMask * (0.18 + wetness * 0.42) * (1.0 + uRankedBoost * 0.65));

        // Right Realm: Volcanic ember reflections + heated basalt fissures
        float rightMask = exp(-pow((p.x - 4.4) / 3.6, 2.0)) * exp(-pow((p.y + 4.0) / 4.4, 2.0));
        float magmaCracks = smoothstep(0.74, 0.90, fbm(p * 2.2 - vec2(0.0, uTime * 0.04)));
        vec3 orangeReflect = vec3(1.05, 0.40, 0.09) * (rightMask * (0.26 + wetness * 0.48) * (1.0 + uWeaponsBoost * 0.65));
        vec3 magmaVeins = vec3(1.22, 0.56, 0.14) * magmaCracks * rightMask * (0.66 + uWeaponsBoost * 0.5);

        // Pointer-responsive grazing wet highlight
        float pointerGlow = exp(-length(p - vec2(uPointer.x * 4.0, -1.6 + uPointer.y * 1.2)) * 0.42);
        vec3 pointerSpec = vec3(0.64, 0.52, 0.92) * pointerGlow * wetness * 0.16;

        vec3 col = obsidianBase + purpleReflect + purpleVeins + silverReflect + orangeReflect + magmaVeins + pointerSpec;

        float fadeX = 1.0 - smoothstep(7.2, 13.0, abs(p.x));
        float fadeFront = smoothstep(4.6, 0.8, p.y);
        float fadeBack = smoothstep(-14.2, -7.2, p.y);
        float alpha = clamp(fadeX * fadeFront * fadeBack * uIntensity, 0.0, 1.0);

        gl_FragColor = vec4(col * uIntensity, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}
