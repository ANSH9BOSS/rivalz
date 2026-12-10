import * as THREE from 'three';
import type { WeaponShaderEffectKind } from '../../data/arsenalProfilesRegistry';
import {
  GLSL_ANIMATED_ILLUMINATION,
  GLSL_PROCEDURAL_NOISE,
  GLSL_SURFACE_EROSION,
} from '../shaders/GlobalShaderLibrary';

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
 * powered by GlobalShaderLibrary without overriding original GLB PBR textures or alpha modes.
 */
export function attachArsenalSurfaceShader(
  material: THREE.MeshStandardMaterial,
  uniforms: WeaponPresentationUniforms,
): void {
  material.customProgramCacheKey = () => 'arsenal-x-surface-v2';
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

        ${GLSL_PROCEDURAL_NOISE}
        ${GLSL_SURFACE_EROSION}
        ${GLSL_ANIMATED_ILLUMINATION}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uErosionProgress > 0.002) {
          float threshold = rivalzComputeSurfaceThreshold(vArsenalLocalPos, 22.0);
          if (threshold < uErosionProgress) discard;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float fxWave = rivalzComputeAnimatedIllumination(
          vArsenalLocalPos,
          vArsenalWorldNormal,
          uShaderKind,
          uTime,
          uShaderSpeed
        );
        float fractureRim = rivalzSurfaceFractureRim(vArsenalLocalPos, 22.0, uErosionProgress);
        totalEmissiveRadiance += uAccentColor * (fxWave * uShaderIntensity + fractureRim);
        diffuseColor.rgb *= uBrightness;`,
      );
  };
  material.needsUpdate = true;
}
