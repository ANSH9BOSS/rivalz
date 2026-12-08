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
  for (int i = 0; i < 3; i++) {
    val += amp * valueNoise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return val;
}
`;

/**
 * Panoramic Three Realms Backdrop Shader.
 * Renders the artwork with aspect-locked cover framing, depth-weighted pointer parallax,
 * localized architectural sharpening, animated portal & magma illumination fluctuations,
 * rising volcanic heat refraction, celestial castle light breathing, and wet-stone reflection shimmer.
 */
export function createPanoramicRealmsMaterial(
  initialMap: THREE.Texture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: initialMap },
      uHasMap: { value: 0 },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uPlaneAspect: { value: 16 / 9 },
      uTexAspect: { value: 1376 / 768 },
      uTexelSize: { value: new THREE.Vector2(1 / 1376, 1 / 768) },
      uIsPortrait: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uCorruptedHover: { value: 0 },
      uRankedHover: { value: 0 },
      uWeaponsHover: { value: 0 },
      uFlightSide: { value: 0 },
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
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uTime;
      uniform float uIntro;
      uniform float uPlaneAspect;
      uniform float uTexAspect;
      uniform vec2 uTexelSize;
      uniform float uIsPortrait;
      uniform vec2 uPointer;
      uniform float uScroll;
      uniform float uCorruptedHover;
      uniform float uRankedHover;
      uniform float uWeaponsHover;
      uniform float uFlightSide;
      ${NOISE_GLSL}

      vec2 computeCoverUv(vec2 uv) {
        vec2 centered = uv - 0.5;
        if (uPlaneAspect > uTexAspect) {
          float ratio = uTexAspect / max(0.001, uPlaneAspect);
          centered.y *= ratio;
        } else {
          float ratio = uPlaneAspect / max(0.001, uTexAspect);
          centered.x *= ratio;
        }
        // Slight overscan margin for seamless depth parallax without exposing texture edges
        return centered * 0.94 + 0.5;
      }

      void main() {
        vec3 baseDark = vec3(0.011, 0.009, 0.018); // ~#08070B linear
        if (uHasMap < 0.5) {
          gl_FragColor = vec4(baseDark, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        vec2 uv = computeCoverUv(vUv);

        // Depth-aware pointer & scroll parallax: foreground wet stones shift slightly more than sky
        float fgDepth = 1.0 - smoothstep(0.06, 0.65, uv.y);
        float parallaxScale = mix(0.004, 0.014, fgDepth);
        vec2 parallax = vec2(-uPointer.x * parallaxScale, -uPointer.y * parallaxScale * 0.55 - uScroll * 0.018);
        vec2 sampleUv = clamp(uv + parallax, vec2(0.002), vec2(0.998));

        // Subtle localized heat-wave refraction rising above molten volcanic lava zones
        vec2 lavaZoneCenter = mix(vec2(0.84, 0.36), vec2(0.82, 0.42), uIsPortrait);
        vec2 lavaFissureCenter = mix(vec2(0.57, 0.08), vec2(0.76, 0.31), uIsPortrait);
        float lavaMask =
          exp(-length((sampleUv - lavaZoneCenter) * vec2(3.8, 2.2)) * 2.1) +
          exp(-length((sampleUv - lavaFissureCenter) * vec2(7.5, 5.0)) * 2.4);
        lavaMask = clamp(lavaMask, 0.0, 1.0);

        float heatWaveA = sin(sampleUv.y * 42.0 - uTime * 3.4 + sampleUv.x * 16.0);
        float heatWaveB = valueNoise(vec2(sampleUv.x * 18.0, sampleUv.y * 22.0 - uTime * 1.9)) - 0.5;
        vec2 heatOffset = vec2(heatWaveA * 0.0008 + heatWaveB * 0.0014, -abs(heatWaveB) * 0.0009);

        vec3 rawTex = texture2D(uMap, sampleUv).rgb;
        // Weight heat refraction strictly to hot orange magma & immediate rising thermals
        float thermalWeight = lavaMask * smoothstep(0.08, 0.45, rawTex.r - rawTex.b);
        vec2 activeUv = clamp(sampleUv + heatOffset * (1.0 + uWeaponsHover * 0.85) * thermalWeight, vec2(0.002), vec2(0.998));

        // 5-tap micro-sharpen kernel to keep stonework, crown spires, and forge metal crisp on 4K displays
        vec3 col = texture2D(uMap, activeUv).rgb;
        vec3 nUp = texture2D(uMap, activeUv + vec2(0.0, uTexelSize.y)).rgb;
        vec3 nDn = texture2D(uMap, activeUv - vec2(0.0, uTexelSize.y)).rgb;
        vec3 nLt = texture2D(uMap, activeUv - vec2(uTexelSize.x, 0.0)).rgb;
        vec3 nRt = texture2D(uMap, activeUv + vec2(uTexelSize.x, 0.0)).rgb;
        vec3 laplacian = col * 4.0 - (nUp + nDn + nLt + nRt);
        col = max(col + laplacian * 0.20, vec3(0.0));

        // 1) Corrupted Realm (Left): Living portal fluctuation & violet crystal illumination
        vec2 portalCenter = mix(vec2(0.135, 0.515), vec2(0.145, 0.525), uIsPortrait);
        float portalDist = length((sampleUv - portalCenter) * vec2(1.45, 0.85));
        float portalArea = exp(-portalDist * 3.6);
        float portalRipple = 0.5 + 0.5 * sin(portalDist * 26.0 - uTime * 2.1 + fbm(sampleUv * 8.0) * 3.0);
        float purpleChroma = smoothstep(0.06, 0.35, col.b - col.g);
        float leftZone = 1.0 - smoothstep(0.24, 0.50, sampleUv.x);

        float corruptedPulse = (0.94 + 0.14 * sin(uTime * 1.45 + portalRipple * 2.0)) * (1.0 + uCorruptedHover * 0.24);
        col += vec3(0.38, 0.12, 0.86) * portalArea * (0.045 + portalRipple * 0.055 + uCorruptedHover * 0.14);
        col += vec3(0.24, 0.07, 0.58) * purpleChroma * leftZone * (0.06 + (corruptedPulse - 1.0) * 0.22);

        // 2) Ranked Realm (Center): Celestial cloud parting, silver highlights & floating crown halo
        vec2 moonCenter = mix(vec2(0.50, 0.83), vec2(0.67, 0.81), uIsPortrait);
        float moonHalo = exp(-length((sampleUv - moonCenter) * vec2(1.5, 1.35)) * 3.1);
        float celestialBreath = 0.5 + 0.5 * sin(uTime * 0.95);
        float centerHighlight = smoothstep(0.45, 0.92, dot(col, vec3(0.3, 0.55, 0.15))) * exp(-pow((sampleUv.x - moonCenter.x) / 0.28, 2.0));
        col += vec3(0.66, 0.74, 0.96) * moonHalo * (0.025 + celestialBreath * 0.028 + uRankedHover * 0.11);
        col += vec3(0.75, 0.82, 0.98) * centerHighlight * uRankedHover * 0.09;

        // 3) Weapons Realm (Right): Molten magma flow flicker & warm ember radiance
        float rightZone = smoothstep(0.48, 0.72, sampleUv.x);
        float magmaMask = smoothstep(0.14, 0.52, col.r - col.b) * (rightZone + lavaMask);
        float magmaFlicker = 0.5 + 0.5 * fbm(vec2(sampleUv.x * 7.0 + uTime * 0.15, sampleUv.y * 9.0 - uTime * 0.65));
        col += vec3(0.95, 0.34, 0.05) * magmaMask * (0.04 + magmaFlicker * 0.085 + uWeaponsHover * 0.16);

        // 4) Foreground wet-stone & puddle reflection shimmer (lightweight specular water sheen)
        float puddleY = 1.0 - smoothstep(0.05, mix(0.27, 0.26, uIsPortrait), sampleUv.y);
        float rippleNoise = fbm(vec2(sampleUv.x * 16.0 - uPointer.x * 0.4, sampleUv.y * 28.0 - uTime * 0.35));
        float wetSpec = pow(max(0.0, rippleNoise), 2.4) * puddleY;
        vec3 wetTint = mix(
          vec3(0.38, 0.16, 0.74),
          vec3(0.84, 0.36, 0.10),
          smoothstep(0.30, 0.75, sampleUv.x)
        );
        wetTint = mix(wetTint, vec3(0.68, 0.76, 0.95), exp(-pow((sampleUv.x - 0.5) / 0.22, 2.0)) * 0.65);
        float pointerSpec = exp(-abs(sampleUv.x - (0.5 + uPointer.x * 0.28)) * 4.5);
        col += wetTint * wetSpec * (0.10 + pointerSpec * 0.14 + (uCorruptedHover + uRankedHover + uWeaponsHover) * 0.08);

        // Controlled edge framing without darkening midtones or washing out realm highlights
        float bottomBlend = smoothstep(0.0, 0.15, vUv.y);
        col = mix(baseDark, col, bottomBlend);

        float topFeather = 1.0 - smoothstep(0.88, 1.0, vUv.y) * 0.28;
        col *= topFeather;

        // Intro reveal progression (beam emerges first, then full Three Realms panorama blooms in)
        float introEase = smoothstep(0.10, 0.78, uIntro);
        float centerOpening = exp(-abs(vUv.x - 0.5) * mix(5.5, 1.0, introEase));
        col *= mix(0.06 * centerOpening, 1.0, introEase);

        // Flight focus subtle boost
        if (uFlightSide < -0.5) {
          col += vec3(0.05, 0.015, 0.10) * leftZone;
        } else if (uFlightSide > 0.5) {
          col += vec3(0.09, 0.025, 0.005) * rightZone;
        }

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthWrite: false,
    toneMapped: true,
  });
}

export function createCloudWispMaterial(tintHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
      uTint: { value: new THREE.Color(tintHex) },
      uSpeed: { value: 0.032 },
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
      uniform float uSpeed;
      ${NOISE_GLSL}

      void main() {
        vec2 uv = vUv;
        float n1 = fbm(vec2(uv.x * 3.4 - uTime * uSpeed, uv.y * 2.2));
        float n2 = fbm(vec2(uv.x * 6.2 - uTime * (uSpeed * 1.4), uv.y * 3.6 + 1.4));
        float density = smoothstep(0.35, 0.84, n1 * 0.65 + n2 * 0.35);
        float radial = 1.0 - smoothstep(0.14, 0.50, length((uv - 0.5) * vec2(1.0, 1.42)));
        float alpha = density * radial * uOpacity;
        gl_FragColor = vec4(uTint, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: true,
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
        float beamProfile = pow(max(0.0, horiz), 2.3);
        float coreBeam = pow(max(0.0, horiz), 5.8);
        float vertFade = smoothstep(0.02, 0.24, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));

        float drift = fbm(vec2(vUv.x * 5.6, vUv.y * 2.8 - uTime * 0.20));
        float rays = 0.78 + 0.22 * sin(vUv.x * 24.0 + drift * 2.4);

        vec3 silver = vec3(0.76, 0.84, 1.0);
        vec3 core = vec3(1.05, 1.12, 1.24);
        vec3 col = mix(silver, core, coreBeam * 0.75);

        float alpha = (beamProfile * 0.14 + coreBeam * 0.11) * vertFade * rays * (1.0 + uHover * 0.55) * uIntensity;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
}

export function createPortalAuraMaterial(): THREE.ShaderMaterial {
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
        vec2 p = (vUv - 0.5) * vec2(1.2, 0.95);
        float r = length(p);
        float angle = atan(p.y, p.x);
        float swirl = fbm(vec2(r * 5.0 - uTime * 0.38, angle * 1.8 + uTime * 0.24));
        float halo = exp(-r * 3.8) * (0.65 + 0.35 * swirl);
        float pulse = 0.86 + 0.14 * sin(uTime * 1.9);

        vec3 col = mix(vec3(0.45, 0.12, 0.92), vec3(0.86, 0.48, 1.15), swirl);
        float edgeMask = 1.0 - smoothstep(0.32, 0.52, r);
        float alpha = halo * edgeMask * pulse * (0.20 + uHover * 0.26) * uIntensity;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: true,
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
        vec2 distortUv = vec2(vUv.x * 4.4 + sin(vUv.y * 8.5 - uTime * 2.2) * 0.16, vUv.y * 3.4 - uTime * 0.45);
        float plume = fbm(distortUv);
        float mask = sin(vUv.x * 3.14159) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.44, 1.0, vUv.y));
        vec3 col = mix(vec3(0.88, 0.26, 0.05), vec3(1.12, 0.56, 0.16), plume);
        float alpha = smoothstep(0.36, 0.86, plume) * mask * (0.14 + uHover * 0.18) * uIntensity;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: true,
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
        float speed = 0.14 + aSeed * 0.18 + uHover * 0.10;
        float life = fract(uTime * speed + aSeed * 7.13);
        vLife = life;

        vec3 pos = position;
        pos.y += life * 4.2;
        pos.x += sin(uTime * 1.25 + aSeed * 12.0 + life * 4.5) * 0.34;
        pos.z += cos(uTime * 0.95 + aSeed * 9.0) * 0.16;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (1.0 + uHover * 0.32) * (17.0 / max(1.5, -mvPosition.z));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      varying float vSeed;
      uniform float uIntensity;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float soft = pow(1.0 - d * 2.0, 2.0);
        float fade = smoothstep(0.0, 0.18, vLife) * (1.0 - smoothstep(0.62, 1.0, vLife));
        vec3 col = mix(vec3(1.05, 0.36, 0.08), vec3(1.36, 0.88, 0.42), fract(vSeed * 3.7));
        gl_FragColor = vec4(col, soft * fade * 0.85 * uIntensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: true,
  });
}
