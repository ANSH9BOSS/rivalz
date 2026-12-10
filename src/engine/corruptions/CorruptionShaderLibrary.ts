import * as THREE from 'three';

export interface CorruptionShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uIntensity: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uAccent: THREE.IUniform<THREE.Color>;
  uSecondary: THREE.IUniform<THREE.Color>;
  uPointer: THREE.IUniform<THREE.Vector2>;
}

function makeBaseUniforms(
  accentHex: string,
  secondaryHex: string,
): CorruptionShaderUniforms {
  return {
    uTime: { value: 0 },
    uIntensity: { value: 0.5 },
    uOpacity: { value: 1 },
    uAccent: { value: new THREE.Color(accentHex) },
    uSecondary: { value: new THREE.Color(secondaryHex) },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };
}

/**
 * Darkness: Directional light-absorption shadow veil with crisp obsidian fracture rim
 * behind the central sculpture so the main Darkness model remains high-contrast and legible.
 */
export function createDarknessVeilMaterial(
  accentHex = '#8E8899',
  secondaryHex = '#23202A',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: makeBaseUniforms(accentHex, secondaryHex),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      uniform vec2 uPointer;
      varying vec2 vUv;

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

      void main() {
        vec2 centered = vUv - 0.5;
        vec2 lightPull = centered - uPointer * 0.08;
        float dist = length(lightPull);

        // Keep center silhouette clear with soft dark-violet atmospheric gradient outside
        float wispA = noise(vUv * vec2(4.0, 2.5) + vec2(uTime * 0.08, -uTime * 0.05));
        float wispB = noise(vUv * vec2(8.0, 5.0) - vec2(uTime * 0.12, uTime * 0.06));
        float smoke = smoothstep(0.32, 0.85, wispA * 0.65 + wispB * 0.35);

        float halo = smoothstep(0.48, 0.14, dist);
        float rim = smoothstep(0.34, 0.16, abs(dist - 0.24));

        vec3 col = mix(uSecondary * 0.5, uAccent * 0.55, rim * 0.6 + smoke * 0.35);
        float alpha = (halo * 0.45 + smoke * 0.28 * (1.0 - smoothstep(0.15, 0.52, dist)))
          * (0.55 + uIntensity * 0.45) * uOpacity;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
      }
    `,
  });
}

/**
 * Ender: Spatial rift interference plane with discrete quantized phase lines.
 */
export function createEnderRiftMaterial(
  accentHex = '#873CFF',
  secondaryHex = '#43159E',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: makeBaseUniforms(accentHex, secondaryHex),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      uniform vec2 uPointer;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - 0.5 - uPointer * 0.05;
        float dist = length(p);

        // Pixel-quantized interference scanlines
        float gridY = floor(vUv.y * 48.0) / 48.0;
        float wave = sin(gridY * 36.0 - uTime * 2.4 + sin(p.x * 14.0 + uTime));
        float band = smoothstep(0.65, 0.98, abs(wave));

        float diamond = max(abs(p.x), abs(p.y * 0.85));
        float mask = smoothstep(0.48, 0.18, diamond) * smoothstep(0.05, 0.20, dist);

        vec3 col = mix(uSecondary, uAccent, band * 0.75 + 0.25);
        float alpha = mask * (0.28 + band * 0.45) * (0.5 + uIntensity * 0.55) * uOpacity;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });
}

/**
 * Wind: Directional streamline airflow shader flowing along an oblique vector ribbon.
 * Avoids repetitive circular geometry by rendering crisp linear wind gusts.
 */
export function createWindStreamlineMaterial(
  accentHex = '#5EEAD4',
  secondaryHex = '#94A3B8',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: makeBaseUniforms(accentHex, secondaryHex),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float speed = 2.4 + uIntensity * 2.6;
        pos.y += sin(uv.x * 9.0 - uTime * speed) * 0.055;
        pos.z += cos(uv.x * 6.0 - uTime * speed * 0.8) * 0.04;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      varying vec2 vUv;

      void main() {
        float speed = 0.75 + uIntensity * 0.95;
        float streak = fract(vUv.x * 2.2 - uTime * speed);
        float head = smoothstep(0.08, 0.35, streak) * smoothstep(0.95, 0.38, streak);
        float coreLine = smoothstep(0.48, 0.12, abs(vUv.y - 0.5));
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.82, vUv.x);

        vec3 col = mix(uSecondary, uAccent, coreLine);
        float alpha = head * coreLine * edgeFade * (0.45 + uIntensity * 0.5) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
      }
    `,
  });
}

