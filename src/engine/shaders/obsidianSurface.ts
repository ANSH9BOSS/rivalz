import * as THREE from 'three';

export interface ObsidianBackdropUniforms {
  [uniform: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  uPointer: THREE.IUniform<THREE.Vector2>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uDeepColor: THREE.IUniform<THREE.Color>;
  uGrainStrength: THREE.IUniform<number>;
}

export function createObsidianBackdropMaterial(
  accentHex = '#853CFF',
  deepHex = '#4C1D95',
  grainStrength = 0.045,
): THREE.ShaderMaterial {
  const uniforms: ObsidianBackdropUniforms = {
    uTime: { value: 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uDeepColor: { value: new THREE.Color(deepHex) },
    uGrainStrength: { value: grainStrength },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    depthWrite: false,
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
      uniform vec2 uPointer;
      uniform vec3 uAccentColor;
      uniform vec3 uDeepColor;
      uniform float uGrainStrength;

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
        vec2 uv = vUv;
        vec2 centered = uv - 0.5;

        // Subtle pointer-tracked architectural illumination
        vec2 lightOrigin = vec2(0.5 + uPointer.x * 0.16, 0.52 + uPointer.y * 0.12);
        float dist = length(uv - lightOrigin);
        float glow = exp(-dist * 3.4);

        // Controlled vertical horizon band
        float horizon = exp(-abs(centered.y + 0.08) * 6.0) * 0.25;

        // Architectural hairline coordinate grid
        vec2 gridUv = uv * vec2(24.0, 14.0);
        vec2 gridDist = abs(fract(gridUv - 0.5) - 0.5) / fwidth(gridUv);
        float gridLine = 1.0 - min(min(gridDist.x, gridDist.y), 1.0);
        float gridMask = smoothstep(0.65, 0.15, dist) * 0.055;

        // Procedural obsidian stone noise
        float n = noise(uv * 5.0 + vec2(uTime * 0.02, -uTime * 0.015));
        float grain = (hash(uv * 900.0 + fract(uTime) * 13.0) - 0.5) * uGrainStrength;

        vec3 base = vec3(0.031, 0.031, 0.035); // #080809
        vec3 col = base;
        col += uDeepColor * (glow * 0.26 + horizon * 0.22 + n * 0.03);
        col += uAccentColor * (pow(glow, 2.2) * 0.16);
        col += vec3(0.96, 0.96, 0.96) * (gridLine * gridMask);
        col += grain;

        // Subtle vignette to frame viewport
        float vignette = smoothstep(0.95, 0.2, length(centered));
        col *= mix(0.65, 1.0, vignette);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
