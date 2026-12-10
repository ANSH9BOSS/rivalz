import * as THREE from 'three';
import type { WeaponShaderEffectKind } from '../../data/arsenalProfilesRegistry';

export const SHADER_KIND_INDEX: Record<WeaponShaderEffectKind, number> = {
  flow: 0,
  crystal: 1,
  electric: 2,
  spatial: 3,
  heat: 4,
  water: 5,
  sculk: 6,
  erosion: 7,
};

export interface WeaponPresentationUniforms {
  uTime: { value: number };
  uErosionProgress: { value: number }; // 0 = intact, 1 = fully eroded
  uErosionDirection: { value: number }; // 1 = dissolving out, -1 = reconstructing in
  uShaderKind: { value: number };
  uShaderIntensity: { value: number };
  uShaderSpeed: { value: number };
  uAccentColor: { value: THREE.Color };
  uBrightness: { value: number };
}

export function createWeaponPresentationUniforms(
  accentHex = '#FFFFFF',
): WeaponPresentationUniforms {
  return {
    uTime: { value: 0 },
    uErosionProgress: { value: 0 },
    uErosionDirection: { value: 1 },
    uShaderKind: { value: 0 },
    uShaderIntensity: { value: 0.2 },
    uShaderSpeed: { value: 1.2 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uBrightness: { value: 1 },
  };
}

/**
 * Attaches pixel-aligned surface erosion and subtle presentation illumination
 * to a cloned MeshStandardMaterial without overriding original GLB PBR textures or alpha modes.
 */
export function attachArsenalSurfaceShader(
  material: THREE.MeshStandardMaterial,
  uniforms: WeaponPresentationUniforms,
): void {
  material.customProgramCacheKey = () => 'arsenal-x-surface-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uErosionProgress = uniforms.uErosionProgress;
    shader.uniforms.uErosionDirection = uniforms.uErosionDirection;
    shader.uniforms.uShaderKind = uniforms.uShaderKind;
    shader.uniforms.uShaderIntensity = uniforms.uShaderIntensity;
    shader.uniforms.uShaderSpeed = uniforms.uShaderSpeed;
    shader.uniforms.uAccentColor = uniforms.uAccentColor;
    shader.uniforms.uBrightness = uniforms.uBrightness;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vArsenalLocalPos;
        varying vec3 vArsenalWorldNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vArsenalLocalPos = position;
        vArsenalWorldNormal = normalize(mat3(modelMatrix) * normal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uErosionProgress;
        uniform float uErosionDirection;
        uniform float uShaderKind;
        uniform float uShaderIntensity;
        uniform float uShaderSpeed;
        uniform vec3 uAccentColor;
        uniform float uBrightness;
        varying vec3 vArsenalLocalPos;
        varying vec3 vArsenalWorldNormal;

        float arsenalVoxelHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uErosionProgress > 0.002) {
          vec3 qPos = floor(vArsenalLocalPos * 22.0);
          float h = arsenalVoxelHash(qPos);
          float sweep = clamp((vArsenalLocalPos.y + 0.9) / 1.8, 0.0, 1.0);
          float threshold = mix(h, sweep * 0.65 + h * 0.35, 0.55);
          if (uErosionDirection >= 0.0) {
            if (threshold < uErosionProgress) discard;
          } else {
            if (threshold < uErosionProgress) discard;
          }
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 viewN = normalize(vArsenalWorldNormal);
        float t = uTime * uShaderSpeed;
        float kind = floor(uShaderKind + 0.5);
        float fxWave = 0.0;

        if (kind == 0.0) {
          // Flow / silk pulse along height
          fxWave = pow(max(0.0, sin(vArsenalLocalPos.y * 6.5 - t * 2.2)), 4.0);
        } else if (kind == 1.0) {
          // Crystalline faceted glint
          vec3 cell = floor(vArsenalLocalPos * 14.0);
          fxWave = pow(arsenalVoxelHash(cell), 6.0) * (0.55 + 0.45 * sin(t * 2.4 + cell.y));
        } else if (kind == 2.0) {
          // Electric arc flicker bands
          float band = fract(vArsenalLocalPos.y * 2.4 - t * 1.4);
          fxWave = smoothstep(0.92, 1.0, band) * 0.85;
        } else if (kind == 3.0) {
          // Void spatial Fresnel edge resonance
          fxWave = pow(1.0 - abs(viewN.z), 2.2) * (0.65 + 0.35 * sin(t * 2.0 + vArsenalLocalPos.y * 4.0));
        } else if (kind == 4.0) {
          // Thermal convection shimmer
          fxWave = pow(max(0.0, sin(vArsenalLocalPos.y * 8.0 - t * 3.0 + vArsenalLocalPos.x * 4.0)), 3.0);
        } else if (kind == 5.0) {
          // Hydro caustic flow
          fxWave = (0.5 + 0.5 * sin(vArsenalLocalPos.y * 9.0 - t * 2.6 + cos(vArsenalLocalPos.x * 7.0 + t))) * 0.65;
        } else if (kind == 6.0) {
          // Sculk creeping pulse
          float pulse = sin(vArsenalLocalPos.y * 5.0 + t * 2.1) * cos(vArsenalLocalPos.x * 6.0 - t * 1.3);
          fxWave = smoothstep(0.45, 0.95, pulse);
        } else {
          // Structural metallic sheen sweep
          fxWave = smoothstep(0.88, 1.0, sin(vArsenalLocalPos.y * 3.2 - t * 1.5)) * 0.55;
        }

        // Edge highlight right along the fracture boundary during transition
        float fractureRim = 0.0;
        if (uErosionProgress > 0.005 && uErosionProgress < 0.995) {
          vec3 qPosRim = floor(vArsenalLocalPos * 22.0);
          float hRim = arsenalVoxelHash(qPosRim);
          float sweepRim = clamp((vArsenalLocalPos.y + 0.9) / 1.8, 0.0, 1.0);
          float thresholdRim = mix(hRim, sweepRim * 0.65 + hRim * 0.35, 0.55);
          fractureRim = smoothstep(0.11, 0.0, abs(thresholdRim - uErosionProgress)) * 1.35;
        }

        totalEmissiveRadiance += uAccentColor * (fxWave * uShaderIntensity + fractureRim);
        diffuseColor.rgb *= uBrightness;`,
      );
  };
  material.needsUpdate = true;
}