/**
 * Fire: Thermal heat-rise shimmer gradient & pixel ember distortion behind basalt/magma.
 */
export function createFireShimmerMaterial(
  accentHex = '#FF6B1A',
  secondaryHex = '#991B1B',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: makeBaseUniforms(accentHex, secondaryHex),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      varying vec2 vUv;

      void main() {
        vec2 q = floor(vUv * vec2(40.0, 28.0)) / vec2(40.0, 28.0);
        float rise = fract(q.y * 1.4 - uTime * (0.45 + uIntensity * 0.55) + sin(q.x * 12.0) * 0.15);
        float tongue = smoothstep(0.85, 0.15, vUv.y) * smoothstep(0.45, 0.0, abs(vUv.x - 0.5));
        float flicker = 0.65 + 0.35 * sin(q.x * 24.0 + uTime * 5.0 + rise * 6.283);

        vec3 col = mix(uSecondary, uAccent, smoothstep(0.1, 0.75, tongue * flicker));
        float alpha = tongue * flicker * (0.35 + uIntensity * 0.45) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.8));
      }
    `,
  });
}

/**
 * Ocean: Animated underwater caustic light projection plane.
 */
export function createOceanCausticMaterial(
  accentHex = '#38BDF8',
  secondaryHex = '#0F766E',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: makeBaseUniforms(accentHex, secondaryHex),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.x * 8.0 + uTime * 1.4) * 0.04 + cos(uv.y * 6.0 - uTime * 1.1) * 0.04;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      varying vec2 vUv;

      float causticPattern(vec2 uv, float t) {
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p;
        float c = 1.0;
        float inten = 0.005;
        for (int n = 0; n < 3; n++) {
          float time = t * (1.0 - (3.5 / float(n + 1)));
          i = p + vec2(cos(time - i.x) + sin(time + i.y), sin(time - i.y) + cos(time + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + time) / inten), p.y / (cos(i.y + time) / inten)));
        }
        c /= 3.0;
        c = 1.17 - pow(c, 1.4);
        return pow(abs(c), 7.0);
      }

      void main() {
        float c = causticPattern(vUv * 1.35, uTime * 0.45);
        float edgeMask = smoothstep(0.52, 0.14, length(vUv - 0.5));
        vec3 col = mix(uSecondary, uAccent, clamp(c * 1.35, 0.0, 1.0));
        float alpha = clamp(c * 0.72 + 0.06, 0.0, 0.85) * edgeMask * (0.55 + uIntensity * 0.45) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Clown & Velocity: Crisp pixel-quantized prismatic glitch / azure slipstream ribbon shader.
 */
export function createSlipstreamGlitchMaterial(
  accentHex: string,
  secondaryHex: string,
  glitchMode = false,
): THREE.ShaderMaterial {
  const uniforms = {
    ...makeBaseUniforms(accentHex, secondaryHex),
    uGlitch: { value: glitchMode ? 1.0 : 0.0 },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform float uGlitch;
      uniform vec3 uAccent;
      uniform vec3 uSecondary;
      varying vec2 vUv;

      float rand(float n) {
        return fract(sin(n) * 43758.5453123);
      }

      void main() {
        float row = floor(vUv.y * 24.0);
        float speed = 1.2 + uIntensity * 2.2;
        float rowShift = uGlitch > 0.5
          ? (rand(row + floor(uTime * 6.0)) - 0.5) * 0.35
          : row * 0.07;

        float pulse = fract(vUv.x * 1.8 - uTime * speed + rowShift);
        float streak = smoothstep(0.05, 0.25, pulse) * smoothstep(0.85, 0.28, pulse);
        float centerBand = smoothstep(0.5, 0.1, abs(vUv.y - 0.5));
        float edgeMask = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);

        vec3 col = mix(uSecondary, uAccent, smoothstep(0.25, 0.85, streak));
        float alpha = streak * centerBand * edgeMask * (0.45 + uIntensity * 0.55) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
      }
    `,
  });
}
